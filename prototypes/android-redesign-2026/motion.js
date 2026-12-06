/* MyTranscript 安卓重构原型 · 动效引擎
 * ------------------------------------------------------------
 * 前提：app.js 的 paint() 每次都整体替换 #phone 的 innerHTML。
 * 后果：CSS transition 无法跨状态触发（没有「变化前的同一个元素」）。
 * 所以本引擎提供三件事：
 *   1. FLIP —— 重建前量下 [data-flip] 的位置，重建后从旧位置动到新位置。
 *              用于共享元素（封面）、播放器档位升降、底栏指示条。
 *   2. 退场克隆层 —— 重建前把即将消失的子树克隆下来，重建后插回去播退场动画。
 *              用于页面 push/pop、Sheet 关闭、迷你条收起、Toast 消失。
 *   3. 进场标记 —— 给新建的子树挂 .m-in-* / .m-stagger / .m-pop（走 CSS 关键帧）。
 *
 * 对外只暴露两个钩子：before(host, prev, next) 与 after(host, plan)。
 * 全部「要不要动、动多远」由 prev/next 状态差决定，不侵入渲染逻辑。
 */
(function () {
  'use strict';

  /* ---------- 开关 ---------- */
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const qs = new URLSearchParams(location.search);
  let off = (mq && mq.matches) || qs.get('motion') === '0';
  const syncOff = () => document.documentElement.classList.toggle('m-off', !!off);

  /* ---------- 路由深度：决定 push / pop / tab ---------- */
  const DEPTH = {
    home: 0, library: 0, radio: 0, discover: 0, me: 0,
    search: 1, podcast: 1, station: 1, inbox: 1, queue: 1, history: 1,
    favorites: 1, bookmarks: 1, notes: 1, vocab: 1, downloads: 1,
    local: 1, stats: 1, modes: 1, settings: 1, episode: 2,
  };
  const depthOf = s => (DEPTH[s.route] != null ? DEPTH[s.route] : 0) + (s.route === 'settings' && s.setPane ? 1 : 0);

  /* 选中态在哪个 data-act 上移动（用于 .m-pop 回弹） */
  const POP_ACT = { libChip: 'libchip', discChip: 'discchip', scope: 'scope', radioChip: 'radiochip', rtab: 'rtab' };
  /* 内容换页但不换路由：交叉淡入 */
  const SWAP_KEYS = ['libView', 'rtab', 'zh', 'setSearch'];

  /* 退场层的层级。
     页面退场层必须**低于**新页面：它铺满全屏且不透明，若盖住新 .body，
     看起来就是「新页半透明地压在旧页上」（实测过）。
     新 .body 是未定位的 flex 子项，定位元素即使 z-index: 0 也会画在它上面，
     所以必须用负值；.screen 有 isolation: isolate，负值不会漏到屏幕背景后面。 */
  const Z = { body: -1, mini: 21, sheet: 49, toast: 69 };

  const EASE = {
    decel: 'cubic-bezier(.05,.7,.1,1)',
    accel: 'cubic-bezier(.3,0,.8,.15)',
    std: 'cubic-bezier(.2,0,0,1)',
    spring: 'cubic-bezier(.34,1.4,.5,1)',
  };
  const DUR = { base: 240, page: 420, sheet: 380, flip: 420, pill: 200 };

  let painted = false;
  const stats = { flips: 0, layers: 0, enters: 0, staggers: 0, pops: 0 };
  const lastKeys = [];

  /* ---------- 工具 ---------- */
  const rectOf = n => { const r = n.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };

  /* ---------- 元素身份（slot） ----------
     data-flip 的 key 是「节目 id」，不是「元素身份」：同一个节目的封面在同一屏会出现 3~4 次
     （hero 88 / 横向卡片 112 / 推荐位 64 / 列表行 48 / 迷你条 44 / 播放页 244）。
     只按 key 配对、判据只看「面积比 ≥ 1.15」，就会把「新页的 hero 封面」和「旧页的推荐位封面」
     凑成一对 —— 实测这两个实例的位置一个像素都没变，却挂了 translate(-552px, 1229.7px) 的飞行动画。
     所以身份 = key + slot，slot 取祖先链的标签与类名，并剥掉会随状态变化的类。 */
  const VOLATILE = /^(?:m-.*|has-.*|is-.*|d\d+|on|off|open|act|sel|seltools|scrolled|drag|dragging|live|pv-live|lv-live|rb-live|nonav|empty|small)$/;
  function slotOf(n, root) {
    const parts = [];
    let x = n;
    while (x && x !== root) {
      const cls = (typeof x.className === 'string' ? x.className : '')
        .split(/\s+/).filter(t => t && !VOLATILE.test(t));
      parts.unshift(x.tagName.toLowerCase() + (cls.length ? '.' + cls.join('.') : ''));
      x = x.parentElement;
    }
    return parts.join('>');
  }

  /* 播放器三段式：不在当前档位的 .pv 整块是「不在场」的，它的封面不能参与配对。
     否则档位 0 → 1 时，旧侧那个被 translateY(100%) 推到屏幕外的播放页封面会被算成「消失的实例」。 */
  function onStage(n, detent) {
    const pv = n.closest('.pv');
    if (!pv) return true;
    return pv.classList.contains('pv-read') ? detent >= 2 : detent >= 1;
  }

  /* 收集一侧的实例。withNode = true 时带上节点（新侧要播动画）。
     两侧都必须在「干净」状态下收集：类名会进 slot，先挂 m-in-push / 插退场层再取就全错配。 */
  function collectSide(root, detent, withNode) {
    const map = new Map();
    root.querySelectorAll('[data-flip]').forEach(n => {
      const k = n.getAttribute('data-flip');
      if (!k || k.indexOf('pv:') === 0) return;   /* pv: 容器交给 CSS 关键帧，不 FLIP */
      if (n.closest('.m-layer')) return;          /* 退场克隆层是旧画面的副本 */
      if (!onStage(n, detent)) return;
      if (!map.has(k)) map.set(k, []);
      const item = { slot: slotOf(n, root), rect: rectOf(n) };
      if (withNode) item.n = n;
      map.get(k).push(item);
    });
    return map;
  }

  const areaRatio = (a, b) => {
    const ra = a.width * a.height, rb = b.width * b.height;
    return ra && rb ? Math.max(ra, rb) / Math.min(ra, rb) : 1;
  };

  /* 只有「纯位移、尺寸不变」的共享元素才允许同 slot 直接配对（底栏胶囊）。
     封面如果也走同 slot 配对，迷你条消失会让列表整体上移 68px，于是每个封面都滑一下 —— 又是动效过量。 */
  const MOVE_ONLY = { navpill: 1 };

  /* 配对规则（按 key 逐个处理）：
     1. 同 key + 同 slot = 同一个元素。尺寸没变的不动；只有 MOVE_ONLY 名单里的才允许「同元素位移」。
     2. 旧侧有、新侧没有的 slot = 真正消失的实例；反之 = 真正新生的实例。
     3. 只有「新生实例恰好 1 个」且「消失实例 ≥ 1 个」才配对（目的地唯一，语义才明确）；
        源在消失实例里按「面积变化大、位移小」选最优 —— 真正的共享元素是尺寸剧变而不是飞得远。
     4. 面积比 < 1.15 一律不配：那只是平移，不是共享元素。 */
  function pickFlips(oldMap, newMap, tabOnly) {
    const out = [];
    for (const [k, news] of newMap) {
      if (tabOnly && k !== 'navpill') continue;
      const olds = oldMap.get(k) || [];
      const gOld = new Map(), gNew = new Map();
      olds.forEach(o => { if (!gOld.has(o.slot)) gOld.set(o.slot, []); gOld.get(o.slot).push(o); });
      news.forEach(n => { if (!gNew.has(n.slot)) gNew.set(n.slot, []); gNew.get(n.slot).push(n); });
      const gone = [], fresh = [];
      for (const [slot, arr] of gOld) {
        const n2 = gNew.get(slot);
        if (!n2) { gone.push(...arr); continue; }
        const m = Math.min(arr.length, n2.length);
        for (let i = 0; i < m; i++) if (MOVE_ONLY[k]) out.push({ key: k, n: n2[i].n, first: arr[i].rect });
        for (let i = m; i < arr.length; i++) gone.push(arr[i]);
        for (let i = m; i < n2.length; i++) fresh.push(n2[i]);
      }
      for (const [slot, arr] of gNew) if (!gOld.has(slot)) fresh.push(...arr);
      if (fresh.length !== 1 || !gone.length) continue;
      const t = fresh[0];
      let best = null;
      for (const g of gone) {
        const ar = areaRatio(g.rect, t.rect);
        if (ar < 1.15) continue;
        const dist = Math.abs(g.rect.left - t.rect.left) + Math.abs(g.rect.top - t.rect.top);
        const s = ar * 100 - dist * 0.35;
        if (!best || s > best.s) best = { s, rect: g.rect };
      }
      if (best) out.push({ key: k, n: t.n, first: best.rect });
    }
    return out;
  }

  /* 重建前：把即将消失的子树克隆下来。
     克隆里的 [data-flip] 一律隐藏 —— 它们的位置由 FLIP 的新元素接管，
     否则会出现「两个封面同时在动」的重影。 */
  /* full = true：铺满整个 .screen（页面退场用，补上迷你条区域的底色防重影）；
     full = false：照抄旧节点自己的盒（迷你条 / Sheet / Toast 这类局部浮层用）。 */
  function snapshot(host, node, cls, z, full) {
    if (!node) return null;
    const hr = host.getBoundingClientRect(), r = node.getBoundingClientRect();
    const c = node.cloneNode(true);
    c.querySelectorAll('[data-flip]').forEach(n => { n.style.visibility = 'hidden'; });
    /* 克隆层里不能留 id：#rdScroll 重复会让 scrollToSent() 抓错元素。
       也不能留 data-live / data-seek / data-drag / data-act：live() 与手势绑定会抓到克隆。 */
    c.removeAttribute('id');
    c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    c.querySelectorAll('[data-live],[data-seek],[data-drag],[data-act]').forEach(n => {
      ['data-live', 'data-seek', 'data-drag', 'data-act'].forEach(a => n.removeAttribute(a));
    });
    /* cls 可能带空格（如 'm-out m-mini'），classList.add 只收单个 token */
    c.classList.add('m-layer');
    String(cls).split(/\s+/).filter(Boolean).forEach(t => c.classList.add(t));
    /* 盒模型一律用 !important 锁死：克隆的是 .body / .minibar 这类 flex 子项，
       插回 .screen 后会被 flex 重新分配尺寸，普通声明压不过 .body { flex: 1 }。
       页面退场铺满 .screen：旧 .body 在有迷你条时只有 756px 高
       （.screen.has-mini 给了 68px 底部内边距），照抄会露出新页面 → 文字重影。 */
    const st = c.style;
    const box = full
      ? { left: 0, top: 0, width: hr.width, height: hr.height }
      : { left: r.left - hr.left, top: r.top - hr.top, width: r.width, height: r.height };
    st.setProperty('position', 'absolute', 'important');
    st.setProperty('left', box.left + 'px', 'important');
    st.setProperty('top', box.top + 'px', 'important');
    st.setProperty('width', box.width + 'px', 'important');
    st.setProperty('height', box.height + 'px', 'important');
    st.setProperty('min-height', box.height + 'px', 'important');
    st.setProperty('max-height', box.height + 'px', 'important');
    st.setProperty('margin', '0', 'important');
    st.setProperty('flex', 'none', 'important');
    st.setProperty('z-index', String(z), 'important');
    st.setProperty('pointer-events', 'none', 'important');
    /* 滚动位置 cloneNode 带不过来，记下来插回 DOM 后再设 */
    const sc = node.querySelector('.scroll, .rd-scroll');
    c.__scroll = sc ? sc.scrollTop : 0;
    return c;
  }

  function mountLayer(host, c, dur) {
    if (!c) return;
    host.appendChild(c);
    const sc = c.querySelector('.scroll, .rd-scroll');
    if (sc && c.__scroll) sc.scrollTop = c.__scroll;
    stats.layers++;
    let done = false;
    const kill = () => { if (done) return; done = true; c.remove(); };
    c.addEventListener('animationend', kill);
    setTimeout(kill, dur + 120);
  }

  /* FLIP：从 first 矩形动到元素当前的矩形 */
  function flip(n, first, dur, ease) {
    const last = rectOf(n);
    const dx = first.left - last.left, dy = first.top - last.top;
    const sx = last.width ? first.width / last.width : 1, sy = last.height ? first.height / last.height : 1;
    /* 位移 < 8px 且缩放 < 5% 视为「没动」，不播，避免抖动 */
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Math.abs(sx - 1) < .05 && Math.abs(sy - 1) < .05) return;
    if (!n.animate) return;
    n.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, transformOrigin: 'top left' },
      { transform: 'none', transformOrigin: 'top left' },
    ], { duration: dur, easing: ease });
    stats.flips++;
  }

  /* ============================================================
     before：重建之前调用，返回本次的动效计划
     ============================================================ */
  function before(host, prev, next) {
    lastKeys.length = 0;
    if (off || !host || !next) return null;
    if (!painted || !prev) return { first: true };
    const screen = host.querySelector('.screen');
    if (!screen) return null;

    const plan = { prev, next, structural: false };

    /* 1. 路由：push / pop / tab */
    const sameRoute = prev.route === next.route && prev.arg === next.arg && prev.setPane === next.setPane;
    if (!sameRoute) {
      const dp = depthOf(prev), dn = depthOf(next);
      if (dp === 0 && dn === 0) plan.page = 'tab';
      else if (dn > dp) plan.page = 'push';
      else if (dn < dp) plan.page = 'pop';
      else plan.page = 'push';
      plan.structural = true;
      /* 底栏 tab 切换：内容**直接换**，不克隆旧页退场层。
         底栏是平级目的地、没有方向感，播整页淡入淡出 + 列表逐项进场只会让人觉得「等一下」，
         而且一次切换会同时动 8 个列表项 + 胶囊 + 封面，属于动效过量。
         现在只留底栏选中胶囊的 200ms 滑动作为「到位」的唯一反馈（见 after 的 tabOnly）。 */
      if (plan.page !== 'tab') plan.exitBody = snapshot(screen, screen.querySelector('.body'), 'm-out-' + plan.page, Z.body, true);
    }

    /* 2. 播放器档位 */
    if (prev.detent !== next.detent) { plan.detent = true; plan.structural = true; }

    /* 3. 底部 Sheet */
    if (prev.sheet !== next.sheet) {
      plan.sheet = !next.sheet ? 'close' : (!prev.sheet ? 'open' : 'swap');
      plan.structural = true;
      if (plan.sheet !== 'open') plan.exitSheet = snapshot(screen, screen.querySelector('.sheet-host'), 'm-out m-sheet', Z.sheet);
    }

    /* 4. 迷你条收起（档位 0 → 1/2） */
    if (prev.detent === 0 && next.detent > 0 && !next.homeEmpty) {
      plan.exitMini = snapshot(screen, screen.querySelector('.minibar'), 'm-out m-mini', Z.mini);
    }

    /* 5. Toast 消失 */
    if (prev.toast && !next.toast) {
      plan.exitToast = snapshot(screen, screen.querySelector('.toast'), 'm-out m-toast', Z.toast);
    }

    /* 6. 选中态移动（tab 切换时新页的芯片是「本来就长那样」，回弹会变成凭空跳一下，不播） */
    if (plan.page !== 'tab') for (const k in POP_ACT) if (prev[k] !== next[k]) { plan.popAct = POP_ACT[k]; break; }

    /* 7. 内容换页（不换路由） */
    if (sameRoute) for (const k of SWAP_KEYS) if (prev[k] !== next[k]) { plan.swap = true; break; }

    /* 8. 共享元素：只有结构性变化才收集旧侧，普通重绘不动 */
    if (plan.structural) plan.flipOld = collectSide(screen, prev.detent, false);

    return plan;
  }

  /* ============================================================
     after：重建之后调用，按计划挂动画
     ============================================================ */
  function after(host, plan) {
    if (!plan || !host) { painted = true; return; }
    painted = true;
    const screen = host.querySelector('.screen');
    if (!screen) return;
    if (plan.first) return;

    /* 0. 新侧身份必须在**挂任何动画类、插任何退场层之前**取：
       类名会进 slot（.body.m-in-push / .pv.d1 / .screen.has-mini / .m-layer），
       先挂类再取 slot，新旧两侧就永远对不上，配对全错。
       量位置同理：一旦先挂 m-pv-in，getBoundingClientRect 量到的就是滑动途中的位置。 */
    const tabOnly = plan.page === 'tab';
    const flipNew = plan.flipOld ? collectSide(screen, plan.next.detent, true) : null;

    /* 1. 退场层。页面退场只播 200ms（错峰：旧页先走，新页 120ms 后才进），
       所以清理时间按 200ms 给，不能用整页时长，否则新页淡入时旧层还在。 */
    if (plan.exitBody) mountLayer(screen, plan.exitBody, 200);
    if (plan.exitMini) mountLayer(screen, plan.exitMini, DUR.base);
    if (plan.exitSheet) mountLayer(screen, plan.exitSheet, DUR.sheet);
    if (plan.exitToast) mountLayer(screen, plan.exitToast, DUR.base);

    /* 2. 进场（tab 切换一律不播：新页已经在了，再淡入一次就是纯粹的等待） */
    if (plan.page && !tabOnly) {
      const body = screen.querySelector('.body');
      if (body) { body.classList.add('m-in-' + plan.page); stats.enters++; }
      const sc = screen.querySelector('.body .scroll');
      if (sc) {
        sc.classList.add('m-stagger');
        [...sc.children].slice(0, 8).forEach((n, i) => n.style.setProperty('--i', i));
        stats.staggers++;
      }
    }
    if (plan.sheet === 'open' || plan.sheet === 'swap') {
      const sh = screen.querySelector('.sheet-host');
      if (sh) { sh.classList.add('m-in'); stats.enters++; }
    }
    if (plan.swap) {
      screen.querySelectorAll('.body .scroll, #rdScroll').forEach(n => { n.classList.add('m-in-fade'); stats.enters++; });
    }

    /* 3. 选中态回弹 */
    if (plan.popAct) {
      screen.querySelectorAll(`[data-act="${plan.popAct}"].on`).forEach(n => { n.classList.add('m-pop'); stats.pops++; });
    }

    /* 4. 共享元素配对。规则见 pickFlips()：
       身份 = key + slot（祖先链），不是只有 key；同元素不动的不动，
       只有「旧侧真的消失 / 新侧真的新生」且目的地唯一才配对。
       tab 切换只放行底栏胶囊（tabOnly）。 */
    const picks = flipNew ? pickFlips(plan.flipOld, flipNew, tabOnly) : [];

    /* 5. 播放器档位：容器用关键帧整体滑入/滑出（比 FLIP 稳，且不与封面 FLIP 打架） */
    if (plan.detent) {
      const from = plan.prev.detent, to = plan.next.detent;
      host.querySelectorAll('.pv').forEach(n => {
        const isRead = n.classList.contains('pv-read');
        const vis = d => (isRead ? d >= 2 : d >= 1);
        if (vis(from) === vis(to)) return;
        n.classList.add(vis(to) ? 'm-pv-in' : 'm-pv-out');
        stats.enters++;
      });
    }

    /* 6. 播 FLIP（位置与配对都已在第 0 / 4 步算好） */
    if (picks.length) {
      const moving = [];
      /* 位移大的先处理，保证「祖先在动」判断时外层优先 */
      picks.sort((a, b) =>
        (Math.abs(b.first.left - b.n.getBoundingClientRect().left) + Math.abs(b.first.top - b.n.getBoundingClientRect().top)) -
        (Math.abs(a.first.left - a.n.getBoundingClientRect().left) + Math.abs(a.first.top - a.n.getBoundingClientRect().top))
      ).forEach(c => {
        if (moving.some(a => a.contains(c.n))) return; /* 祖先已在动，跳过 */
        moving.push(c.n);
        /* 底栏胶囊是「到位」反馈，要短（200ms 减速），不能跟整页转场一样拖 420ms */
        const pill = c.key === 'navpill';
        const before = stats.flips;
        flip(c.n, c.first, pill ? DUR.pill : DUR.page, pill ? EASE.decel : EASE.std);
        if (stats.flips > before) lastKeys.push(c.key);
      });
    }
  }

  syncOff();

  window.MYT_MOTION = {
    before, after,
    get off() { return off; },
    setOff(v) { off = !!v; syncOff(); },
    stats: () => Object.assign({}, stats),
    /* 本次真正播了 FLIP 的 key 列表 —— 门禁靠它断言「只动了该动的」，
       而不是只看 flips > 0（那样 6 次里错 5 次也能通过）。 */
    lastKeys: () => lastKeys.slice(),
    reset() { painted = false; for (const k in stats) stats[k] = 0; lastKeys.length = 0; },
  };
})();
