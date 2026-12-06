/* MyTranscript · 封面染色原型 · 动效引擎
 * ------------------------------------------------------------
 * 前提：app.js 的 paint() 每次都整体替换 #phone 的 innerHTML。
 * 后果：CSS transition 无法跨状态触发（没有「变化前的同一个元素」）。
 * 所以本引擎提供三件事：
 *   1. FLIP —— 重建前量下 [data-flip] 的位置，重建后从旧位置动到新位置。
 *              用于共享元素（封面 / 台标）、底栏选中块。
 *   2. 退场克隆层 —— 重建前把即将消失的子树克隆下来，重建后插回去播退场动画。
 *              用于页面 push/pop、底栏标签栏收起、Toast 消失。
 *   3. 进场标记 —— 给新建的子树挂 .m-in-* / .m-stagger / .m-pop（走 CSS 关键帧）。
 *
 * 对外只暴露两个钩子：before(host, prev, next) 与 after(host, plan)。
 * 全部「要不要动、动多远」由 prev/next 状态差决定，不侵入渲染逻辑。
 * 封面墙的二维平移**不经过这里**：它是同一个元素被原地改值（app.js 自己 rAF）。
 */
(function () {
  'use strict';

  /* ---------- 开关 ---------- */
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const qs = new URLSearchParams(location.search);
  let off = (mq && mq.matches) || qs.get('motion') === '0';
  const syncOff = () => document.documentElement.classList.toggle('m-off', !!off);

  /* ---------- 路由深度：决定 push / pop / tab ----------
     播客（wall）、电台（radio）、搜索（search）是底栏三段，同级 = 深度 0；
     首页 / 播客库 / 发现 / 我的 / 设置 / 二级列表 = 1；节目页 / 电台详情 / 单集 = 2；
     文字稿 / 直播播放页 = 3。
     注意：原型底栏是三段，真机的 home / library / discover 是五项里的另外三项；
     它们在本原型里从「我的 → 浏览」和「全部功能」进入，所以算二级目的地。 */
  const DEPTH = {
    wall: 0, radio: 0, search: 0,
    home: 1, library: 1, discover: 1, me: 1, settings: 1,
    show: 2, station: 2, episode: 2,
    inbox: 1, queue: 1, history: 1, favorites: 1, bookmarks: 1, notes: 1,
    downloads: 1, local: 1, stats: 1, listening: 1,
    lyrics: 3, live: 3,
  };
  const depthOf = s => (DEPTH[s.route] != null ? DEPTH[s.route] : 0);

  /* 选中态在哪个 data-act 上移动（用于 .m-pop 回弹） */
  const POP_ACT = { seg: 'seg', rseg: 'rseg', scope: 'scope' };
  /* 内容换页但不换路由：交叉淡入 */
  const SWAP_KEYS = ['seg', 'rseg', 'scope'];

  /* 退场层的层级。
     页面退场层必须**低于**新页面：它铺满全屏且不透明，若盖住新 .body，
     看起来就是「新页半透明地压在旧页上」（实测过）。
     新 .body 是未定位的 flex 子项，定位元素即使 z-index: 0 也会画在它上面，
     所以必须用负值；.screen 有 isolation: isolate，负值不会漏到屏幕背景后面。 */
  const Z = { body: -1, dock: 51, toast: 69 };

  const EASE = {
    decel: 'cubic-bezier(.05,.7,.1,1)',
    accel: 'cubic-bezier(.3,0,.8,.15)',
    std: 'cubic-bezier(.2,0,0,1)',
  };
  const DUR = { base: 240, page: 420, flip: 420, pill: 200 };

  let painted = false;
  const stats = { flips: 0, layers: 0, enters: 0, staggers: 0, pops: 0 };
  const lastKeys = [];

  /* ---------- 工具 ---------- */
  const rectOf = n => { const r = n.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };

  /* ---------- 元素身份（slot） ----------
     data-flip 的 key 是「节目 id」，不是「元素身份」：同一个节目的封面在同一屏会出现多次
     （封面墙格子 / 列表行 / 节目页大图 / 迷你胶囊 / 文字稿头部）。
     只按 key 配对就会把「位置一个像素都没变」的两个实例凑成一对，白播一次飞行。
     所以身份 = key + slot，slot 取祖先链的标签与类名，并剥掉会随状态变化的类。 */
  const VOLATILE = /^(?:m-.*|has-.*|is-.*|d\d+|on|off|small|dim|tabs|st|now|done|dragging|round|live|open|act|sel|scrolled)$/;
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

  /* 收集一侧的实例。withNode = true 时带上节点（新侧要播动画）。
     两侧都必须在「干净」状态下收集：类名会进 slot，先挂 m-in-push / 插退场层再取就全错配。 */
  function collectSide(root, withNode) {
    const map = new Map();
    root.querySelectorAll('[data-flip]').forEach(n => {
      const k = n.getAttribute('data-flip');
      if (!k) return;
      if (n.closest('.m-layer')) return;          /* 退场克隆层是旧画面的副本 */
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

  /* 只有「纯位移、尺寸不变」的共享元素才允许同 slot 直接配对（底栏选中块）。
     封面如果也走同 slot 配对，页面里任何一处封面尺寸变化都会让整屏封面滑一下 —— 动效过量。 */
  const MOVE_ONLY = { tabpill: 1 };

  /* 配对规则（按 key 逐个处理）：
     1. 同 key + 同 slot = 同一个元素。尺寸没变的不动；只有 MOVE_ONLY 名单里的才允许「同元素位移」。
     2. 旧侧有、新侧没有的 slot = 真正消失的实例；反之 = 真正新生的实例。
     3. 只有「新生实例恰好 1 个」且「消失实例 ≥ 1 个」才配对（目的地唯一，语义才明确）；
        源在消失实例里按「面积变化大、位移小」选最优 —— 真正的共享元素是尺寸剧变而不是飞得远。
     4. 面积比 < 1.15 一律不配：那只是平移，不是共享元素。 */
  function pickFlips(oldMap, newMap, tabOnly) {
    const out = [];
    for (const [k, news] of newMap) {
      if (tabOnly && k !== 'tabpill') continue;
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
  /* full = true：铺满整个 .screen（页面退场用）；full = false：照抄旧节点自己的盒
     （底栏标签栏 / Toast 这类局部浮层用）。 */
  function snapshot(host, node, cls, z, full) {
    if (!node) return null;
    const hr = host.getBoundingClientRect(), r = node.getBoundingClientRect();
    const c = node.cloneNode(true);
    c.querySelectorAll('[data-flip]').forEach(n => { n.style.visibility = 'hidden'; });
    /* 克隆层里不能留 id / data-act / data-go：手势与事件绑定会抓到克隆。 */
    c.removeAttribute('id');
    c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    c.querySelectorAll('[data-act],[data-go],[data-seg],[data-wall]').forEach(n => {
      ['data-act', 'data-go', 'data-seg', 'data-wall'].forEach(a => n.removeAttribute(a));
    });
    c.classList.add('m-layer');
    String(cls).split(/\s+/).filter(Boolean).forEach(t => c.classList.add(t));
    /* 盒模型一律用 !important 锁死：克隆的是 .body / .tabbar 这类 flex 子项，
       插回 .screen 后会被 flex 重新分配尺寸，普通声明压不过 .body { flex: 1 }。 */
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
    const sc = node.querySelector('.lists, .show-scroll, .sres');
    c.__scroll = sc ? sc.scrollTop : 0;
    c.__bodyScroll = node.scrollTop || 0;
    return c;
  }

  function mountLayer(host, c, dur) {
    if (!c) return;
    host.appendChild(c);
    const sc = c.querySelector('.lists, .show-scroll, .sres');
    if (sc && c.__scroll) sc.scrollTop = c.__scroll;
    if (c.__bodyScroll) c.scrollTop = c.__bodyScroll;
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
    const sameRoute = prev.route === next.route && prev.arg === next.arg;
    if (!sameRoute) {
      const dp = depthOf(prev), dn = depthOf(next);
      if (dp === 0 && dn === 0) plan.page = 'tab';
      else if (dn > dp) plan.page = 'push';
      else if (dn < dp) plan.page = 'pop';
      else plan.page = 'push';
      plan.structural = true;
      /* 底栏 tab 切换：内容**直接换**，不克隆旧页退场层。
         底栏是平级目的地、没有方向感，播整页淡入淡出只会让人觉得「等一下」。 */
      if (plan.page !== 'tab') plan.exitBody = snapshot(screen, screen.querySelector('.body'), 'm-out-' + plan.page, Z.body, true);
    }

    /* 2. 底栏收起 / 展开 */
    if (prev.dock !== next.dock) {
      plan.dock = next.dock === 'tabs' ? 'open' : 'close';
      plan.structural = true;
      if (plan.dock === 'close') plan.exitTabbar = snapshot(screen, screen.querySelector('#mobileNav'), 'm-out m-tabbar', Z.dock);
    }

    /* 3. 直播 / 点播互换：胶囊与播放页整块换掉 */
    if (prev.radio !== next.radio) { plan.live = true; plan.structural = true; }

    /* 4. Toast 消失 */
    if (prev.toast && !next.toast) {
      plan.exitToast = snapshot(screen, screen.querySelector('.toast'), 'm-out m-toast', Z.toast);
    }

    /* 5. 选中态移动（tab 切换时新页的分段是「本来就长那样」，回弹会变成凭空跳一下，不播） */
    if (plan.page !== 'tab') for (const k in POP_ACT) if (prev[k] !== next[k]) { plan.popAct = POP_ACT[k]; break; }

    /* 6. 内容换页（不换路由） */
    if (sameRoute) for (const k of SWAP_KEYS) if (prev[k] !== next[k]) { plan.swap = true; break; }

    /* 7. 共享元素：只有结构性变化才收集旧侧，普通重绘不动 */
    if (plan.structural) plan.flipOld = collectSide(screen, false);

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
       类名会进 slot，先挂类再取 slot，新旧两侧就永远对不上，配对全错。 */
    const tabOnly = plan.page === 'tab';
    const flipNew = plan.flipOld ? collectSide(screen, true) : null;

    /* 1. 退场层。页面退场只播 200ms（错峰：旧页先走，新页 120ms 后才进），
       所以清理时间按 200ms 给，不能用整页时长，否则新页淡入时旧层还在。 */
    if (plan.exitBody) mountLayer(screen, plan.exitBody, 200);
    if (plan.exitTabbar) mountLayer(screen, plan.exitTabbar, DUR.base);
    if (plan.exitToast) mountLayer(screen, plan.exitToast, DUR.base);

    /* 2. 进场（tab 切换一律不播：新页已经在了，再淡入一次就是纯粹的等待） */
    if (plan.page && !tabOnly) {
      const body = screen.querySelector('.body');
      if (body) { body.classList.add('m-in-' + plan.page); stats.enters++; }
      const sc = screen.querySelector('.body .lists, .body .show-scroll, .body .sres');
      if (sc) {
        sc.classList.add('m-stagger');
        [...sc.children].slice(0, 8).forEach((n, i) => n.style.setProperty('--i', i));
        stats.staggers++;
      }
    }
    if (plan.dock === 'open') {
      const d = screen.querySelector('#mobileNav');
      if (d) { d.classList.add('m-in'); stats.enters++; }
    }
    if (plan.swap) {
      screen.querySelectorAll('.body .wall, .body .mp-rows, .body .mp-pgrid, .body .mp-radio-list').forEach(n => { n.classList.add('m-in-fade'); stats.enters++; });
    }

    /* 3. 选中态回弹 */
    if (plan.popAct) {
      screen.querySelectorAll(`[data-act="${plan.popAct}"].on`).forEach(n => { n.classList.add('m-pop'); stats.pops++; });
    }

    /* 4. 共享元素配对。规则见 pickFlips()；tab 切换只放行底栏选中块（tabOnly）。 */
    const picks = flipNew ? pickFlips(plan.flipOld, flipNew, tabOnly) : [];

    /* 5. 播 FLIP（位置与配对都已在第 0 / 4 步算好） */
    if (picks.length) {
      const moving = [];
      /* 位移大的先处理，保证「祖先在动」判断时外层优先 */
      picks.sort((a, b) =>
        (Math.abs(b.first.left - b.n.getBoundingClientRect().left) + Math.abs(b.first.top - b.n.getBoundingClientRect().top)) -
        (Math.abs(a.first.left - a.n.getBoundingClientRect().left) + Math.abs(a.first.top - a.n.getBoundingClientRect().top))
      ).forEach(c => {
        if (moving.some(a => a.contains(c.n))) return; /* 祖先已在动，跳过 */
        moving.push(c.n);
        /* 底栏选中块是「到位」反馈，要短（200ms 减速），不能跟整页转场一样拖 420ms */
        const pill = c.key === 'tabpill';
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
       而不是只看 flips > 0（那样错 5 次也能通过）。 */
    lastKeys: () => lastKeys.slice(),
    reset() { painted = false; for (const k in stats) stats[k] = 0; lastKeys.length = 0; },
  };
})();
