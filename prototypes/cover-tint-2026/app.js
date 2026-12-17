/* ============================================================
   MyTranscript · 封面染色 · 原型渲染器
   ---------------------------------------------------------------------
   一个 render() 出全部屏幕；左侧真机、右侧静态总览共用它。
   所有交互只改 S，再 paint() 回去。

   **可移植面**：这里产出的 DOM 全部用应用真实类名（mp-* / mt-* / st-* / ms-* /
   msheet-* / me-* / mm-* / nav）与真实 data-* 挂点（data-open-podcast /
   data-play-episode / data-mtpc-action / data-rd-tab / data-setpane …），
   所以 theme.css 里的选择器能 1:1 搬进 themes/cover-tint.json 的 cssMobile。
   逐条契约见 CONTRACT.md。

   刻意保留的原型决策（真机没有）：二维无限封面墙、底栏三段形态、整屏染色。
   ============================================================ */
(function () {
  'use strict';

  const D = window.MYT_DATA || {};
  const SHOWS = D.SHOWS || [];
  const EPISODES = D.EPISODES || [];
  const STATIONS = D.STATIONS || [];
  const RCATS = D.RADIO_CATS || [];
  const LIB_CHIPS = D.LIB_CHIPS || [];
  const DISC_CHIPS = D.DISC_CHIPS || [];
  const SEARCH_TABS = D.SEARCH_TABS || [];
  const RD_TABS = D.RD_TABS || [];
  const PC_CHIPS = D.PC_CHIPS || [];
  const PC_RATES = D.PC_RATES || [];
  const SLEEP_OPTS = D.SLEEP_OPTS || [];
  const TRANSCRIPT = D.TRANSCRIPT || [];
  const CHAPTERS = D.CHAPTERS || [];
  const ME = D.ME || {};

  const SEGS = [['shows', '节目'], ['eps', '单集'], ['hosts', '主播']];
  const TABS = [
    { id: 'wall', name: '播客', ic: 'library' },
    { id: 'radio', name: '电台', ic: 'radio' },
    { id: 'search', name: '搜索', ic: 'search' },
  ];
  /* 原型把「首页 / 发现 / 我的 / 设置 …」也挂进底栏标签之外的可达入口：
     走顶栏圆钮与「我的」页，和真机一样是二级目的地。 */
  const DETAIL_TITLES = {
    episode: '单集', queue: '队列', history: '收听历史', inbox: '收件箱',
    favorites: '收藏', bookmarks: '书签', notes: '笔记', downloads: '下载', local: '本地文件',
    stats: '统计与回顾', settings: '设置', discover: '发现', me: '我的',
    video: '视频播放', plugin: '插件',
  };

  /* 封面墙拼贴模式：每行 span 之和 = 4 栏，10 行一个纵向周期 */
  const ROWS = [[1, 1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 1, 2], [1, 1, 1, 1], [2, 2], [1, 1, 2], [1, 2, 1], [1, 1, 1, 1], [2, 1, 1]];
  const HERO_R = 2, HERO_K = 1;
  /* 首页就是这面墙：「继续收听」占第 3 行的 2 栏格（HERO_R/HERO_K）。
     启动 / 点「↩ 继续收听」时把这一格停在顶栏下方，第一屏就能看见它。 */
  const WALL_HOME_TOP = 176;

  /* 镜头档位：**固定几档**，不做自由连续缩放。
     逻辑网格永远是 4 栏拼贴（ROWS 就是按 4 栏设计的），镜头只改格子边长：
     档位 = 屏幕里能看到几栏，z = 4 / 栏数。双指捏合时实时缩放，松手吸附到最近一档。 */
  const WALL_COLS = [8, 6, 5, 4, 3, 2];
  const zoomOfCols = (c) => 4 / c;
  const Z_MIN = zoomOfCols(WALL_COLS[0]), Z_MAX = zoomOfCols(WALL_COLS[WALL_COLS.length - 1]);
  /* 按对数距离取最近档：缩放是乘法，线性距离会把「放大」和「缩小」判得不对称 */
  const snapCols = (z) => WALL_COLS.reduce((best, c) =>
    (Math.abs(Math.log(zoomOfCols(c) / z)) < Math.abs(Math.log(zoomOfCols(best) / z)) ? c : best), 4);

  const S = {
    kind: 'phone',
    device: 'phone',
    route: 'wall',
    arg: null,
    seg: 'shows',
    /* 封面墙（首页）的筛选：all = 全部；new = 只看有未读的节目（今日新单集） */
    wseg: 'all',
    rseg: 'all',
    scope: 'all',
    dock: 'compact',
  dockMenu: null,
    q: '',
    playing: { show: 'hwmym', ep: 0, t: 14, playing: true },
    radio: null,
    livePlaying: true,
    liveSec: 0,
    star: false,
    fav: { bbc: true, npr: true, kexp: true },
    toast: null,
    /* 墙偏移。启动时 boot() 会按 WALL_HOME_TOP 把 hero 格停在首屏；
       这里的值只是「量不到顶栏高度」时的兜底。 */
    wall: { x: 0, y: -52, z: 1 },
    /* ---- 以下是本轮补齐的功能入口对应的状态 ---- */
    libView: 'wall',
    /* 进设置前脚下那一页：返回时回到这里，而不是一律回「我的」 */
    settingsFrom: null,
    libChip: 'all',
    libQuery: '',
    discChip: '科技',
    discQuery: '',
    epFilter: 'all',
    subs: { hwmym: true, '99pi': true, daily: true, office: true, hidden: true, prag: true },
    queue: [{ key: '99pi', ep: '99pi-ep7', title: '第 481 集：一张地铁图的诞生', show: '99% Invisible', duration: 2520 },
      { key: 'daily', ep: 'daily-ep13', title: 'AI 走进小学课堂之后', show: 'The Daily', duration: 1740 },
      { key: 'hidden', ep: 'hidden-ep27', title: '拖延不是懒，是情绪调节', show: 'Hidden Brain', duration: 3180 }],
    favEps: { 'hwmym:hwmym-ep0': true },
    inbox: (ME.inbox || []).slice(),
    notes: (ME.notes || []).slice(),
    bookmarks: (ME.bookmarks || []).slice(),
    vocab: (ME.vocab || []).slice(),
    progress: (ME.progress || []).slice(),
    rate: 1,
    sleep: 'off',
    zh: 'both',
    rdTab: 'text',
    rdOpen: false,
    pcOpen: false,
    pcs: null,
    sheet: false,
    stDay: null,
    recent: ['剧本', '排练', '地铁图'],
    setPane: null,
    /* 设置分组里的开关状态：原型只做开关本身（能拨、会记住），不接后端行为 */
    tog: { autonext: true, skipintro: true, gapless: false, dualsub: true, autoscroll: true, dlwifi: true, dlsub: true, backup: true, sync: false },
    /* 功能入口浮层（下载 / 分享 / 更多 / 查找 / 阅读设置 / 添加 RSS / 导入） */
    sheet2: null,
    rdSize: 17,
    rdLead: 1.7,
    /* 设置页搜索框：只筛 9 行，不落「跳到分组」那种高级检索 */
    setQ: '',
    /* 榜单浮层：22 地区 × 总榜 / 分类榜，行内可订阅（真机 #mtChartSheet） */
    chart: false,
    chartRegion: '美国',
    chartTab: '总榜',
    /* 句子长按卡：{ t, en, zh } */
    lineMenu: null,
    /* 下载管理 / 本地文件：真机有真实列表，这里给可操作的数据 */
    dl: [
      { key: 'hwmym', ep: 'hwmym-ep0', state: 'done', size: 51.2 },
      { key: 'daily', ep: 'daily-ep13', state: 'done', size: 38.4 },
      { key: 'hidden', ep: 'hidden-ep27', state: 'down', pct: 62, size: 26.8 },
    ],
    locals: [
      { name: '录音 2026-12-05 20.14.m4a', dur: 1824, state: 'done' },
      { name: '车间例会.m4a', dur: 2740, state: 'idle' },
      { name: '通勤随手记.m4a', dur: 611, state: 'idle' },
    ],
  };

  /* ---------- 小工具 ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mod = (a, n) => ((a % n) + n) % n;
  const fmt = (sec) => {
    const n = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(n / 60);
    const s = n % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };
  const mpDur = (sec) => {
    const n = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.round(n / 60);
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60), r = m % 60;
    /* 整点不要拖一个「0 分」：统计页那一列窄，「1 小时 0 分」会被折成两行。 */
    return r ? h + ' 小时 ' + r + ' 分' : h + ' 小时';
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const icon = (name, cls) => '<svg class="mp-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const eq = () => '<span class="eq" data-on="1"><i></i><i></i><i></i></span>';
  const chev = () => '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.6 14.8 12 9.2 18.4"/></svg>';
  const playIco = () => '<svg class="mp-ic play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 5.8v12.4L19.2 12z"/></svg>';
  const searchIco = () => '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.6" cy="10.6" r="6.4"/><path d="M15.4 15.4 20 20"/></svg>';
  const sortIco = () => '<svg class="mp-ic" viewBox="0 0 16 24" aria-hidden="true"><path d="M5 8h6M5 12h6M5 16h6"/></svg>';

  const showById = (id) => SHOWS.find((s) => s.id === id) || SHOWS[0];
  const stationById = (id) => STATIONS.find((s) => s.id === id) || STATIONS[0];
  const epsOf = (id) => EPISODES.filter((e) => e.show === id);
  const curShow = () => showById(S.playing.show);
  const curEp = () => epsOf(S.playing.show)[S.playing.ep] || epsOf(S.playing.show)[0] || EPISODES[0];
  const isLive = () => !!S.radio;
  const curStation = () => stationById(S.radio);
  const progressOf = (key, epId) => S.progress.find((p) => p.key === key && (p.title || '').length && (epId ? p.title === epId : true));

  /* 封面：真机是 <img class="mp-*-art">，这里是有图就铺图（s.art），没图才退回渐变 + 缩写。
     顺序是「渐变作底 → <b> 缩写 → <img> 盖在上面」，图挂了（onerror）就自己摘掉，
     梯度兜底自然露出来，所以断网也不会出现空方块。
     draggable=false + CSS pointer-events:none：封面墙要吃两指捏合，图片不能被浏览器原生拖拽截胡。 */
  const coverImg = (s) =>
    s.art ? '<img class="cover-img" src="' + s.art + '" alt="" decoding="async" draggable="false" onerror="this.parentNode.dataset.coverFail=\'1\';this.remove()">' : '';
  /* 台标：能拿到官方图形标的台（BBC / NPR / KEXP）铺白色单色标；
     拿不到的把字标（ABC / FIP / M24）排出来，不伪造 logo。 */
  const markImg = (s) =>
    s.mark ? '<img class="st-mark" src="' + s.mark + '" alt="" decoding="async" draggable="false" onerror="this.parentNode.dataset.markFail=\'1\';this.remove()">' : '';
  const art = (s, cls, fs, extra) => {
    const hasArt = !!s.art, hasMark = !hasArt && !!s.mark;
    return '<div class="' + (cls || 'mp-art') + ' cover' + (hasArt ? ' has-art' : '') + (hasMark ? ' has-mark' : '') + '" data-flip="cover:' + s.id + '" style="--c1:' + s.c1 + ';--c2:' + s.c2 + ';--fs:' + (fs || 30) + '">' +
      (hasArt || hasMark ? '' : '<b>' + esc(s.mono) + '</b>') + coverImg(s) + markImg(s) + (extra || '') + '</div>';
  };
  const stArt = (s, cls, fs) => {
    const hasArt = !!s.art, hasMark = !hasArt && !!s.mark;
    return '<div class="' + (cls || 'mp-rlogo') + ' st-logo' + (hasArt ? ' has-art' : '') + (hasMark ? ' has-mark' : '') + '" data-flip="cover:' + s.id + '" style="--c1:' + s.c1 + ';--c2:' + s.c2 + ';--fs:' + (fs || 26) + '">' +
      (hasArt || hasMark ? '' : '<b>' + esc(s.mono) + '</b>') + coverImg(s) + markImg(s) + '</div>';
  };
  const tintVars = (it) => '--ct-tint:' + it.c1 + ';--ct-deep:' + it.c2;

  /* ---------- 电台节目单 ---------- */
  const toMin = (t) => { const p = String(t).split(':').map(Number); return p[0] * 60 + p[1]; };
  const clock = (min) => String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  const NOW_MIN = 7 * 60 + 42;
  const schedOf = (st) => st.sched.map((x, i) => ({ t: x[0], name: x[1], start: toMin(x[0]), end: i + 1 < st.sched.length ? toMin(st.sched[i + 1][0]) : toMin(x[0]) + 60 }));
  const nowProgram = (st) => { const l = schedOf(st); return l.filter((x) => x.start <= NOW_MIN).pop() || l[0]; };
  const nextProgram = (st) => schedOf(st).find((x) => x.start > NOW_MIN) || null;

  /* ---------- 文字稿 / 歌词 ----------
     真机结构（07-routes-pages.js tileLyricHTML + tileCueMarkup）：
       span.tl-line.tl-prev|tl-cur|tl-next   行
       span.tl-word[data-s]                  词（data-s = 起始秒）
       span.tl-label                         行首标签
     真机词状态类是 active / past / pending（03-native-asr-service-worker.js、
     01-theme-reader-shell.js 都是这三个），不是原型原来的 said / now。
     原型决策：真机 tile 歌词只有英文，中文在阅读页；这里保留中英对照，
     中文行用 .tl-zh 承载（原型新增，宿主没有，见 CONTRACT §5）。
     原型决策：真机只有 prev/cur/next 三档，原型有 d1–d4 五档距离。 */
  const sentIdx = (t) => { let i = 0; TRANSCRIPT.forEach((line, k) => { if (line.t <= t) i = k; }); return i; };
  function linesHTML(idx) {
    const from = Math.max(0, idx - 2);
    return TRANSCRIPT.slice(from, from + 9).map((line, i) => {
      const off = from + i - idx;
      const cls = off === 0 ? 'tl-cur' : off < 0 ? 'tl-prev' : 'tl-next' + (off > 1 ? ' d' + Math.min(off, 4) : '');
      let en = esc(line.en);
      if (off === 0) {
        const words = line.en.split(' ');
        en = words.map((w, k) => {
          const ws = line.t + (line.d * k) / words.length;
          const we = line.t + (line.d * (k + 1)) / words.length;
          /* 真机词状态是 on / past（07-routes-pages.js paintCueWordEl），不是 active。 */
          const c = S.playing.t >= we ? 'past' : S.playing.t >= ws ? 'on' : 'pending';
          return '<span class="tl-word ' + c + '" data-s="' + ws.toFixed(2) + '">' + esc(w) + '</span>';
        }).join(' ');
      }
      return '<button type="button" class="tl-line ' + cls + '" data-li="' + (from + i) + '" data-seek="' + line.t + '" data-act="seek" data-arg="' + line.t + '">' +
        '<span class="tl-en">' + en + '</span><span class="tl-zh">' + esc(line.zh) + '</span></button>';
    }).join('');
  }

  /* ============================================================
     封面墙：二维无限（刻意保留的原型决策）
     ============================================================ */
  function geo() {
    const W = S.device === 'small' ? 360 : 390;
    const H = S.device === 'small' ? 640 : 844;
    const gap = 3, cols = 4;
    /* 镜头只缩放格子边长，缝始终 3pt；cols 保持 4（拼贴按 4 栏设计，缩放不换布局） */
    const z = S.wall.z || 1;
    const cell = ((W - gap * (cols - 1)) / cols) * z;
    return { W, H, gap, cols, z, cell, pitch: cell + gap };
  }
  /* 以墙内某点为锚缩放：锚点下的那张封面在缩放前后必须还是它自己。
     偏移是「当前几何下的 px」，格子按 col·pitch − x 摆放，而 **pitch = 格子边长 + 3pt 缝**
     （缝不随镜头缩放），所以换档必须按 pitch 之比折算，按 z 之比算会整体漂一个缝宽。 */
  const pitchOf = (z) => { const g = geo(); return ((g.W - g.gap * (g.cols - 1)) / g.cols) * z + g.gap; };
  function zoomAbout(z, ax, ay) {
    const k = pitchOf(z) / pitchOf(S.wall.z || 1);
    S.wall.x = (ax + S.wall.x) * k - ax;
    S.wall.y = (ay + S.wall.y) * k - ay;
    S.wall.z = z;
  }
  const stepOf = (n) => [3, 5, 7, 1].find((s) => { const g = (a, b) => (b ? g(b, a % b) : a); return g(s, n) === 1; });
  function contentAt(pool, heroId, r, b, k, rowLen) {
    const N = pool.length;
    let idx = mod(r * 5 + stepOf(N) * (b * rowLen + k), N);
    if (r === HERO_R && b === 0 && k === HERO_K) return pool.find((p) => p.id === heroId) || pool[idx];
    if (pool[idx].id === heroId) idx = mod(idx + 1, N);
    return pool[idx];
  }
  /* 重复格换排版：14 个节目撑 63 格，同一张封面一屏里必然出现 3–4 次。
     按 (r,b,k) 的位置哈希把约 1/5 的格子换成「编辑卡」（分类 + 节目名 + 最新一集 + 时长），
     同一个节目再出现时不总是同一张封面。
     变体必须是位置的纯函数：按「第几次出现」算的话，拖动时同一格会在封面/卡片之间反复跳。
     小格（tiny 档）不换：48–64pt 装不下三行字，那一档仍然纯封面。 */
  const cardOf = (r, b, k) => mod(r * 3 + b * 7 + k * 11, 5) === 0;

  /* 格子用真实类名：播客是 .mp-pcell（data-open-podcast），电台是 .mp-rrow（data-radio-row） */
  function cellHTML(kind, it, X, Y, w, h, sp, asCard, hero) {
    const isRadio = kind === 'radio';
    const live = isRadio ? S.radio === it.id : (!S.radio && S.playing.show === it.id && S.playing.playing);
    const style = 'transform:translate(' + X.toFixed(1) + 'px,' + Y.toFixed(1) + 'px);width:' + w.toFixed(1) + 'px;height:' + h.toFixed(1) + 'px;';
    /* 首页 hero：墙上的「继续收听」。整格就是一张卡——点它续播，
       右上角「全部」开继续收听浮层（浮层里是旧首页那条横滑列表）。 */
    if (hero) {
      return '<div class="mp-pcell mp-herocell" data-wall="1" role="button" tabindex="0" data-play-episode' +
        ' data-key="' + hero.p.key + '"' + (hero.ep ? ' data-ep="' + hero.ep.id + '"' : '') + ' data-t="' + hero.p.t + '" style="' + style + '">' +
        '<div class="mp-cell-wrap">' + art(hero.show, 'mp-cell-art', 9) +
          '<div class="mp-herocell-body">' +
            '<span class="mp-herocell-top"><span class="mp-herocell-kicker">继续收听</span>' +
              '<button type="button" class="mp-herocell-more" data-sheet2="continue">全部' + chev() + '</button></span>' +
            '<span class="mp-herocell-title">' + esc(hero.p.title) + '</span>' +
            '<span class="mp-herocell-show">' + esc(hero.show.name) + '</span>' +
            '<span class="mp-herocell-meta"><span class="mp-herocell-prog"><i style="width:' + hero.pct + '%"></i></span>' +
              '<em>' + (hero.left ? '剩 ' + hero.left + ' 分钟' : '已听完') + '</em></span>' +
          '</div>' +
          '<span class="mp-herocell-play" aria-hidden="true">' + playIco() + '</span>' +
        '</div></div>';
    }
    if (isRadio) {
      /* 电台也是**封面墙**：格子满铺台标封面（与播客同一套 .mp-cell-wrap / .mp-cell-art、
         同一套 1/2 格拼贴），圆形台标缩成左下角一枚徽标，台名跟在它右边。
         正在听的那个台：真机给行加 .on + 名字后面挂 .mp-rrow-dot（21-mobile-shell 2627–2631），
         墙上 .on 换成徽标外一圈薄荷环，右下角再放和播客格一样的音柱。 */
      return '<button type="button" class="mp-rrow' + (live ? ' on' : '') + '" data-wall="1" data-radio-row="' + it.id + '" data-sp="' + sp + '" style="' + style + '">' +
        '<div class="mp-cell-wrap">' + art(it, 'mp-cell-art', sp === 2 ? 9 : 17) +
        '<span class="mp-rlogo" aria-hidden="true">' + icon('radio') + '</span>' +
        '<span class="mp-rtext"><span class="mp-rname">' + esc(it.name) + '</span>' +
        (live ? '<i class="mp-rrow-dot" aria-hidden="true"></i>' : '') +
        /* 现在播的那档：只在放大的档位露出来（小格里是噪点，见 screens.css 密度分级） */
        '<span class="mp-rnow">' + (live ? '正在播 · ' : '') + esc(nowProgram(it).name) + '</span>' +
        '</span></div>' + (live ? eq() : '') + '</button>';
    }
    if (asCard) {
      /* 编辑卡：不是假封面，是把这一格当「一块版面」用——分类、节目名、最新一集、时长四层，
         底色仍取这个节目的封面主色，所以整面墙的色还是从封面来的。 */
      const ep = epsOf(it.id)[0];
      return '<button type="button" class="mp-pcell mp-pcard" data-wall="1" data-card="1" data-open-podcast="' + it.id + '" style="' + style + '">' +
        '<div class="mp-cell-wrap">' +
        '<span class="mp-card-kicker">' + esc(it.cat) + '</span>' +
        '<span class="mp-card-name">' + esc(it.name) + '</span>' +
        (ep ? '<span class="mp-card-ep">' + esc(ep.title) + '</span><span class="mp-card-meta">' + mpDur(ep.dur) + '</span>' : '') +
        (it.unread ? '<span class="mp-cell-badge">' + it.unread + '</span>' : '') +
        '</div>' + (live ? eq() : '') + '</button>';
    }
    return '<button type="button" class="mp-pcell" data-wall="1" data-open-podcast="' + it.id + '" style="' + style + '">' +
      '<div class="mp-cell-wrap">' + art(it, 'mp-cell-art', sp === 2 ? 9 : 17) +
      (it.unread ? '<span class="mp-cell-badge">' + it.unread + '</span>' : '') + '</div>' +
      (live ? eq() : '') + '</button>';
  }
  /* 电台墙的内容池：顶栏 chip（全部 / 收藏 / 新闻 / 音乐 / 谈话）过滤。
     墙和标题副行都用它，免得「说 3 个台、铺出来 6 个」。 */
  const radioPool = () => (S.rseg === 'all'
    ? STATIONS
    : S.rseg === 'fav'
      ? STATIONS.filter((s) => S.fav[s.id])
      : STATIONS.filter((s) => s.cat === S.rseg));

  /* 封面墙（首页）的内容池：「节目」这一档永远是 14 个节目。
     「新 N」不是把墙筛成 7 张（同一张封面一屏重复四五次，看着像坏了），
     而是换成未读单集列表——见 wallScreen 里的 newEps。 */
  const wallPool = () => SHOWS;

  /* 「继续收听」：最近一条没听完的记录（听了几秒、离结尾还差 30 秒以上）。
     hero 格与它的「全部」浮层共用这一份，免得两处各算一份、对不上。 */
  function continueList() {
    return S.progress
      .filter((p) => p.t > 5 && (!p.d || p.t < p.d - 30))
      .slice(0, 8)
      .map((p) => {
        const show = showById(p.key);
        const eps = epsOf(p.key);
        const ep = eps.find((e) => e.title === p.title) || eps[0] || null;
        return {
          p, show, ep,
          pct: p.d ? Math.min(100, Math.round((p.t / p.d) * 100)) : 0,
          left: p.d ? Math.max(1, Math.round((p.d - p.t) / 60)) : 0,
        };
      });
  }
  const continueTop = () => continueList()[0] || null;

  function wallCells(kind) {
    const pool = kind === 'radio' ? radioPool() : wallPool();
    const list = pool.length ? pool : STATIONS;
    const heroId = kind === 'radio' ? (S.radio || STATIONS[0].id) : S.playing.show;
    const cont = kind === 'shows' ? continueTop() : null;
    const g = geo();
    const x = S.wall.x, y = S.wall.y;
    const r0 = Math.floor(y / g.pitch) - 1, r1 = Math.floor((y + g.H) / g.pitch) + 1;
    const c0 = Math.floor(x / g.pitch) - 1, c1 = Math.floor((x + g.W) / g.pitch) + 1;
    const b0 = Math.floor(c0 / g.cols), b1 = Math.floor(c1 / g.cols);
    let out = '';
    /* 播客墙和电台墙走同一条路：同一套 ROWS 拼贴、同一套几何与拖拽，
       只有内容池和格子里的内容不同（封面 vs 台标封面）。 */
    for (let r = r0; r <= r1; r++) {
      const row = ROWS[mod(r, ROWS.length)];
      let off = 0;
      for (let k = 0; k < row.length; k++) {
        const sp = row[k], o = off;
        off += sp;
        for (let b = b0; b <= b1; b++) {
          const col = b * g.cols + o;
          if (col + sp - 1 < c0 || col > c1) continue;
          const hero = cont && r === HERO_R && b === 0 && k === HERO_K;
          const it = hero ? cont.show : contentAt(list, heroId, r, b, k, row.length);
          const asCard = kind === 'shows' && !hero && cardOf(r, b, k) && densityOf(g.cell) !== 'tiny';
          out += cellHTML(kind, it, col * g.pitch - x, r * g.pitch - y, sp * g.cell + (sp - 1) * g.gap, g.cell, sp, asCard, hero ? cont : null);
        }
      }
    }
    return out;
  }
  /* 镜头档位决定格子里的信息密度：格子小到一定尺寸，台名截断成「N…」只是噪点，
     这一档直接不画（与播客墙同密度：缩写大字 + 角标）。
     阈值按 1 栏边长（390 宽下 4 栏 = 95）分：<=74 是 6/8 栏，>=118 是 2/3 栏。 */
  const densityOf = (cell) => (cell <= 74 ? 'tiny' : cell >= 118 ? 'big' : 'mid');

  /* 墙内某点（px）此刻是哪张封面：与 wallCells 同一套逻辑映射，用逻辑格算，
     不受 6pt 缝影响（缝宽不随镜头变，「离中心最近的格子」在缝上会翻面）。
     门禁靠它断言「以两指中点为锚缩放时，中点下的封面不换」。 */
  function coverAt(kind, ax, ay) {
    const g = geo();
    const pool = kind === 'radio' ? radioPool() : wallPool();
    const list = pool.length ? pool : STATIONS;
    const heroId = kind === 'radio' ? (S.radio || STATIONS[0].id) : S.playing.show;
    const col = Math.floor((ax + S.wall.x) / g.pitch), row = Math.floor((ay + S.wall.y) / g.pitch);
    const def = ROWS[mod(row, ROWS.length)];
    const b = Math.floor(col / g.cols), k = mod(col, g.cols);
    /* hero 格画的是「继续收听」那张（可能不是正在播放的节目），门禁的锚点封面要对得上 */
    const cont = kind === 'shows' ? continueTop() : null;
    if (cont && row === HERO_R && b === 0 && k === HERO_K) return cont.show.id;
    let off = 0;
    for (let i = 0; i < def.length; i++) {
      if (k < off + def[i]) return contentAt(list, heroId, row, b, i, def.length).id;
      off += def[i];
    }
    return null;
  }
  /* hero 格在墙坐标系里的矩形：col 1（HERO_R 行是 [1,2,1]）宽 2 格，高 1 格。 */
  function heroRect() {
    const g = geo();
    return { x: g.pitch - S.wall.x, y: HERO_R * g.pitch - S.wall.y, w: 2 * g.cell + g.gap, h: g.cell };
  }
  /* 至少一半在视口里就算「看得见」；被拖远时浮出「↩ 继续收听」 */
  function heroVisible() {
    const r = heroRect(), g = geo();
    const vw = Math.min(r.x + r.w, g.W) - Math.max(r.x, 0);
    const vh = Math.min(r.y + r.h, g.H) - Math.max(r.y, 0);
    return vw >= r.w * 0.5 && vh >= r.h * 0.5;
  }
  /* 启动 / 回首页的目标偏移：hero 格停在顶栏下方（第一屏第一眼就是「继续收听」） */
  function wallPark() {
    const g = geo();
    return { x: 0, y: HERO_R * g.pitch - WALL_HOME_TOP };
  }
  let homeRAF = 0;
  function panWallHome() {
    const target = wallPark();
    const x0 = S.wall.x, y0 = S.wall.y, t0 = performance.now(), DUR = 260;
    cancelAnimationFrame(homeRAF);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / DUR);
      const e = 1 - Math.pow(1 - k, 3);
      S.wall.x = x0 + (target.x - x0) * e;
      S.wall.y = y0 + (target.y - y0) * e;
      paintWallOnly();
      if (k < 1) homeRAF = requestAnimationFrame(step);
    };
    homeRAF = requestAnimationFrame(step);
  }

  const wallHTML = (kind) => {
    const g = geo();
    const wall = '<div class="wall" data-wallkind="' + kind + '"><div class="wall-cells" data-gap="' + g.gap + '" data-density="' + densityOf(g.cell) + '" data-center="' + (coverAt(kind, g.W / 2, g.H / 2) || '') + '" style="--wz:' + (S.wall.z || 1) + '">' + wallCells(kind) + '</div></div>';
    /* 墙是首页，但拖远之后要能一键找回「继续收听」——只在格子不在视口里时浮现 */
    if (kind !== 'shows') return wall;
    return wall + '<button type="button" class="wall-recenter" data-wall-recenter' + (heroVisible() ? ' hidden' : '') + '>' +
      icon('back') + '<span>继续收听</span></button>';
  };

  /* ---------- 通用行 ---------- */
  function showRows(list) {
    return '<div class="mp-rows">' + list.map((s) =>
      '<div class="mp-row" data-open-podcast="' + s.id + '">' + art(s, 'mp-art', 20) +
      '<div class="mp-row-main"><span class="mp-row-t">' + esc(s.name) + '</span>' +
      '<span class="mp-row-s">' + esc(s.host) + ' · ' + esc(s.freq) + '</span></div>' +
      '<span class="mp-rowsep">' + chev() + '</span></div>').join('') + '</div>';
  }
  function epRows(list) {
    return '<div class="mp-rows">' + list.map((e) => {
      const s = showById(e.show);
      return '<div class="mp-row" data-open-episode data-key="' + e.show + '" data-ep="' + e.id + '">' + art(s, 'mp-art', 20) +
        '<div class="mp-row-main"><span class="mp-row-t">' + esc(e.title) + '</span>' +
        '<span class="mp-row-s">' + esc(s.name) + ' · ' + esc(e.ago) + '</span></div>' +
        '<span class="mp-rowsep">' + fmt(e.dur) + '</span></div>';
    }).join('') + '</div>';
  }
  function stationRows(list) {
    return '<div class="mp-radio-list">' + list.map((st) => {
      const on = S.radio === st.id;
      return '<button type="button" class="mp-rrow' + (on ? ' on' : '') + '" data-radio-row="' + st.id + '">' + stArt(st, 'mp-rlogo', 26) +
        '<span class="mp-rtext"><span class="mp-rname">' + esc(st.name) +
        (on ? '<i class="mp-rrow-dot" aria-hidden="true"></i>' : '') +
        (S.fav[st.id] ? '<i class="mp-rstar">★</i>' : '') + '</span>' +
        '<span class="mp-rprog">' + esc(nowProgram(st).name) + '</span>' +
        '<span class="mp-rmeta">' + esc(st.city) + ' · ' + esc(st.freq) + '</span></span>' +
        '<span class="mp-rchev">' + chev() + '</span></button>';
    }).join('') + '</div>';
  }

  /* ---------- 外壳部件 ---------- */
  function statusbar() {
    return '<div class="sbar"><span class="num">17:35</span><span class="sb-r">' +
      '<svg width="17" height="12" viewBox="0 0 17 12" aria-hidden="true"><g fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="4.5" y="5.5" width="3" height="6.5" rx="1"/><rect x="9" y="3" width="3" height="9" rx="1"/><rect x="13.5" y="0.5" width="3" height="11.5" rx="1"/></g></svg>' +
      '<span style="font-size:12px;font-weight:700;letter-spacing:.02em">5G</span>' +
      '<svg width="25" height="12" viewBox="0 0 25 12" aria-hidden="true"><rect x="0.6" y="0.6" width="20" height="10.8" rx="3.2" fill="none" stroke="currentColor" stroke-opacity=".45"/><rect x="2.4" y="2.4" width="14" height="7.2" rx="2" fill="currentColor"/><path d="M22.4 4.2v3.6a2 2 0 0 0 0-3.6z" fill="currentColor" fill-opacity=".45"/></svg>' +
      '</span></div><div class="island"></div>';
  }

  /* 顶栏：真机是 .mt-home-head（mt-tb-big / mt-home-title / mt-home-kicker）+ .mt-ib 圆钮 */
  function header(o) {
    o = o || {};
    const isRadio = S.route === 'radio';
    const title = o.title || (isRadio ? '电台' : '播客');
    /* sub 传 '' 就是「这一屏不要副标题」：两面墙按参考图只留标题 + 圆钮 + 分段条 */
    const sub = o.sub != null ? o.sub : (isRadio ? STATIONS.length + ' 个台 · 直播' : SHOWS.length + ' 个节目 · 双语文字稿');
    const items = o.segs || (isRadio ? RCATS : SEGS);
    const key = o.segKey || (isRadio ? 'rseg' : 'seg');
    const cur = o.segCur != null ? o.segCur : (isRadio ? S.rseg : S.seg);
    return '<div class="mt-home-head hdr">' +
      '<div class="mt-tb-big hdr-row"><h1 class="mt-home-title hdr-title">' + title + '</h1>' +
        '<div class="hdr-acts">' +
          (o.acts != null ? o.acts :
            '<button type="button" class="mt-ib" data-route="me" aria-label="我的">' + icon('user') + '</button>' +
            '<button type="button" class="mt-ib" data-route="settings" aria-label="设置">' + icon('settings') + '</button>') +
        '</div></div>' +
      (sub ? '<div class="mt-home-kicker hdr-sub">' + sub + '</div>' : '') +
      (items.length ? '<div class="mp-chips">' + items.map(([id, label]) =>
        '<button type="button" class="mp-chip' + (id === cur ? ' on' : '') + '" data-act="' + key + '" data-arg="' + id + '">' + label + '</button>').join('') +
      '</div>' : '') +
    '</div>';
  }

  /* 二级页顶栏：真机是 .crumb 里的 #mtBack + #crumbName */
  function crumb(title) {
    return '<div class="crumb"><button type="button" class="mt-back" data-act="back" aria-label="返回">' + icon('back') + '</button>' +
      '<b id="crumbName">' + esc(title) + '</b></div>';
  }

  const tabOf = () => (S.route === 'radio' || S.route === 'station' || S.route === 'live' ? 'radio'
    : S.route === 'search' ? 'search' : 'wall');

  /* 底栏：保留原型的三段形态（圆钮 + 胶囊 + 圆钮 / 展开三段），
     但类名与结构全部走真机 base.html 的 dock region：
       footer.dock[data-anchor=dock]            真机的底栏容器
       .dockpill#dockPill > .pillrow           真机的悬浮胶囊
         img#pillCover.cover.pillcover         （原型用渐变 div 顶替 <img>）
         .pilltext > .ptitle#pillTitle + .pmeta > span#pillMeta
         .playbtn.pillplay                     真机是 aria-hidden 装饰，见 CONTRACT §5
         .pillbar > .pilltrack > .pfill#pillFill
       nav.mobile-bottom#mobileNav > button[data-route] > span > svg + em
     真机底栏按钮的激活类名是 .active（17-mobile-nav.js syncMoreActive），不是 .on。 */
  /* 底栏长按二级菜单：按住任一颗底栏件 460ms 弹一张贴着它的选项卡（不跳页）。
     菜单只放「当前屏没有的入口」——底栏自己已经能做的事（展开底栏、暂停、搜索）不再重复，
     页面里已有的按钮（电台分类 chip、播客库的 ＋RSS）也不重复；补的是发现 / 排行榜 /
     收听统计 / 下载 / 队列 / 文字稿这类要绕好几步才到得了的目的地。 */
  function dockMenuHTML(key) {
    const on = (b) => (b ? '<span class="dm-val">当前</span>' : '');
    const row = (a, ic, name, val) =>
      '<button type="button" class="dm-row" role="menuitem" data-dockmenu-act="' + a + '">' +
        '<i class="mp-ic">' + icon(ic) + '</i><span class="dm-name">' + name + '</span>' + (val || '') + '</button>';
    let title = '', rows = '';
    if (key === 'library') {
      title = '浏览';
      rows = row('wall', 'grid', '封面墙', on(S.libView === 'wall')) +
        row('libgrid', 'grid', '网格视图', on(S.libView === 'grid')) +
        row('liblist', 'list', '列表视图', on(S.libView === 'list')) +
        row('discover', 'spark', '发现') +
        row('chart', 'chart', '排行榜') +
        row('stats', 'clock', '本周收听');
    } else if (key === 'radio') {
      title = '电台';
      rows = row('discover', 'spark', '发现') +
        row('chart', 'chart', '排行榜') +
        row('library', 'library', '播客库') +
        row('stats', 'clock', '本周收听') +
        row('downloads', 'download', '下载管理');
    } else if (key === 'search') {
      title = '搜索';
      rows = row('searchclear', 'refresh', '清空最近搜索', S.recent && S.recent.length ? String(S.recent.length) : '') +
        row('discover', 'spark', '发现') +
        row('chart', 'chart', '排行榜') +
        row('inbox', 'inbox', '收件箱', String(S.inbox.filter((i) => i.unread).length || '')) +
        row('downloads', 'download', '下载管理');
    } else if (isLive()) {
      title = '正在直播';
      rows = row('station', 'radio', '电台详情') +
        row('chart', 'chart', '排行榜') +
        row('share', 'share', '分享');
    } else {
      const k = S.playing.show + ':' + curEp().id;
      title = '正在播放';
      rows = row('sleep', 'sleep', '睡眠定时', S.sleep === 'off' ? '关闭' : S.sleep + ' 分钟') +
        row('rate', 'speed', '播放速度', S.rate + '×') +
        row('fav', 'star', S.favEps[k] ? '取消收藏这一集' : '收藏这一集') +
        row('queueadd', 'queue', '加入队列') +
        row('reader', 'book', '看文字稿') +
        row('share', 'share', '分享');
    }
    return '<div class="dockmenu" id="dockMenu" data-menu="' + key + '" role="menu" aria-label="' + title + '选项">' +
      '<div class="dm-head"><span>' + title + '</span>' +
        '<button type="button" class="dm-close" data-dockmenu-close aria-label="关闭">✕</button></div>' +
      '<div class="dm-rows">' + rows + '</div></div>';
  }

  function dockMenuAct(a) {
    const close = () => { S.dockMenu = null; };
    if (a === 'wall') { S.libView = 'wall'; S.route = 'wall'; S.arg = null; }
    else if (a === 'library') { S.libView = 'grid'; S.route = 'wall'; S.arg = null; }
    else if (a === 'libgrid') { S.libView = 'grid'; S.route = 'wall'; S.arg = null; }
    else if (a === 'liblist') { S.libView = 'list'; S.route = 'wall'; S.arg = null; }
    else if (a === 'searchclear') { S.recent = []; toast('已清空最近搜索'); }
    else if (a === 'discover') { S.route = 'discover'; S.arg = null; }
    else if (a === 'chart') { S.chart = true; S.sheet = false; S.sheet2 = null; }
    else if (a === 'stats') { S.route = 'stats'; S.arg = null; }
    else if (a === 'downloads') { S.route = 'downloads'; S.arg = null; }
    else if (a === 'inbox') { S.route = 'inbox'; S.arg = null; }
    else if (a === 'station') { S.route = 'station'; S.arg = S.radio; }
    else if (a === 'sleep') { S.pcOpen = true; S.route = isLive() ? 'live' : 'lyrics'; S.pcs = 'sleep'; }
    else if (a === 'rate') { S.pcOpen = true; S.route = isLive() ? 'live' : 'lyrics'; S.pcs = 'rate'; }
    else if (a === 'fav') {
      const k = S.playing.show + ':' + curEp().id;
      if (S.favEps[k]) delete S.favEps[k]; else S.favEps[k] = true;
      toast(S.favEps[k] ? '已收藏' : '已取消收藏');
    } else if (a === 'queueadd') {
      const ep = curEp(), k = S.playing.show;
      if (S.queue.some((q) => q.key === k && q.ep === ep.id)) toast('已经在队列里');
      else {
        S.queue.push({ key: k, ep: ep.id, title: ep.title, show: curShow().name, duration: ep.dur });
        toast('已加入队列');
      }
    } else if (a === 'reader') { S.route = isLive() ? 'live' : 'lyrics'; S.rdOpen = true; S.pcOpen = false; }
    else if (a === 'share') S.sheet2 = 'share';
    close();
  }

  function dock() {
    const live = isLive();
    const a = live ? stArt(curStation(), 'pillcover', 22) : art(curShow(), 'pillcover', 18);
    const t1 = live ? nowProgram(curStation()).name : curEp().title;
    const t2 = live ? '<i class="live-dot"></i>' + esc(curStation().name) + ' · 直播' : esc(curShow().name);
    const playing = live ? S.livePlaying : S.playing.playing;
    const pct = live ? 0 : Math.min(1, (S.playing.t || 0) / (curEp().dur || 1));
    const pill =
      '<div class="dockpill" id="dockPill" tabindex="0" role="button" aria-label="展开播放控制" data-act="openPlayer" data-dockkey="pill" aria-haspopup="menu" aria-expanded="' + (S.dockMenu === 'pill') + '">' +
        '<div class="pillrow">' + a +
          '<div class="pilltext">' +
            '<div class="ptitle" id="pillTitle">' + esc(t1) + '</div>' +
            '<div class="pmeta"><span id="pillMeta">' + t2 + '</span></div>' +
          '</div>' +
          /* 真机这两颗是 aria-hidden 装饰、播放键是真机 #play；原型保留它们并标 data-act，
             移植时要么给 .pillplay 加真实监听，要么整颗去掉（见 CONTRACT §5）。 */
          '<span class="playbtn pillplay" data-act="toggle" role="button" aria-label="播放">' + icon(playing ? 'pause' : 'play', 'fill') + '</span>' +
          (S.dock === 'tabs' ? '<span class="playbtn pillnext" data-act="next" role="button" aria-label="下一集">' + icon('next') + '</span>' : '') +
        '</div>' +
        '<div class="pillbar"><div class="pilltrack"><div class="pfill" id="pillFill" style="width:' + (pct * 100).toFixed(1) + '%"></div></div></div>' +
      '</div>';
    if (S.dock === 'tabs') {
      const cur = tabOf();
      const keyOf = (id) => (id === 'radio' ? 'radio' : id === 'search' ? 'search' : 'library');
      return '<footer class="dock" data-anchor="dock" data-dock="tabs">' +
        (S.dockMenu ? dockMenuHTML(S.dockMenu) : '') + pill +
        '<nav class="mobile-bottom" id="mobileNav">' + TABS.map((t) =>
          '<button type="button" data-route="' + t.id + '" data-dockkey="' + keyOf(t.id) + '" aria-haspopup="menu" aria-expanded="' + (S.dockMenu === keyOf(t.id)) + '" aria-label="' + t.name + '"' +
          (cur === t.id ? ' class="active" aria-current="page"' : '') + '>' +
          (cur === t.id ? '<span class="tab-pill" data-flip="tabpill" aria-hidden="true"></span>' : '') +
          '<span aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-' + t.ic + '"/></svg></span>' +
          '<em>' + t.name + '</em></button>').join('') +
        '</nav></footer>';
    }
    return '<footer class="dock" data-anchor="dock" data-dock="compact">' +
      (S.dockMenu ? dockMenuHTML(S.dockMenu) : '') +
      '<button type="button" class="mt-ib" data-act="dock" data-dockkey="library" aria-label="展开底栏" aria-haspopup="menu" aria-expanded="' + (S.dockMenu === 'library') + '">' + icon('library', 'mint') + '</button>' +
      pill +
      '<button type="button" class="mt-ib" data-route="search" data-dockkey="search" aria-label="搜索" aria-haspopup="menu" aria-expanded="' + (S.dockMenu === 'search') + '">' + icon('search') + '</button>' +
    '</footer>';
  }

  function shell(body, o) {
    o = o || {};
    const g = geo();
    const playing = isLive() ? S.livePlaying : S.playing.playing;
    /* 通栏屏（封面墙 / 台标墙）顶栏浮在图上；其余屏顶栏在文档流里，把正文挤到下面。
       以前顶栏一律 absolute，正文章节从 y=0 开始，首行就被压在顶栏底下——
       设置页的「播放」行、发现页的搜索框与分类 chip 都是这样丢的。
       「单集 / 主播」是同一顶栏下的纵向列表，不是墙，也就不浮。 */
    const overHdr = (S.route === 'wall' && S.libView === 'wall' && S.seg === 'shows' && S.wseg !== 'new') || S.route === 'radio';
    return '<div class="screen' + (S.device === 'small' ? ' small' : '') + (o.dim ? ' dim' : '') +
      (overHdr ? ' over-hdr' : '') + '"' +
      ' data-route="' + S.route + '" data-state="' + (playing ? 'playing' : 'paused') + '"' +
      ' style="--sw:' + g.W + 'px;--sh:' + g.H + 'px;' + (o.tint ? tintVars(o.tint) : tintVars(curShow())) + '">' +
      (o.tint ? '<div class="tint"></div>' : '') +
      statusbar() + (o.header || '') +
      '<div class="body">' + body + '</div>' +
      (o.dock === false ? '' : dock()) +
      (S.toast ? '<div class="toast" role="status"><span>' + esc(S.toast) + '</span></div>' : '') +
      '<div class="gesture"></div>' +
    '</div>';
  }

  /* ============================================================
     wall：播客（封面墙 / 单集 / 主播）
     ============================================================ */
  function wallScreen() {
    /* 播客这一屏有三种固定形态：封面墙 / 网格 / 列表，模式记在 S.libView。
       选过网格或列表之后，进单集再返回、切到别的页再回来，都还停在那个形态，
       不会莫名其妙被弹回封面墙（标题上的「‹」才是回墙）。 */
    if (S.libView !== 'wall') return libraryScreen();
    /* 墙就是首页：除了 节目/单集/主播，多一枚「新 N」——只看有更新的节目（今日新单集）。
       「新 N」给的是**未读单集列表**，不是把墙筛成 7 张：7 张封面铺满一屏每张要重复四五次，
       看着像坏了（实测截图）。N 仍是「有更新的节目数」，副行把集数说清。 */
    const unreadShows = SHOWS.filter((s) => s.unread > 0);
    const unreadEps = unreadShows.reduce((n, s) => n + (s.unread || 0), 0);
    const newOn = S.seg === 'shows' && S.wseg === 'new';
    const segs = unreadShows.length ? [['new', '新 ' + unreadShows.length]].concat(SEGS) : SEGS;
    const sub = unreadShows.length
      ? (newOn
        ? '只看有更新的 ' + unreadShows.length + ' 个节目 · ' + unreadEps + ' 集未听'
        : unreadEps + ' 个新单集 · ' + unreadShows.length + ' 个节目有更新')
      : SHOWS.length + ' 个节目 · 双语文字稿';
    /* `ago` 是演示数据里唯一的发布时间（「2 小时前 / 昨天 / 上周」），折算成小时数排序；
       解析不出来就排最后，不猜一个假的日期。 */
    const agoHours = (ago) => {
      const n = () => { const m = String(ago || '').match(/\d+/); return m ? Number(m[0]) : 0; };
      if (/小时前/.test(ago)) return n() || 2;
      if (/昨天/.test(ago)) return 24;
      if (/前天/.test(ago)) return 48;
      if (/天前/.test(ago)) return (n() || 3) * 24;
      if (/上周/.test(ago)) return 24 * 7;
      if (/周前/.test(ago)) return (n() || 2) * 24 * 7;
      if (/上个月/.test(ago)) return 24 * 30;
      return 9999;
    };
    let body;
    if (newOn) {
      /* 每个有更新的节目取出前 N 集（N = 未读数），合成一份按时间倒序的今日清单 */
      const fresh = [];
      unreadShows.forEach((s) => epsOf(s.id).slice(0, s.unread || 1).forEach((e) => fresh.push(e)));
      fresh.sort((a, b) => agoHours(a.ago) - agoHours(b.ago));
      body = epRows(fresh.slice(0, 30));
    } else if (S.seg === 'shows') body = wallHTML('shows');
    else if (S.seg === 'eps') {
      const latest = [];
      for (let k = 0; k < 6; k++) SHOWS.forEach((s) => { const e = epsOf(s.id)[k]; if (e) latest.push(e); });
      body = epRows(latest.slice(0, 18));
    } else body = showRows(SHOWS);
    return shell(body, { header: header({ sub, segs, segKey: 'seg', segCur: newOn ? 'new' : S.seg }) });
  }

  /* ============================================================
     library：播客库（真机版式：搜索框 + 4 chip + 网格/列表）
     ============================================================ */
  function libraryScreen() {
    const q = S.libQuery.trim().toLowerCase();
    let list = SHOWS.filter((s) => S.subs[s.id]);
    if (S.libChip === 'unread') list = list.filter((s) => s.unread > 0);
    if (S.libChip === 'recent') list = list.slice().sort((a, b) => (epsOf(b.id)[0] ? 1 : 0) - (epsOf(a.id)[0] ? 1 : 0));
    if (S.libChip === 'cat') list = list.slice().sort((a, b) => (a.cat + a.name).localeCompare(b.cat + b.name, 'zh-Hans-CN'));
    if (q) list = list.filter((s) => (s.name + ' ' + (s.host || '')).toLowerCase().includes(q));
    const body =
      '<div class="mlib-search"><div class="mp-field">' + searchIco() +
        '<input id="mtLibQ" placeholder="在我的播客中搜索" autocomplete="off" value="' + esc(S.libQuery) + '"></div></div>' +
      '<div class="mp-chips">' + LIB_CHIPS.map(([k, label]) =>
        '<button type="button" class="mp-chip' + (S.libChip === k ? ' on' : '') + '" data-libchip="' + k + '">' + label + '</button>').join('') +
      '</div>' +
      (list.length
        ? (S.libView === 'grid'
          ? '<div class="mp-pgrid">' + list.map((s) =>
            '<button type="button" class="mp-pcell" data-open-podcast="' + s.id + '">' +
            '<div class="mp-cell-wrap">' + art(s, 'mp-cell-art', 22) +
            (s.unread ? '<span class="mp-cell-badge">' + s.unread + '</span>' : '') + '</div>' +
            '<div class="mp-pname">' + esc(s.name) + '</div>' +
            '<div class="mp-pmeta">' + epsOf(s.id).length + ' 集 · ' + esc(s.freq) + '</div></button>').join('') + '</div>'
          : '<div class="mp-rows">' + list.map((s) =>
            '<div class="mp-row" data-open-podcast="' + s.id + '">' + art(s, 'mp-art', 20) +
            '<div class="mp-row-main"><span class="mp-row-t">' + esc(s.name) + '</span>' +
            '<span class="mp-row-s">' + epsOf(s.id).length + ' 集 · ' + esc(s.freq) + '</span></div>' +
            '<span class="mp-rowsep">' + chev() + '</span></div>').join('') + '</div>')
        : '<p class="mp-empty">没有匹配的播客。</p>');
    return shell(body, {
      /* 播客栏是 tab 根，标题不做返回（‹ 已按用户意见删掉）：回封面墙走长按底栏的「封面墙」 */
      header: header({
        title: '播客', sub: Object.keys(S.subs).length + ' 个订阅', segs: [], segKey: 'libchip', segCur: S.libChip,
        acts: '<button type="button" class="mt-ib" data-act="libview" aria-label="切换视图">' + icon(S.libView === 'grid' ? 'list' : 'grid') + '</button>' +
          '<button type="button" class="mt-ib" data-sheet2="addrss" aria-label="添加播客">' + icon('plus') + '</button>',
      }),
    });
  }

  /* ============================================================
     radio：电台（封面墙，与播客封面墙同构）
     ---------------------------------------------------------------------
     电台是「内容源」，不是播客里的一个分段，所以和播客一样是一面墙：
     同样的二维几何、同样的拼贴、同样的拖拽/惯性，格子满铺台标封面，
     左下角压一枚圆形台标徽标 + 台名。
     分类（全部 / 收藏 / 新闻 / 音乐 / 谈话）走顶栏 chip，和播客的
     「节目 / 单集 / 主播」同一位置；点格子进电台详情，详情里才是节目单。
     ============================================================ */
  function radioScreen() {
    const n = (radioPool().length || STATIONS.length);
    return shell(wallHTML('radio'), {
      header: header({
        segs: RCATS, segKey: 'rseg', segCur: S.rseg, sub: '',
        /* 副标题收进分段条上方那一行没有位置了，台数改由 chip 行右端不占位——保持参考图的三段式 */
      }),
    });
  }

  /* ============================================================
     discover：发现（真机 paintDiscoverMobile）
     ============================================================ */
  function discoverScreen() {
    const pool = SHOWS;
    const filtered = pool.filter((s) => s.cat === S.discChip);
    const chipPool = filtered.length ? filtered : pool;
    const ranked = pool.slice().sort((a, b) => epsOf(b.id).length - epsOf(a.id).length).slice(0, 8);
    const chart = ranked.map((s, i) =>
      '<div class="mp-chart"><button type="button" class="mp-chart-hit" data-open-podcast="' + s.id + '">' +
      art(s, 'mp-chart-art', 26) + '</button>' +
      '<div class="mp-chart-name"><span class="mp-rank">' + (i + 1) + '</span>' + esc(s.name) + '</div>' +
      '<div class="mp-chart-host">' + esc(s.cat) + '</div>' +
      '<div class="mp-chart-sub"><button type="button" class="mp-btn soft' + (S.subs[s.id] ? ' on' : '') + '" data-sub-toggle="' + s.id + '">' + (S.subs[s.id] ? '已订阅' : '订阅') + '</button></div></div>').join('');
    const catCount = new Map();
    pool.forEach((s) => catCount.set(s.cat, (catCount.get(s.cat) || 0) + 1));
    const topCats = [...catCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
    const collects = topCats.map(([cat, count]) => {
      const inCat = pool.filter((s) => s.cat === cat).slice(0, 3);
      const eps = inCat.reduce((sum, s) => sum + epsOf(s.id).length, 0);
      return '<div class="mp-collect"><div class="mp-collect-h">' + art(inCat[0], 'mp-collect-art', 18) +
        '<div><div class="mp-collect-t">' + esc(cat) + '精选</div>' +
        '<div class="mp-collect-s">' + count + ' 个节目 · 共 ' + eps + ' 集</div></div></div>' +
        '<div class="mp-collect-b">按顺序听完这一组，是理解这个门类最快的路。</div>' +
        '<div class="mp-collect-row">' + inCat.map((s) =>
          '<button type="button" class="mp-collect-cell" data-open-podcast="' + s.id + '">' + art(s, 'mp-collect-thumb', 14) + '</button>').join('') +
        '</div></div>';
    }).join('');
    const catalogRows = chipPool.slice(0, 4).map((s) =>
      '<div class="mp-row">' + art(s, 'mp-art', 20) +
      '<div class="mp-row-main" data-open-podcast="' + s.id + '"><span class="mp-row-t">' + esc(s.name) + '</span>' +
      '<span class="mp-row-s">' + esc(s.host) + '</span></div>' +
      '<span class="mp-row-act"><button type="button" class="mp-btn soft' + (S.subs[s.id] ? ' on' : '') + '" data-sub-toggle="' + s.id + '">' + (S.subs[s.id] ? '已订阅' : '订阅') + '</button></span></div>').join('');

    const body =
      '<div class="mlib-search"><div class="mp-field">' + searchIco() +
        '<input id="mtDiscQ" placeholder="搜索全网播客、节目、主题" autocomplete="off" enterkeyhint="search" value="' + esc(S.discQuery) + '"></div></div>' +
      '<div class="mp-chips">' + DISC_CHIPS.map((c) =>
        '<button type="button" class="mp-chip' + (S.discChip === c ? ' on' : '') + '" data-discchip="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
      '<section class="mp-sec"><div class="mp-head"><h2>排行榜</h2>' +
        '<button type="button" class="mp-more" data-chart-open id="mtChartEntry">' + esc(S.chartRegion) + ' · ' + esc(S.chartTab) + chev() + '</button></div>' +
        '<div class="mp-hscroll mp-charts">' + chart + '</div></section>' +
      '<section class="mp-sec"><div class="mp-head"><h2>精选合集</h2></div>' + collects + '</section>' +
      '<section class="mp-sec"><div class="mp-head"><h2>本站目录</h2>' +
        '<span class="mp-sub">' + chipPool.length + ' 个节目 · 全部有双语文字稿</span></div>' +
        '<div class="mp-rows">' + catalogRows + '</div></section>';
    return shell(body, {
      header: header({ title: '发现', sub: '全网播客与本站精选', segs: [], acts: '<button type="button" class="mt-ib" data-route="search" aria-label="搜索">' + icon('search') + '</button>' }),
    });
  }

  /* ============================================================
     me：我的（真机 base.html 的 me-head / me-grid / me-sec / me-row）
     ============================================================ */
  function meScreen() {
    const month = S.progress;
    const total = month.reduce((sum, p) => sum + Math.min(p.t, p.d || p.t), 0);
    const minutes = Math.round(total / 60);
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    const finished = month.filter((p) => p.d && p.t >= p.d - 30).length;
    const days = [];
    let maxDay = 1;
    const wd = new Date().getDay();
    for (let i = 6; i >= 0; i--) {
      const sec = month.filter((p) => p.at === i).reduce((sum, p) => sum + p.t, 0);
      /* on = 这天真听过；today 只负责加粗标签（旧写法把「今天」当 on，
         结果是「今天 0 秒」一根亮柱、真正听过的那天一根灰柱） */
      days.push({ on: sec > 0, today: i === 0, sec, label: '日一二三四五六'[(wd - i + 7) % 7] });
      maxDay = Math.max(maxDay, sec);
    }
    const monthCard = month.length
      ? '<div class="me-month" id="mtMeMonth"><div class="mm-k">本月收听</div>' +
        '<div class="mm-big"><b>' + hours + '</b><small>小时</small><b>' + rest + '</b><small>分</small></div>' +
        '<div class="mm-bars">' + days.map((d) => '<span class="mm-bcol' + (d.on ? ' on' : '') + (d.today ? ' today' : '') + '">' + '<i style="height:' + (d.sec ? Math.max(6, Math.round(d.sec / maxDay * 34)) : 3) + 'px"></i>' + '<small>' + d.label + '</small></span>').join('') + '</div>' +
        '<div class="mm-stats"><div><b>' + finished + '</b><span>听完的集</span></div>' +
        '<div><b>7</b><span>连续天数</span></div><div><b>3</b><span>读过文字稿</span></div></div></div>'
      : '';
    const cnt = (n) => (n > 0 ? '<b>' + (n > 99 ? '99+' : n) + '</b>' : '');
    const row = (route, ic, label, n) =>
      '<button type="button" class="me-row" data-route="' + route + '">' + icon(ic) + '<span>' + label + '</span>' +
      (n != null ? '<small>' + (n || '') + '</small>' : '') + '<i aria-hidden="true">›</i></button>';
    const body =
      '<header class="me-head"><div class="me-id"><h1>我的</h1>' +
        '<p><span id="meSubCount">' + Object.keys(S.subs).length + '</span> 个订阅 · <span id="meListenedCount">' + S.progress.length + '</span> 集已听</p></div>' +
        '<button type="button" class="mt-ib me-settings" data-route="settings" aria-label="设置">' + icon('settings') + '</button></header>' +
      monthCard +
      '<div class="me-grid">' +
        '<button type="button" data-route="inbox"><span class="me-qi">' + icon('inbox') + '</span><span>收件箱</span>' + cnt(S.inbox.filter((i) => i.unread).length) + '</button>' +
        '<button type="button" data-route="queue"><span class="me-qi">' + icon('queue') + '</span><span>队列</span>' + cnt(S.queue.length) + '</button>' +
        '<button type="button" data-route="history"><span class="me-qi">' + icon('history') + '</span><span>历史</span>' + cnt(S.progress.length) + '</button>' +
        '<button type="button" data-route="downloads"><span class="me-qi">' + icon('download') + '</span><span>下载</span>' + cnt(0) + '</button>' +
      '</div>' +
      /* 原型底栏是三段（播客 / 电台 / 搜索），真机的首页 / 播客库 / 发现 因此没有一级入口。
         这里补一组「浏览」，保证每个页面都能从界面上走到（不是只能靠演示板）。
         「首页」就是封面墙本身：data-wall-home 会跳过网格/列表形态直接回墙。 */
      '<div class="me-sec"><h2>浏览</h2>' +
        '<button type="button" class="me-row" data-wall-home>' + icon('home') + '<span>首页</span><i aria-hidden="true">›</i></button>' +
        row('library', 'library', '播客库') +
        row('discover', 'chart', '发现') + '</div>' +
      '<div class="me-sec"><h2>资料</h2>' +
        row('favorites', 'star', '收藏', Object.keys(S.favEps).length) +
        row('bookmarks', 'bookmark', '书签', S.bookmarks.length) +
        row('notes', 'note', '笔记', S.notes.length) + '</div>' +
      '<div class="me-sec"><h2>数据</h2>' + row('stats', 'chart', '统计与回顾') + '</div>' +
      '<div class="me-sec"><h2>工具</h2>' +
        row('local', 'folder', '本地文件') + row('listening', 'headphones', '收听模式') + '</div>' +
      '<div class="me-sec"><h2>应用</h2>' +
        '<button type="button" class="me-row" id="meThemeBtn" data-route="settings" data-setpane="theme">' + icon('theme') + '<span>主题外观</span><i aria-hidden="true">›</i></button>' +
        row('settings', 'settings', '设置') +
        '<button type="button" class="me-row" id="meAllBtn" data-mobile-more="1">' + icon('more') + '<span>全部功能</span><i aria-hidden="true">›</i></button>' +
      '</div>' +
      '<footer class="me-foot"><span id="meVersion">MyTranscript</span><span>本地优先 · 不上传</span></footer>';
    return shell(body, { header: '', dock: true });
  }

  /* ============================================================
     settings：设置 9 行（真机 paintSettingsListMobile）
     ============================================================ */
  function settingsScreen() {
    const dlDone = S.dl.filter((x) => x.state === 'done');
    const dlGb = dlDone.reduce((n, x) => n + x.size, 0) / 1024;
    const all = [
      { icon: 'play', name: '播放', val: S.rate.toFixed(1) + '× · 睡眠' + (S.sleep === 'off' ? '关' : S.sleep + '分'), pane: 'play' },
      { icon: 'book', name: '文字稿与字幕', val: (S.zh === 'off' ? '仅英文' : '双语并排') + ' · 衬线', pane: 'reader' },
      { icon: 'sun', name: '外观', val: '封面染色', pane: 'theme' },
      { icon: 'link', name: '订阅与 RSS', val: Object.keys(S.subs).length + ' 个节目', pane: 'rss' },
      { icon: 'download', name: '下载与存储', val: dlDone.length ? dlDone.length + ' 集 · ' + dlGb.toFixed(1) + ' GB' : '0 集', route: 'downloads' },
      { icon: 'spark', name: 'AI 接口', val: '已配置', pane: 'study' },
      { icon: 'plug', name: '插件', val: '内置插件', pane: 'plugins' },
      { icon: 'db', name: '数据管理', val: '自动备份 开', pane: 'data' },
      { icon: 'info', name: '关于', val: '1.2.0', pane: 'about' },
    ];
    /* 搜索框真的筛：9 行之外的分组（模块开关 / 本地模型 / 自动刷新）不在列表里，
       但输入「模型」「刷新」这类词会把它们作为一行「更多分组」带出来，免得搜不到。 */
    const q = S.setQ.trim().toLowerCase();
    const hit = (name, val) => !q || (name + ' ' + (val || '')).toLowerCase().includes(q);
    const rows = all.filter((r) => hit(r.name, r.val));
    const extra = PANE_ORDER.filter((k) => !all.some((r) => r.pane === k))
      .filter((k) => hit(SET_PANES[k].name, SET_PANES[k].note))
      .map((k) => ({ icon: 'settings', name: SET_PANES[k].name, val: '更多分组', pane: k }));
    const shown = rows.concat(extra);
    const body =
      '<div class="mlib-search"><div class="mp-field">' + searchIco() +
        '<input id="mtSetQ" placeholder="搜索设置项" autocomplete="off" value="' + esc(S.setQ) + '"></div></div>' +
      (shown.length
        ? '<div class="mp-setlist">' + shown.map((r) =>
          '<button type="button" class="mp-setrow" data-setrow' + (r.pane ? ' data-setpane="' + r.pane + '"' : ' data-route="' + r.route + '"') + '>' +
          '<span class="mp-icbox">' + icon(r.icon) + '</span>' +
          '<span class="mp-setname">' + esc(r.name) + '</span>' +
          '<span class="mp-setval">' + esc(r.val) + '</span>' +
          '<span class="mp-setchev">' + chev() + '</span></button>').join('') + '</div>'
        : '<div class="mp-empty" id="mtSetEmpty">没有匹配「' + esc(S.setQ.trim()) + '」的设置项。</div>') +
      '<div class="mp-setnote">播放速度、睡眠定时、译文显示这些高频项，在播放页和阅读页可以直接改，不用进设置。</div>';
    return shell(body, { header: crumb('设置') });
  }

  /* ============================================================
     show：节目页（真机 paintPodcastMobile）
     ============================================================ */
  function showScreen() {
    const id = S.arg || S.playing.show;
    const show = showById(id);
    let list = epsOf(id);
    if (S.epFilter === 'unplayed') list = list.filter((e) => !(e.prog >= 1));
    if (S.epFilter === 'played') list = list.filter((e) => e.prog >= 1);
    if (S.epFilter === 'offline') list = [];
    const playingIdx = S.playing.show === id && !S.radio ? S.playing.ep : -1;
    const sub = !!S.subs[id];
    const desc = (show.host + ' · ' + show.freq + ' · ' + show.cat).trim();
    const body =
      '<div class="bleed">' + art(show, 'mp-podart big', 34) + '</div>' +
      '<div class="show-top">' +
        '<button type="button" class="mt-ib" data-act="back" aria-label="返回">' + icon('back') + '</button>' +
        '<button type="button" class="mt-ib" data-sheet2="share" data-key="' + id + '" aria-label="分享">' + icon('share') + '</button>' +
      '</div>' +
      '<div class="show-scroll">' +
        '<div class="mp-podhead">' + '<div class="mp-podartbox" data-open-episode data-key="' + id + '" data-ep="' + (epsOf(id)[0] || {}).id + '" role="button" tabindex="0" aria-label="查看最新一集">' + art(show, 'mp-podart', 24) + '</div>' +
          '<div class="mp-podtext"><h2>' + esc(show.name) + '</h2>' +
          '<div class="mp-podmeta">' + esc(desc) + '</div>' +
          '<div class="mp-podacts podacts-row">' +
            '<button type="button" class="mp-btn primary" data-pod-play="' + id + '">' + playIco() + '最新一集</button>' +
            '<button type="button" class="mp-btn soft' + (sub ? ' on' : '') + '" data-sub-toggle="' + id + '">' + (sub ? '已订阅' : '订阅') + '</button>' +
          '</div></div>' +
        '</div>' +
        '<div class="mp-chips mp-podchips">' +
          [['all', '最新'], ['earliest', '最早'], ['unplayed', '未听'], ['offline', '已下载']].map(([k, label]) =>
            '<button type="button" class="mp-chip' + (S.epFilter === k ? ' on' : '') + '" data-pod-filter="' + k + '">' + label + '</button>').join('') +
          '<button type="button" class="mp-chip icon" data-route="search" aria-label="搜索">' + searchIco() + '</button>' +
        '</div>' +
        '<div class="mp-eplist">' + (list.length ? list.map((e) => {
          const pct = e.prog > 0 && e.prog < 1 ? Math.round(e.prog * 100) : 0;
          const on = list.indexOf(e) === playingIdx && S.playing.playing;
          return '<article class="mp-epcard" data-open-episode data-key="' + id + '" data-ep="' + e.id + '"' + (on ? ' data-on="1"' : '') + '>' +
            '<div class="mp-epmeta">' + esc(e.ago) + ' · ' + mpDur(e.dur) +
              '<span class="mp-epflag">有文字稿</span>' + (e.prog >= 1 ? '<span class="mp-epflag dim">已听完</span>' : '') + '</div>' +
            '<h3 class="mp-eptitle">' + esc(e.title) + '</h3>' +
            (pct ? '<div class="mp-epprog"><i style="width:' + pct + '%"></i></div>' : '') +
            '<div class="mp-epacts">' +
              '<button type="button" class="mp-epbtn play" data-play-episode data-key="' + id + '" data-ep="' + e.id + '">' + playIco() + '播放</button>' +
              '<button type="button" class="mp-epbtn soft" data-queue-episode data-key="' + id + '" data-ep="' + e.id + '">队列</button>' +
              '<button type="button" class="mp-epmore" data-open-episode data-key="' + id + '" data-ep="' + e.id + '" aria-label="更多">' + icon('more') + '</button>' +
            '</div>' + (on ? eq() : '') + '</article>';
        }).join('') : '<div class="mp-empty">这档节目还没有单集。</div>') + '</div>' +
      '</div>';
    return shell(body, { tint: show, header: '' });
  }

  /* ============================================================
     episode：单集页（真机 paintEpisodeMobile）
     ============================================================ */
  function episodeScreen() {
    const id = S.arg || S.playing.show;
    const show = showById(id);
    const ep = epsOf(id).find((e) => e.id === S.epArg) || epsOf(id)[0] || EPISODES[0];
    const fav = !!S.favEps[id + ':' + ep.id];
    const body =
      '<div class="mp-eph" data-open-podcast="' + id + '" role="button" tabindex="0" aria-label="查看节目详情">' + art(show, 'mp-epart', 22) + '</div>' +
      '<h1 class="mp-ephead">' + esc(ep.title) + '</h1>' +
      '<div class="mp-epsub">' + esc([show.name, ep.ago, mpDur(ep.dur), CHAPTERS.length + ' 章'].join(' · ')) + '</div>' +
      '<div class="mp-epbig">' +
        '<button type="button" class="mp-btn big primary" data-play-episode data-key="' + id + '" data-ep="' + ep.id + '">' + playIco() + '播放</button>' +
        '<button type="button" class="mp-btn big soft" data-read-episode="1" data-key="' + id + '" data-ep="' + ep.id + '">读文字稿</button>' +
      '</div>' +
      '<div class="mp-epchips">' +
        '<button type="button" class="mp-chip" data-queue-episode data-key="' + id + '" data-ep="' + ep.id + '">' + icon('queue') + '加入队列</button>' +
        '<button type="button" class="mp-chip" data-sheet2="download" data-offline-episode data-key="' + id + '" data-ep="' + ep.id + '">' + icon('download') + '下载</button>' +
        '<button type="button" class="mp-chip" data-route="video">' + icon('play') + '视频</button>' +
        '<button type="button" class="mp-chip" data-fav-episode data-key="' + id + '" data-ep="' + ep.id + '">' + icon('star') + (fav ? '已收藏' : '收藏') + '</button>' +
        '<button type="button" class="mp-chip" data-sheet2="share" data-copy-link data-key="' + id + '" data-ep="' + ep.id + '">' + icon('share') + '分享</button>' +
      '</div>' +
      '<section class="mp-sec mp-sec-pad"><div class="mp-head"><h2>章节</h2></div>' +
        '<div class="mp-chapters">' + CHAPTERS.map((c, i) =>
          '<button type="button" class="mp-chap" data-mtchap="' + i + '" data-mtchap-start="' + c.start + '">' +
          '<span class="mp-chap-num">' + (i + 1) + '</span>' +
          '<span class="mp-chap-name">' + esc(c.title) + '</span>' +
          '<span class="mp-chap-time">' + fmt(c.start) + '</span></button>').join('') + '</div></section>' +
      '<section class="mp-sec mp-sec-pad" id="mtEpTx"><div class="mp-head"><h2>文字稿</h2>' +
        '<button type="button" class="mp-more" data-read-episode="1" data-key="' + id + '" data-ep="' + ep.id + '">读全文</button></div>' +
        '<div class="mp-tx" id="mtEpTxBody">' + TRANSCRIPT.slice(0, 3).map((l, k) =>
          '<div class="mp-txline" data-li="' + k + '"><div class="mp-txq">' + esc(l.en) + '</div>' +
          (S.zh !== 'off' ? '<div class="mp-txzh">' + esc(l.zh) + '</div>' : '') + '</div>').join('') + '</div></section>' +
      '<section class="mp-sec mp-sec-pad"><div class="mp-head"><h2>节目说明</h2></div>' +
        '<div class="mp-shownotes">' + esc(show.host + ' 出品，' + show.freq + '更新。这一集我们聊了那些被删掉的戏。') + '</div></section>';
    return shell(body, { tint: show, header: crumb('单集') });
  }

  /* ============================================================
     station：电台详情（真机 20-radio.js 的 rs-* / rc-*）
     ============================================================ */
  function stationScreen() {
    const st = stationById(S.arg || S.radio || STATIONS[0].id);
    const list = schedOf(st);
    const pr = nowProgram(st);
    const on = S.radio === st.id;
    const body =
      '<div class="bleed st">' + stArt(st, 'rs-logo big', 42) + '</div>' +
      '<div class="show-top">' +
        '<button type="button" class="mt-ib" data-act="back" aria-label="返回">' + icon('back') + '</button>' +
        '<button type="button" class="mt-ib" data-radio-fav="' + st.id + '" aria-label="收藏">' + icon('star') + '</button>' +
      '</div>' +
      '<div class="show-scroll st">' +
        '<h2 class="rs-name">' + esc(st.name) + '</h2>' +
        '<div class="rs-meta">' + esc(st.city) + ' · ' + esc(st.freq) + '</div>' +
        '<div class="rs-text">' + esc(st.desc) + '</div>' +
        '<div class="mp-podacts">' +
          '<button type="button" class="mp-btn primary" data-radio-play="' + st.id + '">' + icon(on && S.livePlaying ? 'pause' : 'play', 'fill') + (on && S.livePlaying ? '正在收听' : '收听直播') + '</button>' +
          '<button type="button" class="mp-btn soft' + (S.fav[st.id] ? ' on' : '') + '" data-radio-fav="' + st.id + '">' + icon('star') + (S.fav[st.id] ? '已收藏' : '收藏') + '</button>' +
        '</div>' +
        '<div class="mp-grp">今天节目单</div>' +
        '<div class="mp-chapters">' + list.map((x) => {
          const isNow = x.start === pr.start;
          const done = x.end <= NOW_MIN;
          return '<button type="button" class="mp-chap' + (isNow ? ' on' : '') + (done ? ' done' : '') + '" data-radio-play="' + st.id + '">' +
            '<span class="mp-chap-num num">' + x.t + '</span>' +
            '<span class="mp-chap-name">' + esc(x.name) + '</span>' +
            '<span class="mp-chap-time">' + (isNow ? '正在播出' : done ? '已播出' : '– ' + clock(x.end)) + '</span>' +
            (isNow ? eq() : '') + '</button>';
        }).join('') + '</div>' +
      '</div>';
    return shell(body, { tint: st, header: '' });
  }

  /* ============================================================
     lyrics：文字稿 / 阅读页（真机 .mt-rd + #mtPlayerCover 的传输控件）
     ============================================================ */
  function readerPanel(tab) {
    if (tab === 'notes') {
      return S.notes.length
        ? '<div class="mt-rd-list">' + S.notes.map((n) =>
          '<button type="button" class="mt-rd-item" data-rd-seek="0"><span class="mt-rd-ic">' + icon('note') + '</span>' +
          '<span class="mt-rd-body"><span class="mt-rd-t">' + esc(n.title) + '</span>' +
          '<span class="mt-rd-s">' + esc(n.body) + '</span><span class="mt-rd-d">' + esc(n.at) + '</span></span></button>').join('') + '</div>'
        : '<div class="mp-note">还没有这一集的笔记。在「笔记」页记一条，会自动关联节目。</div>';
    }
    if (tab === 'marks') {
      return S.bookmarks.length
        ? '<div class="mt-rd-list">' + S.bookmarks.map((b) =>
          '<button type="button" class="mt-rd-item" data-rd-seek="' + b.t + '"><span class="mt-rd-ic">' + icon('bookmark') + '</span>' +
          '<span class="mt-rd-body"><span class="mt-rd-t">' + esc(b.text) + '</span>' +
          '<span class="mt-rd-s">' + esc(b.show) + '</span><span class="mt-rd-d">' + fmt(b.t) + '</span></span></button>').join('') + '</div>'
        : '<div class="mp-note">还没有书签。播放时在句子上点「收藏当前句」。</div>';
    }
    if (tab === 'vocab') {
      return S.vocab.length
        ? '<div class="mt-rd-list">' + S.vocab.map((v) =>
          '<button type="button" class="mt-rd-item" data-rd-seek="0"><span class="mt-rd-ic">' + icon('book') + '</span>' +
          '<span class="mt-rd-body"><span class="mt-rd-t">' + esc(v.word) + '</span>' +
          '<span class="mt-rd-s">' + esc(v.meaning) + '</span>' +
          '<span class="mt-rd-d">' + [v.status === 'known' ? '已掌握' : '学习中', v.due ? '到期 ' + v.due : ''].filter(Boolean).join(' · ') + '</span></span></button>').join('') + '</div>'
        : '<div class="mp-note">生词本还是空的。在文字稿里点任意单词，可以查词并加入生词本。</div>';
    }
    return '<div class="mt-rd-list">' + CHAPTERS.map((c, i) =>
      '<button type="button" class="mt-rd-item" data-rd-seek="' + c.start + '"><span class="mt-rd-ic">' + icon('list') + '</span>' +
      '<span class="mt-rd-body"><span class="mt-rd-t">' + esc(c.title) + '</span>' +
      '<span class="mt-rd-d">' + fmt(c.start) + '</span></span></button>').join('') + '</div>';
  }

  /* 播放页芯片浮层（真机 mtPcSheet）：标题 + 竖排行，当前项右侧带「当前」。
     行的点击回调按索引存在 PCS_ROWS 里，对应真机闭包里的 rows。 */
  let PCS_ROWS = [];
  function pcsSheet(title, rows) {
    return '<div class="mt-pcs" data-state="open"><div class="mt-pcs-scrim" data-pcs-close></div>' +
      '<div class="mt-pcs-panel"><h3>' + esc(title) + '</h3>' +
      rows.map((r, i) => '<button type="button" class="mt-pcs-row' + (r.on ? ' on' : '') + '" data-pcs="' + i + '">' +
        '<span>' + esc(r.label) + '</span>' + (r.on ? '<i>当前</i>' : '') + '</button>').join('') +
      '</div></div>';
  }

  function playerCover(o) {
    o = o || {};
    const live = isLive();
    const show = curShow();
    const ep = curEp();
    const st = curStation();
    const dur = live ? 0 : (ep.dur || 1);
    const cur = live ? S.liveSec : S.playing.t;
    const pct = live ? 0 : Math.min(100, (cur / dur) * 100);
    const playing = live ? S.livePlaying : S.playing.playing;
    const title = live ? nowProgram(st).name : ep.title;
    const sub = live ? '<i class="live-dot"></i>' + esc(st.name) + ' · 直播' : esc(show.name);
    const artEl = live ? stArt(st, 'mp-live-logo', 40) : art(show, 'mt-pc-art', 30);
    /* 播放页芯片浮层：结构与真机 mtPcSheet 完全一致 ——
       .mt-pcs > .mt-pcs-scrim[data-pcs-close] + .mt-pcs-panel > h3 + .mt-pcs-row[data-pcs=i]。
       行的 data-pcs 是**索引**不是取值（真机把 rows 闭包进 mtPcSheet，这里存进 PCS_ROWS）。 */
    PCS_ROWS = [];
    let panel = '';
    if (S.pcs === 'rate') {
      PCS_ROWS = PC_RATES.map((r) => ({ label: r + '×', on: S.rate === r, run: () => { S.rate = r; } }));
      panel = pcsSheet('播放速度', PCS_ROWS);
    } else if (S.pcs === 'sleep') {
      PCS_ROWS = SLEEP_OPTS.map(([k, label]) => ({ label, on: S.sleep === k, run: () => { S.sleep = k; } }));
      panel = pcsSheet('睡眠定时', PCS_ROWS);
    } else if (S.pcs === 'chapter') {
      PCS_ROWS = CHAPTERS.map((c) => ({ label: fmt(c.start) + '  ' + c.title, on: false, run: () => { S.playing.t = c.start; } }));
      panel = pcsSheet('章节', PCS_ROWS);
    }
    return '<div class="mt-pcover" id="mtPlayerCover" data-state="' + (S.pcOpen ? 'open' : 'closed') + '">' +
      '<div class="mt-pc-grab"><button type="button" class="mt-pc-close" data-mtpc-close aria-label="收起播放器">' + icon('chev-d') + '</button>' +
        '<span class="mt-pc-kicker">正在播放</span>' +
        '<button type="button" class="mt-pc-more" data-sheet2="pcmore" data-mtpc-more aria-label="更多">' + icon('more') + '</button></div>' +
      '<div class="mt-pc-artbox" id="mtPcArt" data-act="openReader">' + artEl + '</div>' +
      '<h2 id="mtPcTitle" data-act="openReader">' + esc(title) + '</h2>' +
      '<div class="mt-pc-show" id="mtPcShow">' + sub + '</div>' +
      (live
        ? '<div class="mp-live-bar"><span style="width:' + Math.max(6, Math.round((NOW_MIN % 60) / 60 * 100)) + '%"></span></div>' +
          '<div class="mt-pc-times"><span class="num">' + clock(NOW_MIN) + '</span><span class="num">还有 ' + Math.max(0, Math.round(nowProgram(st).end - NOW_MIN)) + ' 分钟</span></div>'
        : '<div class="mt-pc-seek" data-mtpc-seek><div class="mt-pc-track"><i id="mtPcFill" style="width:' + pct + '%"></i>' +
          '<span id="mtPcKnob" class="mt-pc-knob" style="left:' + pct + '%"></span></div>' +
          '<div class="mt-pc-times"><span class="num" id="mtPcCur">' + fmt(cur) + '</span>' +
          '<span class="num" id="mtPcLeft">−' + fmt(Math.max(0, dur - cur)) + '</span></div></div>') +
      '<div class="mt-pc-ctl">' +
        '<button type="button" class="mt-pc-btn" data-mtpc-prev aria-label="上一集">' + icon('prev') + '</button>' +
        '<button type="button" class="mt-pc-btn skip" data-mtpc-back aria-label="后退 15 秒">−15″</button>' +
        '<button type="button" class="mt-pc-play' + (playing ? ' playing' : '') + '" id="mtPcPlay" data-mtpc-toggle aria-label="播放/暂停">' +
          icon('play', 'i-play') + icon('pause', 'i-pause') + '</button>' +
        '<button type="button" class="mt-pc-btn skip" data-mtpc-forward aria-label="前进 30 秒">+30″</button>' +
        '<button type="button" class="mt-pc-btn" data-mtpc-next aria-label="下一集">' + icon('next') + '</button>' +
      '</div>' +
      '<div class="mt-pc-chips">' + PC_CHIPS.map(([key, ic, label]) =>
        '<button type="button" class="mp-chip icon' + (key === 'star' && S.star ? ' on' : '') + '" data-mtpc-action="' + key + '">' +
        icon(ic) + '<span>' + (key === 'star' && S.star ? '已收藏' : key === 'rate' ? S.rate + '×' : key === 'translate' ? (S.zh === 'off' ? '仅英文' : '译文') : label) + '</span></button>').join('') +
      '</div>' + panel +
    '</div>';
  }

  /* 真机 mini 播放条（base.html 的 #miniPlayer）：
     .mini-player > .mini-main > .mini-cover / .mini-info(strong#miniTitle + small#miniMeta)
       / .mini-controls(.mini-step#miniPrev / .mini-back15#miniBack15 / .mini-play#miniPlay / .mini-step#miniNext)
       / .mini-track(.progress > i#miniFill + small#miniTime) / .mini-open#miniExpand
     真机歌词不在 #mtPlayerCover 里（那层只有封面/标题/进度/传输/芯片），歌词在阅读页。 */
  function miniPlayer() {
    const live = isLive();
    const ep = curEp();
    const show = curShow();
    const st = curStation();
    const playing = live ? S.livePlaying : S.playing.playing;
    const dur = live ? 1 : (ep.dur || 1);
    const cur = live ? 0 : (S.playing.t || 0);
    const pct = live ? 0 : Math.min(100, (cur / dur) * 100);
    const title = live ? nowProgram(st).name : ep.title;
    const meta = live ? '<i class="live-dot"></i>' + esc(st.name) + ' · 直播' : esc(show.name);
    const cover = live ? stArt(st, 'mini-cover-art', 18) : art(show, 'mini-cover-art', 16);
    return '<div class="mini-player" id="miniPlayer">' +
      '<div class="mini-main">' +
        '<div class="mini-cover" id="miniCover" title="打开播放器" data-act="openPlayer">' + cover + '</div>' +
        '<div class="mini-info" id="miniOpen" data-act="openPlayer"><strong id="miniTitle">' + esc(title) + '</strong><small id="miniMeta">' + meta + '</small></div>' +
        '<div class="mini-controls">' +
          '<button type="button" class="mini-step" id="miniPrev" data-act="prev" aria-label="上一集">' + icon('prev') + '</button>' +
          '<button type="button" class="mini-back15" id="miniBack15" data-act="back15" aria-label="回退 15 秒">' + icon('back15') + '</button>' +
          '<button type="button" class="mini-play' + (playing ? ' playing' : '') + '" id="miniPlay" data-act="toggle" aria-label="播放">' +
            icon('play', 'i-play') + icon('pause', 'i-pause') + '</button>' +
          '<button type="button" class="mini-step" id="miniNext" data-act="next" aria-label="下一集">' + icon('next') + '</button>' +
        '</div>' +
        '<div class="mini-track"><div class="progress"><i id="miniFill" style="width:' + pct.toFixed(1) + '%"></i></div>' +
          '<small id="miniTime" class="num">' + fmt(cur) + ' / ' + fmt(dur) + '</small></div>' +
      '</div>' +
    '</div>';
  }

  /* 歌词 / 阅读页。
     真机模型：歌词在阅读页（.mt-rd + .mt-rd-tabs + #transcript），运输键是 #miniPlayer；
     #mtPlayerCover 是**另一屏**（封面 + 进度 + 传输 + 芯片），两者不叠。
     所以这里 S.rdOpen 决定当前是阅读页还是播放封面页——原来两层同时画、还把整屏 dim 到 0.5，
     封面和歌词互相压、字都糊了。 */
  function lyricsScreen() {
    const show = curShow();
    const ep = curEp();
    const idx = sentIdx(S.playing.t);
    if (!S.rdOpen) return shell(playerCover(), { tint: show, dock: false, header: '' });
    const body =
      '<div class="mt-rd" data-state="open">' +
        '<div class="mt-rd-top">' +
          '<button type="button" class="mt-rd-ib" data-rd-collapse aria-label="收起阅读页">' + icon('chev-d') + '</button>' +
          '<div class="mt-rd-title" id="mtRdTitle">' + esc(ep.title) + '</div>' +
          '<button type="button" class="mt-rd-ib" data-sheet2="find" data-rd-find aria-label="查找">' + icon('search') + '</button>' +
          '<button type="button" class="mt-rd-ib" data-sheet2="reader" data-rd-type aria-label="阅读设置">' + icon('aa') + '</button>' +
          '<button type="button" class="mt-rd-ib" data-sheet2="rdmore" data-rd-more aria-label="更多">' + icon('more') + '</button>' +
        '</div>' +
        '<div class="mt-rd-tabs">' + RD_TABS.map(([k, label]) =>
          '<button type="button" class="mt-rd-tab' + (S.rdTab === k ? ' on' : '') + '" data-rd-tab="' + k + '">' + label + '</button>').join('') +
        '</div>' +
        (S.rdTab === 'text'
          ? '<div class="lyr" id="transcript" data-idx="' + idx + '">' + linesHTML(idx) + '</div>'
          : '<div class="mt-rd-panel" id="mtRdPanel">' + readerPanel(S.rdTab) + '</div>') +
      '</div>' + miniPlayer();
    return shell(body, { tint: show, dock: false, header: '' });
  }

  /* ============================================================
     live：直播播放页
     ============================================================ */
  function liveScreen() {
    const st = curStation();
    const pr = nowProgram(st);
    const nx = nextProgram(st);
    /* 「接下来」这一行只挂一档，下面留了半屏空白：补一段随后三档的小节目单，
       填住那块空、也给「要不要继续听」提供判断依据（数据来自同一份 sched）。 */
    const sched = schedOf(st).filter((x) => x.start > NOW_MIN).slice(0, S.device === 'small' ? 2 : 3);
    const body =
      '<div class="lv">' +
        '<button type="button" class="mt-pc-close" data-act="back" aria-label="收起">' + icon('chev-d') + '</button>' +
        '<div class="lv-art">' + stArt(st, 'mp-live-logo', 44) + '<span class="lv-pulse"></span><span class="lv-pulse d2"></span></div>' +
        '<div class="lv-kicker"><i class="live-dot"></i>直播 · ' + esc(st.city) + '</div>' +
        '<h2 class="lv-title">' + esc(pr.name) + '</h2>' +
        '<div class="lv-sub">' + esc(st.name) + '</div>' +
        '<div class="mp-live-bar"><span style="width:' + Math.max(6, Math.round((NOW_MIN % 60) / 60 * 100)) + '%"></span></div>' +
        '<div class="mt-pc-times"><span class="num">' + clock(pr.start) + '</span><span class="num">还有 ' + Math.max(0, Math.round(pr.end - NOW_MIN)) + ' 分钟</span></div>' +
        (nx ? '<div class="lv-next">接下来 · ' + clock(nx.start) + ' · ' + esc(nx.name) + '</div>' : '') +
        (sched.length ? '<div class="lv-sched">' + sched.map((x) =>
          '<div class="lv-sched-row"><span class="num">' + clock(x.start) + '</span>' +
          '<span class="lv-sched-name">' + esc(x.name) + '</span></div>').join('') + '</div>' : '') +
        '<div class="mt-pc-ctl">' +
          '<button type="button" class="mt-pc-btn" data-act="prevStation" aria-label="上一台">' + icon('prev') + '</button>' +
          '<button type="button" class="mt-pc-play' + (S.livePlaying ? ' playing' : '') + '" data-act="toggle" aria-label="播放/暂停">' + icon('play', 'i-play') + icon('pause', 'i-pause') + '</button>' +
          '<button type="button" class="mt-pc-btn" data-act="nextStation" aria-label="下一台">' + icon('next') + '</button>' +
        '</div>' +
      '</div>';
    /* 不再 dim：dim 是「有浮层盖在上面」时压暗底层用的，直播页本身就是前台页 */
    return shell(body, { tint: st, dock: false, header: '' });
  }

  /* ============================================================
     search：搜索（真机 paintSearchMobile）
     ============================================================ */
  function searchScreen() {
    const q = S.q.trim().toLowerCase();
    const hitShows = q ? SHOWS.filter((s) => (s.name + ' ' + s.host + ' ' + s.cat).toLowerCase().includes(q)) : [];
    const hitEps = q ? EPISODES.filter((e) => e.title.toLowerCase().includes(q)).slice(0, 6) : [];
    const hitSt = q ? STATIONS.filter((s) => (s.name + ' ' + s.city).toLowerCase().includes(q)) : [];
    const inScope = (kind) => S.scope === 'all' || S.scope === kind;
    const body =
      '<div class="ms-top"><button type="button" class="ms-back" data-ms-back aria-label="返回">' + icon('back') + '</button>' +
        '<div class="mp-field ms-field">' + searchIco() +
        '<input id="mtSearchQ" placeholder="搜索节目、单集、文字稿" autocomplete="off" value="' + esc(S.q) + '"></div>' +
        '<button type="button" class="ms-cancel" data-ms-cancel>取消</button></div>' +
      '<div class="mp-chips ms-chips">' + SEARCH_TABS.map(([k, label]) =>
        '<button type="button" class="mp-chip' + (S.scope === k ? ' on' : '') + '" data-ms-tab="' + k + '">' + label + '</button>').join('') + '</div>' +
      (q
        ? '<div class="ms-results" id="mtSearchResults">' +
          (inScope('podcasts') && hitShows.length ? '<div class="mp-grp">节目</div>' + showRows(hitShows) : '') +
          (inScope('all') && hitSt.length ? '<div class="mp-grp">电台</div>' + stationRows(hitSt) : '') +
          (inScope('episodes') && hitEps.length ? '<div class="mp-grp">单集</div>' + epRows(hitEps) : '') +
          (!hitShows.length && !hitEps.length && !hitSt.length ? '<div class="mp-empty">没有匹配「' + esc(S.q) + '」的结果</div>' : '') +
          '</div>'
        : '<div class="ms-recent"><div class="ms-label">最近搜索</div>' +
          (S.recent.length ? S.recent.map((term) =>
            '<div class="ms-row"><span class="ms-clock">' + icon('clock') + '</span>' +
            '<button type="button" class="ms-term" data-ms-run="' + esc(term) + '">' + esc(term) + '</button>' +
            '<button type="button" class="ms-x" data-ms-del="' + esc(term) + '" aria-label="删除">×</button></div>').join('')
            : '<div class="ms-hint">还没有搜索记录</div>') +
          '</div>' +
          '<div class="ms-tries"><div class="ms-label">试试搜索</div><div class="ms-trychips">' +
          ['剧本', '排练', '地铁图', '记忆', '算法'].map((term) =>
            '<button type="button" class="mp-chip" data-ms-run="' + esc(term) + '">' + esc(term) + '</button>').join('') +
          '</div></div>');
    return shell(body, { header: '' });
  }

  /* ============================================================
     二级页：队列 / 收件箱 / 历史 / 收藏 / 书签 / 笔记 / 统计 / 下载 / 本地
     ============================================================ */
  function queueScreen() {
    const cur = isLive() ? null : { title: curEp().title, show: curShow().name, key: curShow().id, id: curEp().id };
    const body =
      '<div class="mp-grp">正在播放</div>' +
      (cur ? '<div class="mp-qnow">' + art(curShow(), 'mp-ql-now', 18) +
        '<div class="mp-qnow-text"><span class="mp-qnow-kicker">' + esc(cur.show) + '</span><b>' + esc(cur.title) + '</b></div>' +
        '<button type="button" class="mp-qnow-play" data-play-episode data-key="' + cur.key + '" data-ep="' + cur.id + '" aria-label="继续播放">' + playIco() + '</button></div>'
        : '<div class="mp-empty">还没有正在播放的单集</div>') +
      '<div class="mp-grp">接下来 ' + S.queue.length + ' 集</div>' +
      '<div class="mp-lrows q-rows">' +
      (S.queue.length ? S.queue.map((item, i) =>
        '<div class="mp-qrow" data-qidx="' + i + '">' +
          '<span class="mp-qdrag" role="button" tabindex="0" aria-label="拖动调整顺序">' + sortIco() + '</span>' +
          art(showById(item.key), 'mp-ql-art', 16) +
          '<button type="button" class="mp-qtext" data-play-episode data-key="' + item.key + '" data-ep="' + item.ep + '">' +
            '<span class="mp-qname">' + esc(item.title) + '</span>' +
            '<span class="mp-qmeta">' + esc(item.show) + (item.duration ? ' · ' + mpDur(item.duration) : '') + '</span></button>' +
          '<button type="button" class="mp-qx" data-remove-queue="' + i + '" aria-label="移出队列">' + icon('close') + '</button>' +
        '</div>').join('') : '<div class="mp-empty">队列是空的。在播客或单集页点「＋ 队列」。</div>') +
      '</div>' +
      '<div class="mp-qnote">' + icon('info') + '<span>队列播完后自动停止。拖动 <i class="mp-qnote-handle">' + sortIco() + '</i> 可调整顺序。</span></div>';
    return shell(body, { header: crumb('队列') });
  }

  function inboxScreen() {
    const body = S.inbox.length
      ? '<div class="mp-rows">' + S.inbox.map((it, i) =>
        '<div class="mp-row"' + (it.unread ? ' data-unread="1"' : '') + '>' + art(showById(it.key), 'mp-art', 20) +
        '<div class="mp-row-main"><span class="mp-row-t">' + esc(it.title) + '</span>' +
        '<span class="mp-row-s">' + esc(it.show) + ' · ' + esc(it.ago) + '</span></div>' +
        '<span class="mp-row-act">' +
          '<button type="button" class="mp-epbtn soft" data-inbox-played="' + i + '">' + (it.unread ? '标已读' : '已读') + '</button>' +
          '<button type="button" class="mp-qx" data-inbox-remove="' + i + '" aria-label="移除">' + icon('close') + '</button>' +
        '</span></div>').join('') + '</div>'
      : '<div class="mp-empty">收件箱是空的。订阅节目的新单集会出现在这里。</div>';
    return shell(body, { header: crumb('收件箱') });
  }

  function historyScreen() {
    const body = S.progress.length
      ? '<div class="mp-rows">' + S.progress.map((p) =>
        '<div class="mp-row" data-open-episode data-key="' + p.key + '" data-ep="">' + art(showById(p.key), 'mp-art', 20) +
        '<div class="mp-row-main"><span class="mp-row-t">' + esc(p.title) + '</span>' +
        '<span class="mp-row-s">' + esc(p.show) + ' · ' + (p.d && p.t >= p.d - 30 ? '已听完' : '听到 ' + fmt(p.t)) + '</span></div>' +
        '<span class="mp-rowsep">' + chev() + '</span></div>').join('') + '</div>'
      : '<div class="mp-empty">还没有收听历史。</div>';
    return shell(body, { header: crumb('收听历史') });
  }

  function favoritesScreen() {
    const keys = Object.keys(S.favEps);
    const body = keys.length
      ? '<div class="mp-rows">' + keys.map((k) => {
        const [sid, eid] = k.split(':');
        const ep = EPISODES.find((e) => e.id === eid) || EPISODES[0];
        return '<div class="mp-row" data-open-episode data-key="' + sid + '" data-ep="' + eid + '">' + art(showById(sid), 'mp-art', 20) +
          '<div class="mp-row-main"><span class="mp-row-t">' + esc(ep.title) + '</span>' +
          '<span class="mp-row-s">' + esc(showById(sid).name) + '</span></div>' +
          '<span class="mp-row-act"><button type="button" class="mp-qx" data-fav-episode data-key="' + sid + '" data-ep="' + eid + '" aria-label="取消收藏">' + icon('close') + '</button></span></div>';
      }).join('') + '</div>'
      : '<div class="mp-empty">还没有收藏。在单集页点「收藏」。</div>';
    return shell(body, { header: crumb('收藏') });
  }

  /* 书签 / 笔记：真机 paintBookmarksMobile / paintNotesMobile 用 .mp-ncard 引用卡
     （mtNoteCard）：左侧薄荷竖条的引用 + 可选译句 + 底部出处，卡片本身带 data-resume，
     点一下回到原文位置。不是阅读页内部的 .mt-rd-list。 */
  function noteCards(title, cards, empty) {
    const body = cards.length
      ? cards.map((c) =>
        '<div class="mp-ncard" data-resume data-key="' + esc(c.key) + '" data-ep="' + esc(c.ep) + '" data-t="' + (c.t || 0) + '">' +
        '<div class="mp-nc-q">' + esc(c.quote) + '</div>' +
        (c.line ? '<div class="mp-nc-line">' + esc(c.line) + '</div>' : '') +
        '<div class="mp-nc-f">' + icon(c.ic) + '<span>' + esc(c.foot) + '</span></div></div>').join('')
      : '<div class="mp-empty">' + empty + '</div>';
    return shell(body, { header: crumb(title) });
  }

  function bookmarksScreen() {
    const ep = (epsOf('hwmym')[0] || {}).id || '';
    return noteCards('书签', S.bookmarks.map((b) => ({
      key: 'hwmym', ep, t: b.t || 0, ic: 'bookmark',
      quote: '“' + b.text + '”', line: '', foot: b.show + ' · 第 ' + (b.t || 0) + ' 秒',
    })), '还没有书签。阅读页在句子上点 ☆ 收藏当前句，之后从这里跳回去。');
  }
  function notesScreen() {
    const ep = (epsOf('hwmym')[0] || {}).id || '';
    return noteCards('笔记', S.notes.map((n) => ({
      key: 'hwmym', ep, t: 0, ic: 'note',
      quote: n.title, line: n.body, foot: [n.show, n.at].filter(Boolean).join(' · '),
    })), '还没有笔记。阅读页长按一句就能记。');
  }

  function statsScreen() {
    const total = S.progress.reduce((sum, p) => sum + Math.min(p.t, p.d || p.t), 0);
    const finished = S.progress.filter((p) => p.d && p.t >= p.d - 30).length;
    const byShow = new Map();
    S.progress.forEach((p) => byShow.set(p.key, (byShow.get(p.key) || 0) + p.t));
    const top = [...byShow.entries()].map(([k, sec]) => ({ name: showById(k).name, sec })).sort((a, b) => b.sec - a.sec).slice(0, 5);
    const topMax = Math.max(1, top[0] ? top[0].sec : 1);
    const days = [];
    const wd = new Date().getDay();
    for (let i = 6; i >= 0; i--) {
      const sec = S.progress.filter((p) => p.at === i).reduce((sum, p) => sum + p.t, 0);
      /* 和「我的 · 本月收听」同一口径：on = 这天听过（柱白），today 只加粗标签，
         星期几由真实 getDay() 倒推——旧写法 (6-i)%7 会把今天标成别的星期。 */
      days.push({ sec, ts: i, on: sec > 0, today: i === 0, label: '日一二三四五六'[(wd - i + 7) % 7] });
    }
    const dayMax = Math.max(1, ...days.map((d) => d.sec));
    const detail = S.stDay != null
      ? '<div class="st-detail" id="mtStDay"><div class="st-detail-h">12月' + (6 - S.stDay) + '日</div>' +
        S.progress.filter((p) => p.at === S.stDay).map((p) =>
          '<div class="st-detail-row"><span class="st-detail-t">' + esc(p.title) + '</span>' +
          '<span class="st-detail-s">' + fmt(p.t) + '</span></div>').join('') +
        '<button type="button" class="mp-btn soft" data-act="stday" data-arg="">收起</button></div>'
      : '<div class="st-detail" id="mtStDay" hidden></div>';
    const body =
      '<div class="st-tiles">' +
        '<div class="st-tile"><b>' + Math.round(total / 3600) + '<small>小时</small></b><span>本月时长</span></div>' +
        '<div class="st-tile"><b>' + finished + '<small>集</small></b><span>听完</span></div>' +
        '<div class="st-tile"><b>7<small>天</small></b><span>连续</span></div>' +
      '</div>' +
      '<section class="mp-sec"><div class="mp-head"><h2>听最多的节目</h2><span class="mp-sec-hint">全部时间</span></div>' +
        '<div class="st-shows">' + top.map((s) =>
          '<div class="st-show"><span class="st-show-name">' + esc(s.name) + '</span>' +
          '<span class="st-show-bar"><i style="width:' + Math.max(6, Math.round(s.sec / topMax * 100)) + '%"></i></span>' +
          /* 时长按真实秒数写：原来 Math.max(1, round(sec/3600)) 把所有不满一小时的都显示成
             「1 小时」，条长却各不相同，看着像数据错了。 */
          '<span class="st-show-h">' + mpDur(s.sec) + '</span></div>').join('') + '</div></section>' +
      '<section class="mp-sec"><div class="mp-head"><h2>最近 7 天</h2><span class="mp-sec-hint">点一天看明细</span></div>' +
        '<div class="st-week">' + days.map((d) =>
          '<button type="button" class="st-day' + (d.on ? ' on' : '') + (d.today ? ' today' : '') + (S.stDay === d.ts ? ' sel' : '') + '" data-stday="' + d.ts + '"' +
          ' aria-label="' + d.label + ' ' + mpDur(d.sec) + '"' + (S.stDay === d.ts ? ' aria-pressed="true"' : '') + '>' +
          '<span class="st-day-bar"><i' + (d.on ? ' class="on"' : '') + ' style="height:' + (d.sec ? Math.max(8, Math.round(d.sec / dayMax * 100)) : 4) + '%"></i></span>' +
          '<small>' + d.label + '</small></button>').join('') + '</div>' + detail + '</section>' +
      '<section class="mp-sec"><div class="mp-head"><h2>年度回顾</h2><span class="mp-sec-hint">2026 ›</span></div></section>' +
      /* 真机是 12 个月横滑；原来只画了一张 12 月卡，看着像「年度没做」。 */
      '<div class="st-year" id="mtYearMonths">' + Array.from({ length: 12 }, (_, i) => {
        const h = Math.max(1, Math.round((total / 3600 || 3) * (0.35 + 0.1 * ((i * 7) % 6))));
        const eps = Math.max(1, Math.round(S.progress.length * (i + 1) / 12));
        return '<div class="st-ycard' + (i === 11 ? ' on' : '') + '"><div class="st-y-m">' + (i + 1) + ' 月</div>' +
          '<div class="st-y-b">' + h + '<small>小时</small></div>' +
          '<div class="st-y-l">听了 <b>' + eps + '</b> 集 · 平均每天 <b>' + Math.max(1, Math.round(h * 60 / 30)) + '</b> 分钟</div></div>';
      }).join('') + '</div>';
    return shell(body, { header: crumb('统计与回顾') });
  }

  function downloadsScreen() {
    const sizeOf = (x) => (x.state === 'done' ? x.size : Math.round(x.size * (x.pct || 0) / 100)) + ' MB';
    const rows = S.dl.map((x, i) => {
      const ep = EPISODES.find((e) => e.id === x.ep) || EPISODES[0];
      const show = showById(x.key);
      const done = x.state === 'done';
      return '<div class="mp-row" data-open-episode data-key="' + x.key + '" data-ep="' + x.ep + '">' + art(show, 'mp-art', 20) +
        '<div class="mp-row-main"><span class="mp-row-t">' + esc(ep.title) + '</span>' +
        '<span class="mp-row-s">' + (done ? '已下载 · ' + sizeOf(x) : '下载中 ' + (x.pct || 0) + '% · ' + sizeOf(x)) + '</span>' +
        (done ? '' : '<span class="dl-bar"><i style="width:' + (x.pct || 0) + '%"></i></span>') + '</div>' +
        '<span class="mp-row-act"><button type="button" class="mp-qx" data-dl-remove="' + i + '" aria-label="删除下载">' + icon('close') + '</button></span></div>';
    }).join('');
    const total = S.dl.reduce((n, x) => n + (x.state === 'done' ? x.size : 0), 0);
    const body =
      '<div class="dl-sum"><div><b>' + (total ? (total / 1024).toFixed(2) + ' GB' : '0 MB') + '</b>' +
        '<span>' + S.dl.length + ' 集 · 文字稿随单集一起存</span></div>' +
        '<button type="button" class="mp-btn soft" data-dl-add>' + icon('download') + '下载当前单集</button></div>' +
      (S.dl.length
        ? '<div class="mp-rows">' + rows + '</div>' +
          '<div class="mp-podacts pad-x"><button type="button" class="mp-btn soft" data-dl-clear="1">全部删除</button></div>'
        : '<div class="mp-empty">还没有下载。在单集页点「下载」把单集存到本地。</div>') +
      '<div class="mp-qnote">' + icon('info') + '<span>下载的单集会连文字稿一起存下来，离线也能读。删除只删本机文件，不影响订阅。</span></div>';
    return shell(body, { header: crumb('下载') });
  }

  function localScreen() {
    const rows = S.locals.map((f, i) =>
      '<div class="mp-row">' + '<span class="mp-icbox">' + icon('radio') + '</span>' +
        '<div class="mp-row-main"><span class="mp-row-t">' + esc(f.name) + '</span>' +
        '<span class="mp-row-s">' + mpDur(f.dur) + ' · ' + (f.state === 'done' ? '已转写' : '待转写') + '</span></div>' +
        '<span class="mp-row-act"><button type="button" class="mp-qx" data-local-del="' + i + '" aria-label="移除">' + icon('close') + '</button></span></div>').join('');
    const body =
      '<div class="mp-podacts pad-x">' +
        '<button type="button" class="mp-btn primary" data-sheet2="import">' + icon('folder') + '导入音频</button>' +
        '<button type="button" class="mp-btn soft" data-local-batch="1">' + icon('spark') + '批量转写</button>' +
      '</div>' +
      (S.locals.length
        ? '<div class="mp-rows">' + rows + '</div>'
        : '<div class="mp-empty">还没有导入本地文件。</div>') +
      '<div class="mp-qnote">' + icon('info') + '<span>本地文件不经过服务器：转写在本机跑，模型在「设置 · 本地模型」里管。</span></div>';
    return shell(body, { header: crumb('本地文件') });
  }

  /* 真机 video 页：本地视频单集（data-open-video → navigate('video')）。
     原型只做壳：16:9 舞台 + 传输 + 字幕/画中画/清晰度芯片，播放键复用 data-play-episode。 */
  function videoScreen() {
    const show = curShow(), ep = curEp();
    const body =
      '<div class="vid-stage">' + art(show, 'vid-art', 40) +
        '<button type="button" class="vid-play" data-mtpc-toggle aria-label="播放/暂停">' + icon('play', 'fill') + '</button>' +
        '<span class="vid-badge">' + icon('play') + '视频单集</span>' +
      '</div>' +
      '<h1 class="vid-title">' + esc(ep.title) + '</h1>' +
      '<div class="mp-epsub">' + esc(show.name) + ' · ' + esc(ep.ago) + ' · ' + mpDur(ep.dur) + '</div>' +
      '<div class="mp-epchips">' +
        '<button type="button" class="mp-chip" data-sheet2="share">' + icon('share') + '分享</button>' +
        '<button type="button" class="mp-chip" data-sheet2="download">' + icon('download') + '下载视频</button>' +
        '<button type="button" class="mp-chip" data-sheet2="reader">' + icon('aa') + '字幕样式</button>' +
      '</div>' +
      '<section class="mp-sec"><div class="mp-head"><h2>字幕</h2><span class="mp-sec-hint">跟视频同步</span></div>' +
        '<div class="mp-tx vid-tx">' + TRANSCRIPT.slice(0, 3).map((l, k) =>
          '<div class="mp-txline" data-li="' + k + '"><div class="mp-txq">' + esc(l.en) + '</div>' +
          '<div class="mp-txzh">' + esc(l.zh) + '</div></div>').join('') + '</div></section>' +
      '<div class="mp-qnote">' + icon('info') + '<span>视频单集与音频共用同一份文字稿；切到后台会自动转成画中画（原型不实现）。</span></div>';
    return shell(body, { tint: show, header: crumb('视频播放') });
  }

  /* 真机 plugin 页：插件自己渲染的页面（renderPluginPage）。原型用「学习卡片」做一张，
     证明入口、面包屑、返回都通；插件代码本身不执行。 */
  function pluginScreen() {
    const cards = [
      { w: 'garble', m: '含糊地（快速）说', src: 'S4E6 · 03:12' },
      { w: 'run lines', m: '对台词', src: 'S4E6 · 05:40' },
      { w: 'callback', m: '回扣梗', src: 'S4E6 · 07:18' },
      { w: 'beat', m: '节拍 / 停顿', src: 'S4E6 · 09:02' },
    ];
    const body =
      '<div class="plug-head"><span class="plug-badge">' + icon('plug') + '内置插件</span>' +
        '<h1 class="plug-title">学习卡片</h1>' +
        '<p class="plug-sub">从这一集里挑出 4 张卡：每张一个表达、一句释义、一个时间点。插件只走宿主 api，拿不到密钥与原始存储。</p></div>' +
      '<div class="plug-cards">' + cards.map((c) =>
        '<div class="plug-card"><div class="plug-w">' + esc(c.w) + '</div>' +
        '<div class="plug-m">' + esc(c.m) + '</div>' +
        '<div class="plug-f"><span class="num">' + esc(c.src) + '</span>' +
        '<button type="button" class="mp-btn soft" data-act="openPlayer">去听</button></div></div>').join('') + '</div>' +
      '<div class="mp-qnote">' + icon('info') + '<span>这是插件页的空壳：真机上由插件清单授权后渲染，原型不加载任何插件脚本。</span></div>';
    return shell(body, { header: crumb('学习卡片') });
  }

  function listeningScreen() {
    return shell('<div class="mp-qnote">' + icon('info') + '<span>收听模式：只留播放键与进度，其余界面收起，适合走路或通勤时听。</span></div>' +
      '<div class="mp-podacts" style="justify-content:center;margin-top:14px">' +
      '<button type="button" class="mp-btn primary" data-route="wall">回到播客</button></div>',
      { header: crumb('收听模式') });
  }

  /* ============================================================
     设置分组：9 行点进去落到各自的分组页（真机 .settings-pane #pane-*）
     ------------------------------------------------------------
     原型只做「入口」：分组页里每一行都能点（开关能拨、行能开下一层浮层），
     但不落真实行为。分组 id 与真机 17-mobile-nav.js 的 SETTINGS_PANE_NAMES 一致。
     ============================================================ */
  const SET_PANES = {
    play: { name: '播放', note: '速度、连播、睡眠定时和跳过片头。播放页底部芯片里也能直接改。', rows: [
      { ic: 'play', name: '播放速度', val: S.rate.toFixed(1) + '×', sheet: 'rate' },
      { ic: 'next', name: '自动连播下一集', tog: 'autonext' },
      { ic: 'headphones', name: '跳过片头', val: '前 15 秒', tog: 'skipintro' },
      { ic: 'queue', name: '无缝接续（跳过片尾）', tog: 'gapless' },
      { ic: 'clock', name: '睡眠定时', val: S.sleep === 'off' ? '关闭' : S.sleep + ' 分钟', sheet: 'sleep' },
      { ic: 'back15', name: '快退 / 快进', val: '15″ / 30″', sheet: 'seek' },
    ] },
    reader: { name: '文字稿与字幕', note: '字号、行距、双语与自动滚动。阅读页右上角的「Aa」是同一组设置的快捷入口。', rows: [
      { ic: 'aa', name: '字号', val: S.rdSize + ' px', sheet: 'reader' },
      { ic: 'book', name: '行距', val: S.rdLead.toFixed(1) + ' 倍', sheet: 'reader' },
      { ic: 'translate', name: '双语并排', val: S.zh === 'off' ? '仅英文' : '英 + 中', tog: 'dualsub' },
      { ic: 'list', name: '跟随播放自动滚动', tog: 'autoscroll' },
      { ic: 'note', name: '长按句子记笔记', val: '开', sheet: 'rdmore' },
    ] },
    theme: { name: '外观', note: '主题、壁纸与强调色。封面染色是这一版的主线：整屏颜色都从当前封面算出来。', rows: [
      { ic: 'theme', name: '主题', val: '封面染色', sheet: 'theme' },
      { ic: 'sun', name: '跟随系统深浅色', val: '开', tog: 'autoscroll' },
      { ic: 'grid', name: '封面墙镜头档位', val: '8 / 6 / 5 / 4 / 3 / 2 栏', sheet: 'wallcols' },
      { ic: 'library', name: '底栏形态', val: S.dock === 'tabs' ? '展开三段' : '悬浮胶囊' },
    ] },
    rss: { name: '订阅与 RSS', note: '订阅管理、OPML 进出与代理。添加订阅的入口在播客库右上角「＋」。', rows: [
      { ic: 'plus', name: '添加 RSS', val: Object.keys(S.subs).length + ' 个订阅', sheet: 'addrss' },
      { ic: 'db', name: '导出 OPML', val: '14 个节目', sheet: 'opml' },
      { ic: 'download', name: '导入 OPML', val: '从文件', sheet: 'opml' },
      { ic: 'link', name: '代理与镜像', val: '直连', sheet: 'proxy' },
    ] },
    study: { name: 'AI 接口', note: '模型接口、密钥与缓存。密钥只显示末四位（本机也一样）。', rows: [
      { ic: 'spark', name: '模型服务', val: '已配置 · …9c41', sheet: 'model' },
      { ic: 'db', name: '本地 ASR 模型', val: 'whisper-turbo', sheet: 'model' },
      { ic: 'note', name: '译文缓存', val: '1.2 GB', sheet: 'cache' },
    ] },
    plugins: { name: '插件', note: '内置插件与第三方插件。插件的能力要经宿主 api 授权，原型不执行插件代码。', rows: [
      { ic: 'plug', name: '文字稿库', val: '内置 · 已启用', sheet: 'plugx' },
      { ic: 'plug', name: '悬浮字幕', val: '内置 · 已启用', sheet: 'plugx' },
      { ic: 'plug', name: '学习卡片', val: '内置 · 已启用', sheet: 'plugx' },
      { ic: 'plus', name: '安装插件', val: '从文件', sheet: 'plugx' },
    ] },
    data: { name: '数据管理', note: '导出、导入、清除本地数据。数据都在本机，不上传。', rows: [
      { ic: 'db', name: '自动备份', val: '每天 · 保留 7 份', tog: 'backup' },
      { ic: 'link', name: '跨设备同步', val: '未配置', tog: 'sync' },
      { ic: 'folder', name: '导出全部数据', val: 'JSON', sheet: 'export' },
      { ic: 'close', name: '清除本地数据', val: '需二次确认', sheet: 'wipe' },
    ] },
    about: { name: '关于', note: '本地优先的播客播放器：数据管线把 14 个节目做成带字幕的增强版 RSS，播放器只读本机数据。', rows: [
      { ic: 'info', name: '版本', val: '1.2.0 (2026-12-06)' },
      { ic: 'spark', name: '开源许可', val: 'MIT', sheet: 'licenses' },
      { ic: 'link', name: '项目主页', val: 'github.com/lzoreal/MyTranscript', sheet: 'linkout' },
    ] },
    /* ---- 真机有、之前漏掉的三组 ---- */
    modules: { name: '模块开关', note: '逐项开关页面与功能。关掉的模块不渲染入口，而不是点了才报错（真机 §18 能力表的做法）。', rows: [
      { ic: 'book', name: '文字稿与字幕', val: '开', tog: 'modsub' },
      { ic: 'note', name: '笔记与书签', val: '开', tog: 'modnote' },
      { ic: 'spark', name: 'AI 学习卡片', val: '开', tog: 'modstudy' },
      { ic: 'radio', name: '悬浮字幕', val: '关', tog: 'modfloat' },
      { ic: 'chart', name: '统计与回顾', val: '开', tog: 'modstats' },
    ] },
    models: { name: '本地模型', note: '本地 ASR / 翻译模型。模型文件只存本机，不联网也能转写。', rows: [
      { ic: 'db', name: '转写模型', val: 'whisper-turbo · 1.5 GB', sheet: 'model' },
      { ic: 'translate', name: '翻译模型', val: 'opus-mt · 78 MB', sheet: 'model' },
      { ic: 'download', name: '下载新模型', val: '3 个可选', sheet: 'model' },
      { ic: 'close', name: '清掉未使用的模型', val: '可回收 412 MB', sheet: 'cache' },
    ] },
    auto: { name: '自动刷新', note: '定时刷新与收件箱。后台只在有网且没在省电时跑。', rows: [
      { ic: 'refresh', name: '定时刷新订阅', val: '每 6 小时', sheet: 'auto' },
      { ic: 'inbox', name: '新单集进收件箱', val: '开', tog: 'autoinbox' },
      { ic: 'share', name: '只推我订阅的节目', val: '开', tog: 'autosubs' },
      { ic: 'download', name: '新单集自动下载', val: '关', tog: 'autodl' },
    ] },
  };

  /* 分组页顶部的水芯片：顺序与真机 SETTINGS_PANE_NAMES 一致（nav / sidebar 是桌面侧栏，手机端不进） */
  const PANE_ORDER = ['play', 'reader', 'theme', 'modules', 'models', 'auto', 'rss', 'study', 'plugins', 'data', 'about'];

  function settingsPaneScreen() {
    const key = S.setPane && SET_PANES[S.setPane] ? S.setPane : 'play';
    const p = SET_PANES[key];
    const anchors = PANE_ORDER.map((k) =>
      '<button type="button" class="mp-chip' + (k === key ? ' on' : '') + '" data-setpane="' + k + '">' + SET_PANES[k].name + '</button>').join('');
    const rows = p.rows.map((r, i) =>
      '<button type="button" class="mp-setrow" data-setrow="' + i + '">' +
        '<span class="mp-icbox">' + icon(r.ic) + '</span>' +
        '<span class="mp-setname">' + esc(r.name) + '</span>' +
        (r.tog
          ? '<span class="sw" data-tog="' + r.tog + '" data-on="' + (S.tog[r.tog] ? '1' : '0') + '" aria-hidden="true"></span>'
          : '<span class="mp-setval">' + esc(r.val || '') + '</span><span class="mp-setchev">' + chev() + '</span>') +
      '</button>').join('');
    const body =
      '<div class="mp-chips mp-setanchors">' + anchors + '</div>' +
      '<div class="mp-setpane-title" id="mtSetPaneTitle">设置 · ' + esc(p.name) + '</div>' +
      '<div class="mp-setlist">' + rows + '</div>' +
      '<div class="mp-setnote">' + esc(p.note) + '</div>';
    return shell(body, { header: crumb(p.name) });
  }

  /* ============================================================
     功能入口浮层（sheet2）：下载 / 分享 / 更多 / 查找 / 阅读设置 / 添加 RSS / 导入
     ------------------------------------------------------------
     每个表都由行数据驱动，行能落三层：run（就地改状态）、sheet（再开一层）、
     route（跳到某个页面）。原型只保证「点得进去、退得回来」。
     ============================================================ */
  const SHEETS = {
    download: () => ({ title: '下载', rows: [
      { ic: 'download', name: '下载这一集', val: mpDur(curEp().dur), run: () => { toast('已加入下载队列'); S.sheet2 = null; S.route = 'downloads'; } },
      { ic: 'book', name: '连文字稿一起存', tog: 'dlsub' },
      { ic: 'download', name: '只在 Wi-Fi 下下载', tog: 'dlwifi' },
      { ic: 'queue', name: '下载队列', val: '3 集 · 剩余 42 MB', route: 'downloads' },
    ] }),
    share: () => ({ title: '分享', rows: [
      { ic: 'link', name: '复制单集链接', run: () => { toast('链接已复制'); } },
      { ic: 'clock', name: '复制当前位置（' + fmt(S.playing.t) + '）', run: () => { toast('已复制带时间戳的链接'); } },
      { ic: 'share', name: '系统分享', run: () => { toast('调起系统分享（原型不实现）'); } },
      { ic: 'grid', name: '生成分享卡', run: () => { toast('分享卡：封面 + 标题 + 时间戳'); } },
    ] }),
    pcmore: () => ({ title: '更多', rows: [
      { ic: 'info', name: '查看节目', route: 'show' },
      { ic: 'star', name: '收藏这一集', run: () => { const k = S.playing.show + ':' + curEp().id; if (S.favEps[k]) delete S.favEps[k]; else S.favEps[k] = true; toast(S.favEps[k] ? '已收藏' : '已取消收藏'); } },
      { ic: 'clock', name: '睡眠定时', val: S.sleep === 'off' ? '关闭' : S.sleep + ' 分钟', run: () => { S.sheet2 = null; S.pcOpen = true; S.pcs = 'sleep'; } },
      { ic: 'play', name: '播放速度', val: S.rate + '×', run: () => { S.sheet2 = null; S.pcOpen = true; S.pcs = 'rate'; } },
      { ic: 'book', name: '打开文字稿', run: () => { S.sheet2 = null; S.rdOpen = true; S.route = 'lyrics'; } },
      { ic: 'share', name: '分享', run: () => { S.sheet2 = 'share'; } },
    ] }),
    rdmore: () => ({ title: '文字稿', rows: [
      { ic: 'aa', name: '阅读设置', run: () => { S.sheet2 = 'reader'; } },
      { ic: 'search', name: '在本集里查找', run: () => { S.sheet2 = 'find'; } },
      { ic: 'note', name: '复制全文', run: () => { toast('已复制 ' + TRANSCRIPT.length + ' 段'); } },
      { ic: 'download', name: '导出文字稿', val: 'SRT / JSON', run: () => { toast('导出格式选择（原型不实现）'); } },
      { ic: 'bookmark', name: '书签列表', route: 'bookmarks' },
    ] }),
    find: () => ({ title: '查找', field: { placeholder: '在这一集里查找', value: '' }, rows: [
      { ic: 'prev', name: '上一处' }, { ic: 'next', name: '下一处' },
    ], hint: '共 12 处匹配 · 当前第 1 处' }),
    reader: () => ({ title: '阅读设置', rows: [
      { ic: 'aa', name: '字号', val: S.rdSize + ' px', run: () => { S.rdSize = S.rdSize >= 21 ? 14 : S.rdSize + 1; } },
      { ic: 'book', name: '行距', val: S.rdLead.toFixed(1) + ' 倍', run: () => { S.rdLead = S.rdLead >= 2.1 ? 1.4 : +(S.rdLead + 0.2).toFixed(1); } },
      { ic: 'translate', name: '双语并排', val: S.zh === 'off' ? '仅英文' : '英 + 中', run: () => { S.zh = S.zh === 'off' ? 'both' : 'off'; toast(S.zh === 'off' ? '仅英文' : '英 + 中'); } },
      { ic: 'list', name: '跟随播放滚动', tog: 'autoscroll' },
      { ic: 'sun', name: '衬线体', val: '开', run: () => { toast('字体：衬线 / 无衬线（原型不实现）'); } },
    ] }),
    rate: () => ({ title: '播放速度', rows: PC_RATES.map((r) => ({ ic: 'play', name: r + '×', on: S.rate === r, run: () => { S.rate = r; S.sheet2 = null; } })) }),
    sleep: () => ({ title: '睡眠定时', rows: SLEEP_OPTS.map(([k, label]) => ({ ic: 'clock', name: label, on: S.sleep === k, run: () => { S.sleep = k; S.sheet2 = null; } })) }),
    seek: () => ({ title: '快退 / 快进', rows: [
      { ic: 'back15', name: '快退 15 秒', val: '默认' }, { ic: 'back15', name: '快退 30 秒' },
      { ic: 'next', name: '快进 30 秒', val: '默认' }, { ic: 'next', name: '快进 45 秒' },
    ] }),
    /* 首页 hero 格的「全部」：旧首页的继续收听列表，点一行从那个位置续播 */
    continue: () => ({ title: '继续收听', rows: continueList().map((c) => ({
      ic: 'play',
      name: c.show.name + ' · ' + c.p.title,
      val: c.left ? '剩 ' + c.left + ' 分钟' : '已听完',
      run: () => {
        const eps = epsOf(c.p.key);
        const i = Math.max(0, eps.findIndex((e) => c.ep && e.id === c.ep.id));
        S.playing = { show: c.p.key, ep: i, t: c.p.t, playing: true };
        S.radio = null; S.sheet2 = null; S.pcOpen = true; S.rdOpen = false; S.route = 'lyrics';
      },
    })), hint: '进度存在本机；点一行从上次停下的位置接着放。' }),
    addrss: () => ({ title: '添加订阅', field: { placeholder: '粘贴 RSS 地址或节目链接', value: '' }, rows: [
      { ic: 'plus', name: '订阅这个地址', run: () => { toast('订阅请求已提交（原型不链接网络）'); S.sheet2 = null; } },
      { ic: 'download', name: '从 OPML 导入' },
      { ic: 'spark', name: '推荐：The Daily', run: () => { S.sheet2 = null; S.route = 'show'; S.arg = 'daily'; } },
      { ic: 'spark', name: '推荐：Hidden Brain', run: () => { S.sheet2 = null; S.route = 'show'; S.arg = 'hidden'; } },
    ], hint: '支持 RSS / Atom / Apple 播客链接；本站内置节目会自动匹配文字稿。' }),
    opml: () => ({ title: 'OPML', rows: [
      { ic: 'folder', name: '选择 .opml 文件', run: () => { toast('文件选择器（原型不实现）'); } },
      { ic: 'download', name: '导出为 OPML', val: Object.keys(S.subs).length + ' 个订阅', run: () => { toast('已导出 subscriptions.opml'); } },
    ] }),
    proxy: () => ({ title: '代理与镜像', rows: [
      { ic: 'link', name: '直连', val: '当前', on: true }, { ic: 'link', name: '走系统代理' }, { ic: 'link', name: '自建镜像' },
    ], hint: '代理只影响抓取 RSS 与封面，文字稿读的是本站镜像。' }),
    model: () => ({ title: '模型服务', rows: [
      { ic: 'spark', name: 'Gemini · …9c41', val: '已配置', on: true },
      { ic: 'spark', name: '本地 ASR · whisper-turbo', val: '已就绪', on: true },
      { ic: 'link', name: '添加新的服务' },
    ], hint: '密钥只写本机，界面永远只显示末四位。' }),
    cache: () => ({ title: '缓存', rows: [
      { ic: 'db', name: '译文缓存', val: '1.2 GB' }, { ic: 'db', name: '封面临时文件', val: '350 KB' },
      { ic: 'close', name: '清空缓存', run: () => { toast('缓存已清空（原型不实现）'); } },
    ] }),
    plugx: () => ({ title: '插件', rows: [
      { ic: 'plug', name: '文字稿库', val: '内置 · 已启用', on: true },
      { ic: 'plug', name: '悬浮字幕', val: '内置 · 已启用', on: true },
      { ic: 'plug', name: '学习卡片', val: '内置 · 已启用', on: true },
      { ic: 'plus', name: '安装插件', run: () => { toast('选择插件清单文件'); } },
    ], hint: '插件只走宿主 api，拿不到原始 localStorage 与密钥。' }),
    export: () => ({ title: '导出数据', rows: [
      { ic: 'folder', name: '全部数据（JSON）', run: () => { toast('导出 mytranscript-backup.json'); } },
      { ic: 'book', name: '收听记录（CSV）' }, { ic: 'note', name: '笔记与书签（Markdown）' },
    ] }),
    wipe: () => ({ title: '清除本地数据', rows: [
      { ic: 'close', name: '清除收听记录', run: () => { toast('需要二次确认（原型不实现）'); } },
      { ic: 'close', name: '清除全部数据', run: () => { toast('需要二次确认（原型不实现）'); } },
    ], hint: '损坏的数据会挪到 myt-broken: 保留证据，不会静默清空。' }),
    licenses: () => ({ title: '开源许可', rows: [{ ic: 'info', name: 'MIT License', val: '2026' }, { ic: 'info', name: '第三方依赖', val: '37 个' }] }),
    linkout: () => ({ title: '项目主页', rows: [{ ic: 'link', name: 'github.com/lzoreal/MyTranscript', run: () => { toast('在浏览器打开（原型不实现）'); } }] }),
    theme: () => ({ title: '主题', rows: [
      { ic: 'theme', name: '封面染色', val: '当前', on: true }, { ic: 'grid', name: '海报墙' }, { ic: 'grid', name: '报纸头版' }, { ic: 'grid', name: '播控台' },
    ], hint: '主题卡只覆盖 CSS 变量；封面染色由当前封面的主色算出 --ct-tint / --ct-deep。' }),
    wallcols: () => ({ title: '封面墙镜头', rows: WALL_COLS.map((c) => ({ ic: 'grid', name: c + ' 栏', val: Math.round(390 / c) + 'pt / 格', on: Math.round(4 / (S.wall.z || 1)) === c, run: () => { S.wall.z = zoomOfCols(c); S.sheet2 = null; } })) }),
    import: () => ({ title: '导入音频', rows: [
      { ic: 'folder', name: '从文件选择', val: 'mp3 / m4a / wav', run: () => { toast('文件选择器（原型不实现）'); } },
      { ic: 'link', name: '从链接导入', val: '直链或分享链接' }, { ic: 'radio', name: '录一段', val: '边录边转写' },
    ], hint: '导入的文件只存在本机，文字稿可以在本机用 whisper 转。' }),
    onboard: () => ({ title: '开始使用', rows: [
      { ic: 'library', name: '先逛封面墙', run: () => { S.sheet2 = null; S.route = 'wall'; } },
      { ic: 'plus', name: '添加订阅', run: () => { S.sheet2 = 'addrss'; } },
      { ic: 'folder', name: '导入本地音频', run: () => { S.sheet2 = 'import'; } },
    ], hint: '本地优先：不登录也能用，数据都在本机。' }),
  };

  function sheet2HTML() {
    if (!S.sheet2 || !SHEETS[S.sheet2]) return '';
    const d = SHEETS[S.sheet2]();
    const rows = d.rows.map((r, i) =>
      '<button type="button" class="msheet-act' + (r.on ? ' on' : '') + '"' + (r.tog ? ' data-tog="' + r.tog + '"' : '') + ' data-sheet-act="' + i + '">' +
        '<span class="mp-icbox">' + icon(r.ic || 'info') + '</span>' +
        '<span class="msheet-act-name">' + esc(r.name) + '</span>' +
        (r.tog ? '<span class="sw" data-tog="' + r.tog + '" data-on="' + (S.tog[r.tog] ? '1' : '0') + '" aria-hidden="true"></span>'
          : (r.val ? '<span class="msheet-act-val">' + esc(r.val) + '</span>' : '') + '<span class="mp-setchev">' + chev() + '</span>') +
      '</button>').join('');
    const field = d.field
      ? '<div class="mp-field msheet-field">' + searchIco() + '<input id="msheetQ" placeholder="' + esc(d.field.placeholder) + '" value="' + esc(d.field.value || '') + '" autocomplete="off"></div>'
      : '';
    return '<div class="msheet msheet-acts" id="msheet2" data-state="open">' +
      '<div class="msheet-scrim" data-sheet2-close></div>' +
      '<div class="msheet-panel" role="dialog" aria-modal="true" aria-labelledby="msheet2Title">' +
        '<div class="msheet-handle" aria-hidden="true"></div>' +
        '<div class="msheet-head"><h2 id="msheet2Title">' + esc(d.title) + '</h2>' +
          '<button type="button" class="msheet-close" data-sheet2-close aria-label="关闭">✕</button></div>' +
        '<div class="msheet-body">' + field + '<div class="msheet-actlist">' + rows + '</div>' +
          (d.hint ? '<div class="msheet-hint">' + esc(d.hint) + '</div>' : '') + '</div>' +
      '</div></div>';
  }

  /* ============================================================
     榜单浮层（真机 #mtChartSheet）
     ------------------------------------------------------------
     22 地区 × 总榜 / 10 分类 × 前 50，行内可订阅。真机数据走 06 层
     app.chart（Apple 榜单），原型用 14 个节目循环排榜，保证「点谁都能开」。
     ============================================================ */
  const CHART_REGIONS = ['美国', '中国', '英国', '日本', '德国', '法国', '加拿大', '澳大利亚', '印度', '巴西', '墨西哥',
    '西班牙', '意大利', '荷兰', '韩国', '新加坡', '中国台湾', '中国香港', '瑞典', '挪威', '丹麦', '芬兰'];
  const CHART_TABS = ['总榜', '科技', '设计', '心理', '历史', '犯罪', '商业', '科学', '音乐', '社会', '喜剧'];

  function chartRows() {
    const n = S.chartTab === '总榜' ? 50 : 25;
    const out = [];
    for (let i = 0; i < n; i++) out.push({ rank: i + 1, show: SHOWS[i % SHOWS.length] });
    return out;
  }

  function chartSheetHTML() {
    if (!S.chart) return '';
    const rows = chartRows();
    return '<div class="msheet msheet-chart" id="mtChartSheet" data-state="open">' +
      '<div class="msheet-scrim" data-chart-close></div>' +
      '<div class="msheet-panel" role="dialog" aria-modal="true" aria-labelledby="mtChartTitle">' +
        '<div class="msheet-handle" aria-hidden="true"></div>' +
        '<div class="msheet-head"><h2 id="mtChartTitle">排行榜</h2>' +
          '<button type="button" class="msheet-close" data-chart-close aria-label="关闭">✕</button></div>' +
        '<div class="msheet-body">' +
          '<div class="mp-chips chart-anchors">' + CHART_REGIONS.map((r) =>
            '<button type="button" class="mp-chip' + (r === S.chartRegion ? ' on' : '') + '" data-chart-region="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' +
          '<div class="mp-chips chart-cats">' + CHART_TABS.map((t) =>
            '<button type="button" class="mp-chip' + (t === S.chartTab ? ' on' : '') + '" data-chart-tab="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div>' +
          '<div class="chart-list" id="mtChartList">' + rows.map((x) =>
            '<div class="mp-crow">' +
              '<span class="mp-crank num">' + x.rank + '</span>' +
              '<button type="button" class="mp-cmain" data-chart-open="' + x.show.id + '">' + art(x.show, 'mp-cart', 15) +
                '<span class="mp-ctext"><span class="mp-cname">' + esc(x.show.name) + '</span>' +
                '<span class="mp-chost">' + esc(x.show.host) + ' · ' + esc(x.show.cat) + '</span></span></button>' +
              '<button type="button" class="mp-btn soft chart-sub' + (S.subs[x.show.id] ? ' on' : '') + '" data-chart-sub="' + x.show.id + '">' +
                (S.subs[x.show.id] ? '已订阅' : '订阅') + '</button>' +
            '</div>').join('') + '</div>' +
        '</div>' +
      '</div></div>';
  }

  /* ---------- 句子长按卡（真机：长按一句弹 mt-sht，复制 / 记笔记 / 书签 / 朗读） ---------- */
  function lineMenuHTML() {
    if (!S.lineMenu) return '';
    const L = S.lineMenu;
    const acts = [
      ['copy', 'book', '复制这一句'], ['note', 'note', '记一条笔记'], ['mark', 'bookmark', '加为书签'],
      ['speak', 'play', '从这一句朗读'], ['seek', 'clock', '跳到这一句'],
    ];
    return '<div class="msheet msheet-line" id="mtLineSheet" data-state="open">' +
      '<div class="msheet-scrim" data-line-close></div>' +
      '<div class="msheet-panel" role="dialog" aria-modal="true" aria-labelledby="mtLineTitle">' +
        '<div class="msheet-handle" aria-hidden="true"></div>' +
        '<div class="msheet-head"><h2 id="mtLineTitle">第 ' + fmt(L.t) + ' 这句</h2>' +
          '<button type="button" class="msheet-close" data-line-close aria-label="关闭">✕</button></div>' +
        '<div class="msheet-body">' +
          '<div class="line-quote"><div class="lq-en">' + esc(L.en) + '</div><div class="lq-zh">' + esc(L.zh) + '</div></div>' +
          '<div class="msheet-actlist">' + acts.map(([k, ic, label]) =>
            '<button type="button" class="msheet-act" data-line-act="' + k + '"><span class="mp-icbox">' + icon(ic) + '</span>' +
            '<span class="msheet-act-name">' + label + '</span><span class="mp-setchev">' + chev() + '</span></button>').join('') +
          '</div>' +
          '<div class="msheet-hint">长按句子即可再打开这张卡；点一下句子仍然是从这里播放。</div>' +
        '</div>' +
      '</div></div>';
  }

  /* ---------- 全部功能面板（真机 sheetHTML） ---------- */
  function sheetHTML() {
    const dest = (id, label, ic) => '<button type="button" data-route="' + id + '">' +
      '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + ic + '"/></svg>' + label + '</button>';
    return '<div class="msheet-quick">' +
        '<button type="button" data-quick="speed">播放速度</button>' +
        '<button type="button" data-quick="theme">主题</button>' +
        '<button type="button" data-quick="downloads">下载</button>' +
      '</div>' +
      '<div class="msheet-group"><div class="msheet-gtitle">浏览</div><nav class="nav">' +
        '<button type="button" data-wall-home><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-home"/></svg>首页</button>' +
        dest('library', '播客库', 'library') +
        dest('discover', '发现', 'chart') + dest('radio', '电台', 'radio') + '</nav></div>' +
      '<div class="msheet-group"><div class="msheet-gtitle">收听</div><nav class="nav">' +
        dest('inbox', '收件箱', 'inbox') + dest('queue', '播放队列', 'queue') + dest('history', '收听历史', 'history') +
        dest('favorites', '收藏', 'star') + dest('bookmarks', '书签', 'bookmark') + dest('notes', '笔记', 'note') +
        dest('stats', '统计与回顾', 'chart') + '</nav></div>' +
      '<div class="msheet-group"><div class="msheet-gtitle">资料与工具</div><nav class="nav">' +
        dest('local', '本地文件', 'folder') + dest('downloads', '下载管理', 'download') +
        dest('listening', '收听模式', 'headphones') + dest('settings', '设置', 'settings') + '</nav></div>' +
      '<div class="msheet-group"><div class="msheet-gtitle">正在播放</div><nav class="nav">' +
        '<button type="button" data-quick="player"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-play"/></svg>播放页</button>' +
        '<button type="button" data-quick="reader"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-book"/></svg>阅读页</button>' +
        '<button type="button" data-quick="notes"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-note"/></svg>笔记</button>' +
        '<button type="button" data-quick="share"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-share"/></svg>分享当前单集</button>' +
        '<button type="button" data-route="video"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-play"/></svg>视频播放</button></nav></div>' +
      '<div class="msheet-group"><div class="msheet-gtitle">设置</div><nav class="nav">' +
        PANE_ORDER.map((k) =>
          '<button type="button" data-route="settings" data-setpane="' + k + '"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' +
          ({ play: 'play', reader: 'book', theme: 'theme', modules: 'grid', models: 'db', auto: 'refresh', rss: 'link', study: 'spark', plugins: 'plug', data: 'db', about: 'info' }[k] || 'settings') + '"/></svg>' + SET_PANES[k].name + '</button>').join('') + '</nav></div>' +
      '<div class="msheet-group"><div class="msheet-gtitle">插件</div><nav class="nav">' +
        '<button type="button" data-route="settings" data-setpane="plugins"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-plugin"/></svg>内置插件</button>' +
        '<button type="button" data-route="plugin"><svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-note"/></svg>学习卡片页</button></nav></div>' +
      '<div class="msheet-group"><button type="button" class="msheet-add" data-action="add-feed" data-sheet2="addrss">＋ 添加 RSS</button></div>';
  }
  const sheetHTMLWrap = () => '<div class="msheet" id="msheet" data-state="' + (S.sheet ? 'open' : 'closed') + '"' + (S.sheet ? '' : ' hidden') + '>' +
    '<div class="msheet-scrim" data-msheet-close></div>' +
    '<div class="msheet-panel" role="dialog" aria-modal="true" aria-labelledby="msheetTitle">' +
      '<div class="msheet-handle" aria-hidden="true"></div>' +
      '<div class="msheet-head"><h2 id="msheetTitle">全部功能</h2>' +
        '<button type="button" class="msheet-close" data-msheet-close aria-label="关闭">✕</button></div>' +
      '<div class="msheet-body" id="msheetBody">' + sheetHTML() + '</div>' +
    '</div></div>';

  /* ---------- 路由表 ---------- */
  const ROUTES = {
    wall: wallScreen, library: libraryScreen, radio: radioScreen,
    discover: discoverScreen, me: meScreen,
    settings: () => (S.setPane ? settingsPaneScreen() : settingsScreen()),
    show: showScreen, episode: episodeScreen, station: stationScreen,
    video: videoScreen, plugin: pluginScreen,
    lyrics: lyricsScreen, live: liveScreen, search: searchScreen,
    queue: queueScreen, inbox: inboxScreen, history: historyScreen, favorites: favoritesScreen,
    bookmarks: bookmarksScreen, notes: notesScreen,
    stats: statsScreen, downloads: downloadsScreen, local: localScreen, listening: listeningScreen,
  };

  function render() {
    const fn = ROUTES[S.route] || wallScreen;
    const html = fn();
    /* sheet 挂在屏幕最外层，盖住一切；功能浮层（sheet2）再盖在「全部功能」上面 */
    const i = html.lastIndexOf('</div>');
    return html.slice(0, i) + sheetHTMLWrap() + sheet2HTML() + chartSheetHTML() + lineMenuHTML() + html.slice(i);
  }

  /* ============================================================
     状态变更（每个 case 对应 CONTRACT.md 的一行）
     ============================================================ */
  const BACK_OF = {
    lyrics: () => { S.route = 'show'; S.arg = S.playing.show; S.rdOpen = false; S.pcOpen = false; },
    live: () => { S.route = 'station'; S.arg = S.radio; },
    show: () => { S.route = 'wall'; S.arg = null; },
    station: () => { S.route = 'radio'; S.arg = null; },
    library: () => { S.route = 'wall'; S.arg = null; },
    episode: () => { S.route = 'show'; },
    video: () => { S.route = 'episode'; },
    plugin: () => { S.route = 'settings'; S.setPane = 'plugins'; },
    /* 设置分组页退回分组列表，再退一步回**来的地方**（不是一律回「我的」）——
       从封面墙、节目页、搜索页点齿轮进来的，退回原处；没记到来源才落「我的」。 */
    settings: () => {
      if (S.setPane) { S.setPane = null; return; }
      const f = S.settingsFrom;
      S.route = f && f.route && f.route !== 'settings' ? f.route : 'me';
      S.arg = f ? f.arg : null;
      S.setPane = null;
    },
  };

  function act(name, arg, el) {
    switch (name) {
      case 'openShow': S.route = 'show'; S.arg = arg; break;
      case 'openStation': S.route = 'station'; S.arg = arg; break;
      case 'openEp': S.route = 'episode'; S.arg = arg.split(':')[0]; S.epArg = arg.split(':')[1]; break;
      case 'openPlayer': S.route = isLive() ? 'live' : 'lyrics'; S.arg = isLive() ? S.radio : null; S.pcOpen = true; break;
      case 'openReader': S.rdOpen = true; S.route = 'lyrics'; break;
      case 'back':
        /* 网格/列表是 tab 根、顶栏不再有 ‹；这里只服务二级页的 crumb 返回。
           route='library' 是老链接，一并折回封面墙。 */
        if (S.route === 'library') { S.route = 'wall'; S.libView = 'wall'; S.arg = null; break; }
        (BACK_OF[S.route] || (() => { S.route = 'wall'; S.arg = null; }))(); break;
      case 'tab':
        /* 只在「已经停在这个路由」时收起；不动 libView（形态是固定的） */
        if (S.dock === 'tabs' && S.route === arg) { S.dock = 'compact'; break; }
        S.route = arg === 'wall' ? 'wall' : arg; S.arg = null; break;
      case 'seg': S.wseg = arg === 'new' ? 'new' : 'all'; S.seg = arg === 'new' ? 'shows' : arg; break;
      case 'rseg': S.rseg = arg; break;
      case 'scope': S.scope = arg; break;
      case 'dock': S.dock = S.dock === 'tabs' ? 'compact' : 'tabs'; break;
      case 'libview': S.libView = S.libView === 'grid' ? 'list' : 'grid'; break;
      case 'stday': S.stDay = S.stDay === arg ? null : (arg === '' ? null : Number(arg)); break;
      case 'seek': S.playing.t = Number(arg) || 0; break;
      case 'back15': S.playing.t = Math.max(0, (S.playing.t || 0) - 15); break;
      case 'fwd30': S.playing.t = Math.min(curEp().dur || 1, (S.playing.t || 0) + 30); break;
      case 'toggle':
        if (isLive()) S.livePlaying = !S.livePlaying; else S.playing.playing = !S.playing.playing;
        break;
      case 'next': case 'prev': {
        const list = epsOf(S.playing.show);
        S.playing.ep = mod(S.playing.ep + (name === 'next' ? 1 : -1), list.length);
        S.playing.t = 0;
        break;
      }
      case 'nextStation': case 'prevStation': {
        const i = STATIONS.findIndex((s) => s.id === S.radio);
        S.radio = STATIONS[mod(i + (name === 'nextStation' ? 1 : -1), STATIONS.length)].id;
        S.liveSec = 0;
        break;
      }
      case 'star': S.star = !S.star; break;
      case 'toast': toast(arg || '演示占位'); return;
      default: return;
    }
    paint();
  }

  /* 挂点委派：优先真实 data-*，其次原型的 data-act */
  function delegate(el) {
    const d = el.dataset;
    /* 开关本身单独挂 data-tog：点在滑块上时 closest 命中的是它，不是外面那行 */
    if (d.tog) { S.tog[d.tog] = !S.tog[d.tog]; paint(); return true; }
    /* ---- 封面墙（首页）两个专用入口 ---- */
    /* 「首页」入口：不管当前停在网格/列表，都回到墙本身并把 hero 格放回首屏 */
    if (d.wallHome !== undefined) {
      S.libView = 'wall'; S.route = 'wall'; S.arg = null;
      S.sheet = false; S.sheet2 = null;
      const p = wallPark(); S.wall.x = p.x; S.wall.y = p.y;
      paint(); return true;
    }
    /* 「↩ 继续收听」：把墙移回 hero 格（拖动/缩放之后） */
    if (d.wallRecenter !== undefined) { panWallHome(); return true; }
    /* ---- 底栏长按二级菜单 ---- */
    if (d.dockmenuClose != null) { S.dockMenu = null; paint(); return true; }
    if (d.dockmenuAct) { dockMenuAct(d.dockmenuAct); paint(); return true; }
    /* 分组优先于路由：同一个按钮常常是「进设置 + 落在某一组」（data-route="settings" data-setpane="theme"） */
    if (d.setpane) { S.setPane = d.setpane; S.route = 'settings'; S.arg = null; S.sheet = false; S.sheet2 = null; paint(); return true; }
    if (d.route) {
      /* 展开态再点一次**当前这个路由**的标签 = 收起（规格 §1.1）。
         判定用 S.route === d.route，不用 tabOf()：tabOf() 会把首页/节目页也算成「播客」，
         于是从首页点「播客」会被当成再点当前标签而收起，切页反倒不生效。
         也**不再**在这里动 libView——网格/列表是固定形态，点底栏不该把用户弹回封面墙。 */
      if (S.dock === 'tabs' && ['wall', 'radio', 'search'].includes(d.route) && S.route === d.route) {
        S.dock = 'compact';
      } else {
        S.route = d.route; S.arg = null; S.sheet = false; S.sheet2 = null;
        if (d.route !== 'settings') S.setPane = null;
      }
      paint(); return true;
    }
    /* ---- 榜单浮层（真机 #mtChartSheet） ---- */
    if (d.chartSub) { S.subs[d.chartSub] = !S.subs[d.chartSub]; paint(); return true; }
    if (d.chartOpen != null) {
      if (d.chartOpen) { S.chart = false; S.route = 'show'; S.arg = d.chartOpen; S.setPane = null; }
      else { S.chart = true; S.sheet = false; S.sheet2 = null; }
      paint(); return true;
    }
    if (d.chartClose != null) { S.chart = false; paint(); return true; }
    if (d.chartRegion) { S.chartRegion = d.chartRegion; paint(); return true; }
    if (d.chartTab) { S.chartTab = d.chartTab; paint(); return true; }
    /* ---- 句子长按卡 ---- */
    if (d.lineClose != null) { S.lineMenu = null; paint(); return true; }
    if (d.lineAct) {
      const L = S.lineMenu;
      if (L) {
        if (d.lineAct === 'copy') toast('已复制这一句');
        else if (d.lineAct === 'note') { S.notes.unshift({ title: L.en.slice(0, 34), body: L.zh, show: curShow().name, at: '刚刚' }); toast('已记一条笔记'); }
        else if (d.lineAct === 'mark') { S.bookmarks.unshift({ t: L.t, text: L.en.slice(0, 40), show: curShow().name }); toast('已加为书签'); }
        else if (d.lineAct === 'speak') { S.playing.t = L.t; S.playing.playing = true; toast('从这一句开始朗读'); }
        else if (d.lineAct === 'seek') { S.playing.t = L.t; }
      }
      S.lineMenu = null; paint(); return true;
    }
    /* ---- 下载管理 / 本地文件 ---- */
    if (d.dlRemove != null) { S.dl.splice(Number(d.dlRemove), 1); paint(); return true; }
    if (d.dlClear != null) { S.dl = []; paint(); return true; }
    if (d.dlAdd != null) {
      const ep = curEp();
      if (!S.dl.some((x) => x.ep === ep.id)) S.dl.unshift({ key: S.playing.show, ep: ep.id, state: 'down', pct: 12, size: 42 });
      toast('已加入下载队列'); paint(); return true;
    }
    if (d.localBatch != null) {
      S.locals = S.locals.map((f) => ({ ...f, state: 'done' }));
      toast('已开始批量转写 ' + S.locals.length + ' 个文件'); paint(); return true;
    }
    if (d.localDel != null) { S.locals.splice(Number(d.localDel), 1); paint(); return true; }
    /* ---- 功能入口浮层（sheet2） ---- */
    if (d.sheet2 != null) { S.sheet2 = d.sheet2 || null; paint(); return true; }
    if (d.sheet2Close != null) { S.sheet2 = null; paint(); return true; }
    if (d.sheetAct != null) {
      const sheet = SHEETS[S.sheet2];
      const row = sheet && sheet().rows[Number(d.sheetAct)];
      if (row) {
        if (row.tog) { S.tog[row.tog] = !S.tog[row.tog]; paint(); return true; }
        if (row.run) { row.run(); paint(); return true; }
        if (row.route) { S.sheet2 = null; S.route = row.route; S.arg = null; paint(); return true; }
      }
      return true;
    }
    if (d.setrow != null) {
      const key = S.setPane && SET_PANES[S.setPane] ? S.setPane : 'play';
      const row = SET_PANES[key].rows[Number(d.setrow)];
      if (row) {
        if (row.tog) { S.tog[row.tog] = !S.tog[row.tog]; paint(); return true; }
        if (row.sheet) { S.sheet2 = row.sheet; paint(); return true; }
        if (row.route) { S.route = row.route; S.arg = null; S.setPane = null; paint(); return true; }
      }
      paint(); return true;
    }
    if (d.openPodcast) { S.route = 'show'; S.arg = d.openPodcast; paint(); return true; }
    if (d.openEpisode !== undefined) { S.route = 'episode'; S.arg = d.key; S.epArg = d.ep; paint(); return true; }
    if (d.playEpisode !== undefined) {
      const list = epsOf(d.key);
      const i = Math.max(0, list.findIndex((e) => e.id === d.ep));
      /* 续播入口（首页 hero 格）带 data-t：从上次停下的位置接着放 */
      S.playing = { show: d.key, ep: i, t: Number(d.t) || 0, playing: true };
      S.radio = null; S.pcOpen = true;
      /* 播放器是覆盖层，原型画在文字稿屏里；视频屏的播放键不跳走 */
      if (S.route !== 'video') { S.route = 'lyrics'; S.rdOpen = false; }
      paint(); return true;
    }
    if (d.podPlay) {
      const list = epsOf(d.podPlay);
      S.playing = { show: d.podPlay, ep: 0, t: 0, playing: true };
      S.radio = null; S.pcOpen = true; S.route = 'lyrics';
      paint(); return true;
    }
    if (d.readEpisode) { S.rdOpen = true; S.route = 'lyrics'; S.rdTab = 'text'; if (d.key) S.playing.show = d.key; paint(); return true; }
    if (d.queueEpisode !== undefined) {
      const ep = EPISODES.find((e) => e.id === d.ep);
      if (ep && !S.queue.some((q) => q.ep === d.ep)) {
        S.queue.push({ key: d.key, ep: d.ep, title: ep.title, show: showById(d.key).name, duration: ep.dur });
        toast('已加入队列');
      }
      paint(); return true;
    }
    if (d.removeQueue != null) { S.queue.splice(Number(d.removeQueue), 1); paint(); return true; }
    if (d.favEpisode !== undefined) {
      const k = d.key + ':' + d.ep;
      if (S.favEps[k]) delete S.favEps[k]; else S.favEps[k] = true;
      paint(); return true;
    }
    if (d.subToggle) { S.subs[d.subToggle] = !S.subs[d.subToggle]; paint(); return true; }
    if (d.podFilter) { S.epFilter = d.podFilter; paint(); return true; }
    if (d.libchip) { S.libChip = d.libchip; paint(); return true; }
    if (d.libview) { S.libView = S.libView === 'grid' ? 'list' : 'grid'; paint(); return true; }
    if (d.discchip) { S.discChip = d.discchip; paint(); return true; }
    if (d.radioRow) { S.route = 'station'; S.arg = d.radioRow; paint(); return true; }
    if (d.radioHero || d.radioPlay) {
      S.radio = d.radioHero || d.radioPlay;
      S.livePlaying = true; S.playing.playing = false;
      S.route = 'live';
      paint(); return true;
    }
    if (d.radioFav) { S.fav[d.radioFav] = !S.fav[d.radioFav]; paint(); return true; }
    if (d.mtchap) { S.playing.t = Number(d.mtchapStart) || 0; S.pcs = null; S.pcOpen = true; S.route = 'lyrics'; paint(); return true; }
    if (d.mtpcClose !== undefined) { S.pcOpen = false; if (S.route === 'lyrics') { S.route = 'show'; S.arg = S.playing.show; } paint(); return true; }
    if (d.mtpcToggle !== undefined) { S.playing.playing = !S.playing.playing; paint(); return true; }
    if (d.mtpcPrev !== undefined || d.mtpcNext !== undefined) { act(d.mtpcNext !== undefined ? 'next' : 'prev'); return true; }
    if (d.mtpcBack !== undefined) { S.playing.t = Math.max(0, S.playing.t - 15); paint(); return true; }
    if (d.mtpcForward !== undefined) { S.playing.t = Math.min(curEp().dur, S.playing.t + 30); paint(); return true; }
    if (d.mtpcAction) {
      const a = d.mtpcAction;
      if (a === 'rate' || a === 'sleep' || a === 'chapter') S.pcs = S.pcs === a ? null : a;
      else if (a === 'queue') { S.route = 'queue'; S.pcOpen = false; }
      else if (a === 'translate') S.zh = S.zh === 'off' ? 'both' : 'off';
      else if (a === 'star') S.star = !S.star;
      else if (a === 'download' || a === 'share') S.sheet2 = a;
      paint(); return true;
    }
    if (d.pcsClose !== undefined) { S.pcs = null; paint(); return true; }
    if (d.pcs !== undefined) {
      const row = PCS_ROWS[Number(d.pcs)];
      if (row && row.run) row.run();
      S.pcs = null; paint(); return true;
    }
    if (d.rdCollapse !== undefined) { S.rdOpen = false; S.pcOpen = true; paint(); return true; }
    if (d.rdTab) { S.rdTab = d.rdTab; S.rdOpen = true; paint(); return true; }
    if (d.rdSeek != null) { S.playing.t = Number(d.rdSeek) || 0; paint(); return true; }
    /* 书签 / 笔记引用卡：data-resume（真机 07 的跳回原文），key/ep 定位到那一集 */
    if (d.resume !== undefined) {
      const key = d.key || S.playing.show;
      const list = epsOf(key);
      const idx = d.ep ? list.findIndex((e) => e.id === d.ep) : -1;
      S.playing.show = key;
      if (idx >= 0) S.playing.ep = idx;
      S.playing.t = Number(d.t) || 0;
      S.rdOpen = true; S.pcOpen = false; S.route = 'lyrics';
      paint(); return true;
    }
    if (d.settingsAnchor) { S.setPane = d.settingsAnchor; paint(); return true; }
    if (d.stday != null) { S.stDay = S.stDay === Number(d.stday) ? null : Number(d.stday); paint(); return true; }
    if (d.msTab) { S.scope = d.msTab; paint(); return true; }
    if (d.msRun) { S.q = d.msRun; if (!S.recent.includes(d.msRun)) S.recent.unshift(d.msRun); paint(); return true; }
    if (d.msDel) { S.recent = S.recent.filter((t) => t !== d.msDel); paint(); return true; }
    if (d.msBack !== undefined || d.msCancel !== undefined) { S.route = 'wall'; S.q = ''; paint(); return true; }
    if (d.inboxPlayed != null) { S.inbox[Number(d.inboxPlayed)].unread = false; paint(); return true; }
    if (d.inboxRemove != null) { S.inbox.splice(Number(d.inboxRemove), 1); paint(); return true; }
    if (d.mobileMore != null) { S.sheet = true; paint(); return true; }
    if (d.msheetClose != null) { S.sheet = false; paint(); return true; }
    if (d.quick) {
      S.sheet = false;
      if (d.quick === 'speed') { S.route = 'lyrics'; S.pcOpen = true; S.pcs = 'rate'; }
      else if (d.quick === 'theme') { S.route = 'settings'; S.setPane = 'theme'; }
      else if (d.quick === 'player') { S.route = 'lyrics'; S.pcOpen = true; }
      else if (d.quick === 'reader') { S.route = 'lyrics'; S.rdOpen = true; S.pcOpen = false; }
      else if (d.quick === 'notes') { S.route = 'notes'; }
      else if (d.quick === 'share') { S.sheet2 = 'share'; S.sheet = false; }
      else S.route = 'downloads';
      paint(); return true;
    }
    if (d.mtOnboard) { S.sheet2 = 'onboard'; paint(); return true; }
    if (d.act) { act(d.act, d.arg, el); return true; }
    return false;
  }

  /* ---------- 演示板装配 ---------- */
  const FRAMES = [
    { id: 'wall', cap: '播客 · 封面墙（首页）', sub: '二维无限（原型决策）：2 栏 hero 格＝继续收听，点格子进详情', st: { route: 'wall', seg: 'shows', dock: 'compact' } },
    { id: 'wall-far', cap: '播客 · 拖到远处', sub: '偏移 (−2400, −3100)：hero 不在屏上，底部浮出「↩ 继续收听」', st: { route: 'wall', seg: 'shows', wall: { x: -2400, y: -3100, z: 1 } } },
    { id: 'wall-zoom-in', cap: '播客 · 镜头 2 栏', sub: '固定档位：捏合松手吸附，锚点下还是同一张封面', st: { route: 'wall', seg: 'shows', wall: { x: 0, y: -52, z: 2 } } },
    { id: 'wall-zoom-out', cap: '播客 · 镜头 6 栏', sub: '同一套 4 栏拼贴，镜头只改格子边长', st: { route: 'wall', seg: 'shows', wall: { x: 0, y: -52, z: 4 / 6 } } },
    { id: 'radio-zoom-in', cap: '电台 · 镜头 3 栏', sub: '电台墙同一套镜头档位', st: { route: 'radio', rseg: 'all', wall: { x: 0, y: -52, z: 4 / 3 } } },
    { id: 'library', cap: '播客库 · 真机版式', sub: '搜索框 + 4 chip + 网格/列表（data-libchip / data-libview）', st: { route: 'library' } },
    { id: 'library-list', cap: '播客库 · 列表视图', sub: 'data-libview 切过去', st: { route: 'library', libView: 'list' } },
    { id: 'radio', cap: '电台 · 封面墙', sub: '与播客同一面墙：满铺台标封面 + 1/2 格拼贴 + 顶栏分类 chip', st: { route: 'radio', rseg: 'all' } },
    { id: 'radio-live', cap: '电台 · 正在直播', sub: '在听的那格：徽标薄荷环 + 台名后红点 + 右下音柱（data-radio-row）', st: { route: 'radio', radio: 'bbc' } },
    { id: 'wall-new', cap: '播客 · 今日新单集', sub: '顶栏「新 N」＝只看有更新的节目，进来是未读单集清单', st: { route: 'wall', seg: 'shows', wseg: 'new' } },
    { id: 'discover', cap: '发现', sub: '8 分类 chip + 排行榜横滑 + 精选合集 + 本站目录', st: { route: 'discover' } },
    { id: 'me', cap: '我的', sub: '本月卡 + 4 瓦片 + 4 组行 + 全部功能', st: { route: 'me' } },
    { id: 'sheet', cap: '全部功能面板', sub: '3 快捷 + 3 组 16 项 + 插件 + 添加 RSS', st: { route: 'me', sheet: true } },
    { id: 'settings', cap: '设置 · 9 行', sub: 'data-setpane / data-route', st: { route: 'settings' } },
    { id: 'show', cap: '节目页', sub: '封面原图铺顶再化进主色 + data-pod-filter', st: { route: 'show', arg: 'hwmym' } },
    { id: 'episode', cap: '单集页', sub: '章节是 <button data-mtchap>，可点', st: { route: 'episode', arg: 'hwmym' } },
    { id: 'station', cap: '电台详情', sub: '圆形台标 + 今天节目单', st: { route: 'station', arg: 'kexp' } },
    { id: 'lyrics', cap: '阅读页 · 文字稿标签', sub: '当前句逐词点亮（.tl-line.tl-cur + .tl-word）+ #miniPlayer', st: { route: 'lyrics', rdOpen: true } },
    { id: 'lyrics-rate', cap: '播放封面页 · 速度面板', sub: 'data-mtpc-action="rate" → mt-pcs-panel', st: { route: 'lyrics', pcs: 'rate' } },
    { id: 'reader-notes', cap: '阅读页 · 笔记标签', sub: 'data-rd-tab 五选一', st: { route: 'lyrics', rdTab: 'notes', rdOpen: true } },
    { id: 'live', cap: '直播播放页', sub: '没有可拖进度条，只有当前节目进度', st: { route: 'live', radio: 'bbc' } },
    { id: 'search', cap: '搜索 · 初始态', sub: '最近搜索 + 试试搜索（data-ms-run / data-ms-del）', st: { route: 'search', q: '' } },
    { id: 'search-q', cap: '搜索 · 有结果', sub: '节目 / 电台 / 单集同一层', st: { route: 'search', q: '剧本' } },
    { id: 'queue', cap: '队列', sub: '拖动把手 mp-qdrag + data-remove-queue', st: { route: 'queue' } },
    { id: 'inbox', cap: '收件箱', sub: 'data-inbox-played / data-inbox-remove', st: { route: 'inbox' } },
    { id: 'stats', cap: '统计与回顾', sub: '柱子是 <button class="st-day">，点开当天明细', st: { route: 'stats' } },
    { id: 'stats-day', cap: '统计 · 点开一天', sub: 'data-stday → #mtStDay', st: { route: 'stats', stDay: 1 } },
    { id: 'bookmarks', cap: '书签', sub: '引用卡 .mp-ncard + data-resume，点一条回到原文位置', st: { route: 'bookmarks' } },
    { id: 'notes', cap: '笔记', sub: '引用卡：引用 / 译句 / 出处，卡片本身可点', st: { route: 'notes' } },
    { id: 'dock-tabs', cap: '底栏三段展开', sub: '播客 / 电台 / 搜索（原型决策：真机是五项）', st: { route: 'wall', dock: 'tabs' } },
    { id: 'small-wall', cap: '360×640 · 封面墙', sub: '格子 85.5pt；hero 格同样停在首屏顶部', st: { device: 'small', route: 'wall', seg: 'shows' }, size: [360, 640], scale: 0.6 },
    { id: 'small-lyrics', cap: '360×640 · 文字稿', sub: '句子降到 22pt', st: { device: 'small', route: 'lyrics' }, size: [360, 640], scale: 0.6 },
    { id: 'small-new', cap: '360×640 · 今日新单集', sub: '新 N 筛选在窄屏同样成立', st: { device: 'small', route: 'wall', seg: 'shows', wseg: 'new' }, size: [360, 640], scale: 0.6 },
  ];

  function buildGallery() {
    const frames = document.getElementById('frames');
    if (!frames) return;
    const base = clone(S);
    frames.innerHTML = FRAMES.map((f) => {
      Object.assign(S, clone(base), f.st);
      if (f.st.playing) S.playing = Object.assign({}, base.playing, f.st.playing);
      const html = render();
      Object.assign(S, clone(base));
      const size = f.size || [390, 844];
      const scale = f.scale || 0.54;
      return '<div class="frame-slot"><div class="frame-box" data-frame="' + f.id + '" style="width:' + Math.round(size[0] * scale) + 'px;height:' + Math.round(size[1] * scale) + 'px">' +
        '<div style="width:' + size[0] + 'px;height:' + size[1] + 'px;transform:scale(' + scale + ');transform-origin:top left">' + html + '</div></div>' +
        '<div class="frame-cap"><b>' + f.cap + '</b><span>' + (f.sub || '') + '</span></div></div>';
    }).join('');
    Object.assign(S, clone(base));
    frames.addEventListener('click', (e) => {
      const box = e.target.closest('[data-frame]');
      if (!box) return;
      const f = FRAMES.find((x) => x.id === box.dataset.frame);
      if (!f) return;
      Object.assign(S, clone(base), f.st);
      S.kind = 'phone';
      paint();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  let toastTimer = 0;
  function toast(msg) {
    S.toast = msg;
    paint();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { S.toast = null; paint(); }, 1600);
  }

  /* 封面墙手势：单指拖拽（带惯性）+ 双指捏合缩放（松手吸附到固定档位），偏移可正可负 */
  function bindWall(root) {
    const wall = root.querySelector('.wall');
    if (!wall) return;
    const pts = new Map();            /* pointerId → {x,y}（client 坐标） */
    let drag = null, pinch = null, ate = false;
    const rect = () => wall.getBoundingClientRect();
    const localOf = (p) => ({ x: p.x - rect().left, y: p.y - rect().top });
    const two = () => [...pts.values()];
    const midOf = () => { const a = two(); return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
    const distOf = () => { const a = two(); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; };

    wall.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      ate = false;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      wall.setPointerCapture?.(e.pointerId);
      if (pts.size === 1) {
        drag = { x: e.clientX, y: e.clientY, ox: S.wall.x, oy: S.wall.y, moved: 0, vx: 0, vy: 0, t: performance.now() };
        pinch = null;
      } else if (pts.size === 2) {
        /* 第二根手指落下：放弃单指拖拽与惯性，改成捏合 */
        drag = null;
        pinch = { d0: distOf(), z0: S.wall.z || 1, last: localOf(midOf()) };
      }
    });
    wall.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const m = localOf(midOf()), d = distOf();
        const z = Math.min(Z_MAX, Math.max(Z_MIN, pinch.z0 * (d / pinch.d0)));
        zoomAbout(z, m.x, m.y);                 /* 以两指中点为锚 */
        S.wall.x -= m.x - pinch.last.x;         /* 中点移动 = 平移 */
        S.wall.y -= m.y - pinch.last.y;
        pinch.last = m;
        ate = true;
        paintWallOnly();
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      const now = performance.now(), dt = Math.max(1, now - drag.t);
      drag.vx = dx / dt; drag.vy = dy / dt;
      S.wall.x = drag.ox - dx; S.wall.y = drag.oy - dy;
      if (drag.moved >= 6) ate = true;
      paintWallOnly();
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pinch && pts.size < 2) {
        /* 松手：从连续预览吸附到最近的固定档位，锚点还是两指中点 */
        const anchor = pinch.last;
        pinch = null;
        ate = true;
        animateZoom(zoomOfCols(snapCols(S.wall.z || 1)), anchor.x, anchor.y);
        if (pts.size === 1) {
          const p = two()[0];
          drag = { x: p.x, y: p.y, ox: S.wall.x, oy: S.wall.y, moved: 99, vx: 0, vy: 0, t: performance.now() };
        }
        return;
      }
      if (!drag) return;
      const d = drag; drag = null;
      if (d.moved < 6) return;
      let vx = d.vx * 16, vy = d.vy * 16;
      const step = () => {
        if (Math.abs(vx) < 0.3 && Math.abs(vy) < 0.3) return;
        S.wall.x -= vx; S.wall.y -= vy;
        vx *= 0.92; vy *= 0.92;
        paintWallOnly();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    wall.addEventListener('pointerup', end);
    wall.addEventListener('pointercancel', end);
    wall.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey) {
        /* 触控板捏合 / Ctrl+滚轮：一次一档（固定镜头大小，不做连续缩放） */
        const i = WALL_COLS.indexOf(snapCols(S.wall.z || 1));
        const next = WALL_COLS[Math.min(WALL_COLS.length - 1, Math.max(0, i + (e.deltaY < 0 ? 1 : -1)))];
        const p = localOf({ x: e.clientX, y: e.clientY });
        animateZoom(zoomOfCols(next), p.x, p.y);
        return;
      }
      S.wall.x += e.deltaX; S.wall.y += e.deltaY;
      paintWallOnly();
    }, { passive: false });
    /* 拖过 6pt 或捏合过就不算点按：吃掉这次 click */
    wall.addEventListener('click', (e) => {
      if (ate) { e.stopPropagation(); e.preventDefault(); }
    }, true);
  }
  /* 换档动画：锚点固定，z 走 180ms 缓出；中途每一帧都是「当前档位下重新铺一遍」 */
  function animateZoom(target, ax, ay) {
    const z0 = S.wall.z || 1, t0 = performance.now(), DUR = 180;
    if (Math.abs(target - z0) < 0.001) { zoomAbout(target, ax, ay); paintWallOnly(); return; }
    const step = (now) => {
      const k = Math.min(1, (now - t0) / DUR);
      zoomAbout(z0 + (target - z0) * (1 - Math.pow(1 - k, 3)), ax, ay);
      paintWallOnly();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function paintWallOnly() {
    const host = document.querySelector('.phone .wall-cells');
    if (!host) { paint(); return; }
    const kind = host.parentElement.dataset.wallkind, g = geo();
    host.style.setProperty('--wz', String(S.wall.z || 1));
    host.dataset.density = densityOf(g.cell);
    host.dataset.center = coverAt(kind, g.W / 2, g.H / 2) || '';
    host.innerHTML = wallCells(kind);
    /* 拖远之后「↩ 继续收听」才浮出来；每帧更新，停下来那一刻就是终态 */
    const chip = document.querySelector('.phone .wall-recenter');
    if (chip) chip.hidden = heroVisible();
  }

  let lastSnap = null;
  let lastPaneScrolled = null;
  function paint() {
    const host = document.querySelector('.phone');
    if (!host) return;
    /* 记「来时那页」：设置页的返回要回到进设置前脚下这屏（用户报「返回总是我的」）。
       只在离开设置态时刷新，这样在设置里切分组不会把来源改成 settings 自己。 */
    if (S.route !== 'settings') S.settingsFrom = { route: S.route, arg: S.arg };
    const scroll = host.querySelector('.show-scroll');
    const top = scroll ? scroll.scrollTop : 0;
    const bodyEl = host.querySelector('.body');
    const bodyTop = bodyEl ? bodyEl.scrollTop : 0;
    const snap = { route: S.route, arg: S.arg, dock: S.dock, radio: S.radio, live: S.livePlaying, playing: S.playing.playing, toast: !!S.toast, seg: S.seg, rseg: S.rseg, scope: S.scope };
    const M = window.MYT_MOTION;
    const plan = M ? M.before(host, lastSnap, snap) : null;
    host.innerHTML = render();
    const s2 = host.querySelector('.show-scroll');
    if (s2) s2.scrollTop = top;
    const b2 = host.querySelector('.body');
    if (b2) b2.scrollTop = bodyTop;
    lastSnap = snap;
    bindWall(host);
    const ph = host;
    ph.classList.toggle('small', S.device === 'small');
    /* 手机外框尺寸跟屏幕走：.phone 的宽高取 --sw/--sh，而这两个变量原本只写在
       .screen 上，外框读不到就落回 390×844——360 视口下整页横向溢出 30px。 */
    const g = geo();
    ph.style.setProperty('--sw', g.W + 'px');
    ph.style.setProperty('--sh', g.H + 'px');
    if (M) M.after(host, plan);
    /* 设置分组页：当前组的水芯片可能在横滑区右侧看不见（本地模型在第 6 位）。
       只在「换了分组」时把 active 芯片滚到中间，用户自己横滑时不去抢。 */
    const row = host.querySelector('.mp-setanchors');
    const on = row && row.querySelector('.mp-chip.on');
    if (on && lastPaneScrolled !== S.setPane) {
      lastPaneScrolled = S.setPane;
      const r = on.getBoundingClientRect(), rr = row.getBoundingClientRect();
      if (r.left < rr.left + 20 || r.right > rr.right - 20) {
        row.scrollLeft += (r.left + r.width / 2) - (rr.left + rr.width / 2);
      }
    }
    if (!row) lastPaneScrolled = null;
  }

  /* 按下反馈：给「可点元素」统一加 .is-press（CSS 里缩放 + 提亮）。
     只挂 pointerdown/up，不拦事件、不 preventDefault——手感归 CSS，逻辑照旧走 click。
     竖向滚动由 move 阈值取消，pointercancel 收尾（WebView 里滚动常先发 cancel）。 */
  function bindPress(root) {
    const SEL = 'button,[role="button"],a[href],[data-route],[data-act],[data-sheet2],[data-sheet-act],' +
      '[data-open-podcast],[data-open-episode],[data-play-episode],[data-pod-play],[data-read-episode],' +
      '[data-queue-episode],[data-remove-queue],[data-fav-episode],[data-sub-toggle],[data-pod-filter],' +
      '[data-libchip],[data-libview],[data-discchip],[data-radio-row],[data-radio-hero],[data-radio-play],' +
      '[data-radio-fav],[data-mtchap],[data-mtpc-close],[data-mtpc-toggle],[data-mtpc-prev],[data-mtpc-next],' +
      '[data-mtpc-back],[data-mtpc-forward],[data-mtpc-action],[data-mtpc-more],[data-pcs],[data-pcs-close],' +
      '[data-rd-collapse],[data-rd-tab],[data-rd-seek],[data-resume],[data-setpane],[data-setrow],' +
      '[data-settings-anchor],[data-stday],[data-ms-tab],[data-ms-run],[data-ms-del],[data-ms-back],' +
      '[data-ms-cancel],[data-inbox-played],[data-inbox-remove],[data-quick],[data-mt-onboard],[data-mtadd],' +
      '[data-offline-episode],[data-copy-link],[data-chart-open],[data-chart-close],[data-chart-region],' +
      '[data-chart-tab],[data-chart-sub],[data-dl-add],[data-dl-clear],[data-dl-remove],[data-local-batch],' +
      '[data-local-del],[data-tog],[data-action],[data-wall],[data-dockmenu-act],[data-dockmenu-close],' +
      '.mp-pcell,.mp-rrow,.mp-crow,.mp-ncard,.mt-pcs-row,.mp-qrow,.mp-epcard';
    let el = null, from = null;
    const clear = () => { if (el) { el.classList.remove('is-press'); el = null; } from = null; };
    root.addEventListener('pointerdown', (e) => {
      const t = e.target.closest(SEL);
      if (!t || t.disabled || t.classList.contains('screen')) return;
      clear();
      el = t; from = { x: e.clientX, y: e.clientY };
      t.classList.add('is-press');
    }, true);
    root.addEventListener('pointermove', (e) => {
      if (!el || !from) return;
      if (Math.abs(e.clientX - from.x) > 10 || Math.abs(e.clientY - from.y) > 10) clear();
    }, true);
    root.addEventListener('pointerup', clear, true);
    root.addEventListener('pointercancel', clear, true);
    root.addEventListener('scroll', clear, true);
    window.addEventListener('blur', clear);
  }

  function boot() {
    const params = new URLSearchParams(location.search);
    /* 两种写法都吃：?q=only=phone&route=wall（历史）与 ?only=phone&route=wall（shot.mjs 现状）。
       顶层参数优先，方便门禁脚本直接拼，不用为改个参数名再包一层 q=。 */
    const kv = {};
    /* 键统一小写：参数是驼峰（rdTab / libView / stDay），读取处是小写（kv.rdtab / kv.libview），
       不归一化的话 --q "rdTab=notes" 会静默失效——门禁拍出来的还是文字稿标签。 */
    const eat = (pair) => {
      const i = pair.indexOf('=');
      const k = i < 0 ? pair : pair.slice(0, i);
      const v = i < 0 ? '' : pair.slice(i + 1);
      kv[decodeURIComponent(k).toLowerCase()] = decodeURIComponent(v || '');
    };
    params.forEach((v, k) => { if (k !== 'q' && k !== '_t') kv[k.toLowerCase()] = v; });
    (params.get('q') || '').split('&').filter(Boolean).forEach(eat);
    if (kv.route) S.route = kv.route === 'radiowall' ? 'radio' : kv.route === 'home' ? 'wall' : kv.route; /* 旧链接兼容：removed 的 home 折回封面墙 */
    if (kv.arg) S.arg = kv.arg;
    if (kv.seg) S.seg = kv.seg;
    if (kv.wseg) S.wseg = kv.wseg; /* 封面墙筛选：all / new */
    if (kv.rseg) S.rseg = kv.rseg;
    if (kv.dock) S.dock = kv.dock;
    if (kv.dockmenu) S.dockMenu = kv.dockmenu; /* 直达二级菜单：library / search / pill */
    if (kv.cols) S.wall.z = zoomOfCols(Number(kv.cols)); /* 固定镜头档位：屏幕可见栏数 */
    if (kv.device) S.device = kv.device;
    if (kv.radio) { S.radio = kv.radio; S.livePlaying = true; S.playing.playing = false; }
    if (kv.t) S.playing.t = Number(kv.t);
    if (kv.show) S.playing.show = kv.show;
    if (kv.libview) S.libView = kv.libview;
    /* route=library 是上一版的独立路由，现在并入 wall + 网格形态，老链接照样能用 */
    if (S.route === 'library') { if (!kv.libview) S.libView = 'grid'; S.route = 'wall'; }
    /* 封面墙就是首页：首次落地把 hero 格停在顶栏下方，第一屏就是「继续收听」。
       FRAMES 里的显式偏移（wall-far / wall-zoom）在 buildGallery 里覆盖它。 */
    if (S.route === 'wall' && S.libView === 'wall') {
      const p = wallPark();
      S.wall.x = p.x; S.wall.y = p.y;
    }
    if (kv.libchip) S.libChip = kv.libchip;
    if (kv.rdtab) S.rdTab = kv.rdtab;
    if (kv.rdopen) S.rdOpen = kv.rdopen === '1';
    if (kv.pcs) S.pcs = kv.pcs;
    if (kv.sheet) S.sheet = kv.sheet === '1';
    /* 入口直达：pane=play 落在设置分组页，sheet2=download 直接开功能浮层（门禁逐条点） */
    if (kv.pane) { S.setPane = kv.pane; S.route = 'settings'; }
    if (kv.sheet2) S.sheet2 = kv.sheet2;
    if (kv.stday) S.stDay = Number(kv.stday);
    /* 本轮新增的直达：榜单浮层、句卡、设置搜索词 */
    if (kv.chart === '1') { S.route = 'discover'; S.chart = true; }
    if (kv.line === '1') S.lineMenu = { t: TRANSCRIPT[0].t, en: TRANSCRIPT[0].en, zh: TRANSCRIPT[0].zh };
    if (kv.setq) { S.setQ = kv.setq; S.route = 'settings'; }
    /* noart=1：把封面全撤掉，只留渐变 + 缩写——用来验证「无封面图降级」这条路
       （门禁的 noart 路由就是它，真机里对应封面字段为空/加载失败） */
    if (kv.noart === '1') SHOWS.forEach((s) => { delete s.art; });
    if (kv.q) S.q = kv.q;
    if (kv.frame === '0') document.body.classList.add('no-frames');
    if (kv.only === 'phone') document.body.classList.add('only');

    const phone = document.querySelector('.phone');
    if (phone) {
      bindPress(phone);
      phone.addEventListener('click', (e) => {
        /* 长按刚弹过句卡/底栏菜单的那一下 click 不要再去 seek / 跳页；
           但菜单内的行要立刻能点（否则长按松手后 600ms 内点行都像没反应） */
        const inMenu = !!e.target.closest('.dockmenu');
        if (Date.now() - lpFired < 600 && !inMenu) return;
        /* 菜单开着时，菜单外的任何一次点击（包括另一颗 dock 键、正文、空白）
           只做一件事：收起菜单，并吞掉这次点击——不再顺手触发底下的按钮。
           这与系统 popover 一致：先关层，再点一下才轮到页面。 */
        if (S.dockMenu && !inMenu) { S.dockMenu = null; paint(); return; }
        const el = e.target.closest('[data-route],[data-open-podcast],[data-open-episode],[data-play-episode],[data-pod-play],[data-read-episode],[data-queue-episode],[data-remove-queue],[data-fav-episode],[data-sub-toggle],[data-pod-filter],[data-libchip],[data-libview],[data-discchip],[data-radio-row],[data-radio-hero],[data-radio-play],[data-radio-fav],[data-mtchap],[data-mtpc-close],[data-mtpc-toggle],[data-mtpc-prev],[data-mtpc-next],[data-mtpc-back],[data-mtpc-forward],[data-mtpc-action],[data-pcs],[data-pcs-close],[data-rd-collapse],[data-rd-tab],[data-rd-seek],[data-resume],[data-setpane],[data-setrow],[data-settings-anchor],[data-stday],[data-ms-tab],[data-ms-run],[data-ms-del],[data-ms-back],[data-ms-cancel],[data-inbox-played],[data-inbox-remove],[data-mobile-more],[data-msheet-close],[data-quick],[data-mt-onboard],[data-act],[data-mtadd],[data-offline-episode],[data-copy-link],[data-rd-find],[data-rd-type],[data-rd-more],[data-mtpc-more],[data-sheet2],[data-sheet2-close],[data-sheet-act],[data-tog],[data-chart-open],[data-chart-close],[data-chart-region],[data-chart-tab],[data-chart-sub],[data-line-close],[data-line-act],[data-dl-add],[data-dl-clear],[data-dl-remove],[data-local-batch],[data-local-del],[data-action],[data-wall-home],[data-wall-recenter],[data-dockmenu-close],[data-dockmenu-act]');
        if (!el) return;
        if (delegate(el)) return;
      });
      /* 句子长按：450ms 不动就弹句卡（真机 mt-sht 的入口）。竖向滚动由 move 阈值取消，
         不用 pointerup 收尾——WebView 里横向/纵向手势常常先发 pointercancel。 */
      let lpTimer = null, lpFrom = null, lpFired = 0;
      const lpOpen = (el) => {
        const i = Number(el.dataset.li);
        const L = TRANSCRIPT[i];
        if (!L) return;
        S.lineMenu = { t: L.t, en: L.en, zh: L.zh };
        lpFired = Date.now();
        paint();
      };
      const lpCancel = () => { if (lpTimer) clearTimeout(lpTimer); lpTimer = null; lpFrom = null; };
      phone.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.tl-line[data-li],.mp-txline[data-li]');
        if (!el) return;
        lpCancel();
        lpFrom = { x: e.clientX, y: e.clientY };
        lpTimer = setTimeout(() => { lpTimer = null; lpOpen(el); }, 450);
      });
      phone.addEventListener('pointermove', (e) => {
        if (!lpFrom) return;
        if (Math.abs(e.clientX - lpFrom.x) > 8 || Math.abs(e.clientY - lpFrom.y) > 8) lpCancel();
      });
      phone.addEventListener('pointerup', lpCancel);
      phone.addEventListener('pointercancel', lpCancel);
      phone.addEventListener('contextmenu', (e) => {
        const el = e.target.closest('.tl-line[data-li],.mp-txline[data-li]');
        if (!el) return;
        e.preventDefault(); lpOpen(el);
      });
      /* 底栏长按：按住 460ms 弹二级菜单。桌面右键同一入口（门禁里也走 pointerdown 计时）。
         触发后 lpFired 挡住随后那次 click，避免「弹菜单 + 顺手跳页」。 */
      let dmTimer = null, dmFrom = null;
      const dmCancel = () => { if (dmTimer) clearTimeout(dmTimer); dmTimer = null; dmFrom = null; };
      const dmOpen = (key) => {
        if (!key) return;
        S.dockMenu = key;
        lpFired = Date.now();
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch {} }
        paint();
      };
      phone.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('[data-dockkey]');
        if (!el || S.dockMenu) return;
        dmCancel();
        dmFrom = { x: e.clientX, y: e.clientY };
        dmTimer = setTimeout(() => { dmTimer = null; dmOpen(el.dataset.dockkey); }, 460);
      });
      phone.addEventListener('pointermove', (e) => {
        if (!dmFrom) return;
        if (Math.abs(e.clientX - dmFrom.x) > 8 || Math.abs(e.clientY - dmFrom.y) > 8) dmCancel();
      });
      phone.addEventListener('pointerup', dmCancel);
      phone.addEventListener('pointercancel', dmCancel);
      phone.addEventListener('scroll', dmCancel, true);
      phone.addEventListener('contextmenu', (e) => {
        const el = e.target.closest('[data-dockkey]');
        if (!el) return;
        e.preventDefault(); dmOpen(el.dataset.dockkey);
      });
      phone.addEventListener('input', (e) => {
        const id = e.target.id;
        if (id === 'mtLibQ') { S.libQuery = e.target.value; const p = e.target.selectionStart; paint(); const el = document.getElementById('mtLibQ'); if (el) { el.focus(); el.setSelectionRange(p, p); } }
        else if (id === 'mtDiscQ') { S.discQuery = e.target.value; }
        else if (id === 'mtSearchQ') { S.q = e.target.value; const p = e.target.selectionStart; paint(); const el = document.getElementById('mtSearchQ'); if (el) { el.focus(); el.setSelectionRange(p, p); } }
        else if (id === 'mtSetQ') { S.setQ = e.target.value; const p = e.target.selectionStart; paint(); const el = document.getElementById('mtSetQ'); if (el) { el.focus(); el.setSelectionRange(p, p); } }
      });
      /* 播放页进度条：真机是 pointerdown + pointermove */
      phone.addEventListener('pointerdown', (e) => {
        const bar = e.target.closest('[data-mtpc-seek]');
        if (!bar) return;
        const seek = (ev) => {
          const r = bar.getBoundingClientRect();
          const pct = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
          S.playing.t = pct * (curEp().dur || 1);
          paint();
        };
        seek(e);
        const move = (ev) => seek(ev);
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up, { once: true });
      });
      /* 键盘：Esc 收掉长按菜单与浮层——外接键盘/读屏用户总要有条退路。
         标题已不是按钮（‹ 删了），也不再需要把 Enter/Space 转发成 click。 */
      phone.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (S.dockMenu) S.dockMenu = null;
          else if (S.lineMenu) S.lineMenu = null;
          else if (S.sheet2) S.sheet2 = null;
          else if (S.sheet) S.sheet = false;
          else if (S.chart) S.chart = false;
          else return;
          e.preventDefault();
          paint();
        }
      });
    }

    /* 演示板：换封面色条（节目方形 + 电台圆形） */
    const tl = document.getElementById('tintList');
    if (tl) {
      tl.innerHTML =
        SHOWS.map((s) => '<button type="button" class="tb-sw" data-pick="show:' + s.id + '" title="' + esc(s.name) + '" aria-label="' + esc(s.name) + '" style="--c1:' + s.c1 + ';--c2:' + s.c2 + '"></button>').join('') +
        '<span class="tb-sep"></span>' +
        STATIONS.map((s) => '<button type="button" class="tb-sw round" data-pick="radio:' + s.id + '" title="' + esc(s.name) + '" aria-label="' + esc(s.name) + '" style="--c1:' + s.c1 + ';--c2:' + s.c2 + '"></button>').join('');
    }
    const jump = document.getElementById('jumpGallery');
    if (jump) jump.addEventListener('click', () => document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' }));

    /* 演示板工具条 */
    const bar = document.getElementById('picks');
    if (bar) {
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pick]');
        if (!b) return;
        const v = b.dataset.pick;
        if (v === 'small') S.device = S.device === 'small' ? 'phone' : 'small';
        else if (v === 'dock') S.dock = S.dock === 'tabs' ? 'compact' : 'tabs';
        else if (v === 'motion') { document.body.classList.toggle('no-motion'); return; }
        else if (v.startsWith('show:')) { S.playing.show = v.slice(5); S.playing.ep = 0; S.playing.t = 0; S.playing.playing = true; S.radio = null; if (S.route === 'live') S.route = 'wall'; }
        else if (v.startsWith('radio:')) { S.radio = v.slice(6); S.livePlaying = true; S.playing.playing = false; if (S.route === 'lyrics') S.route = 'live'; }
        bar.querySelectorAll('[data-pick]').forEach((x) => x.classList.toggle('on', x === b && !['small', 'dock', 'motion'].includes(v)));
        paint();
      });
    }
    const hint = document.getElementById('hint');
    if (hint) {
      hint.innerHTML = '封面墙可以<b>上下左右任意拖</b>，没有边；点格子进详情，点胶囊进文字稿，左圆钮展开三段底栏。<br>' +
        '本轮改动：<b>类名与 data-* 挂点全部换成应用真实的</b>（mp-* / mt-* / st-* / ms-* / msheet-* / me-*），' +
        'CSS 在 <code>theme.css</code>，可直接搬进 <code>themes/cover-tint.json</code> 的 <code>cssMobile</code>。契约见 <code>CONTRACT.md</code>。';
    }

    buildGallery();
    paint();
  }

  window.MYT_APP = { S, paint, render, act, delegate, FRAMES };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
