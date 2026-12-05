/* ============================================================
   MyTranscript · 玻璃唱片 · 原型渲染器（按参考视频复刻）
   ---------------------------------------------------------------------
   一个 renderPhone(state) 出全部屏幕；左侧真机、右侧缩略图墙共用它。
   状态只存「路由 + 当前集 + 播放秒数」，其余都从 window.MYT_DATA 推。
   ============================================================ */
(function () {
  'use strict';

  const D = window.MYT_DATA || {};
  const SHOWS = D.SHOWS || [];
  const EPISODES = D.EPISODES || [];
  const TRANSCRIPT = D.TRANSCRIPT || [];
  const SETTINGS = D.SETTINGS || [];
  const STATIONS = D.STATIONS || [];

  const TABS = [
    ['home', '首页'],
    ['library', '播客'],
    ['discover', '发现'],
    ['me', '我的'],
  ];

  const S = {
    route: 'library',
    theme: 'dark',
    arg: null,
    tab: 'all',
    trans: true,
    playing: { show: 'hwmym', ep: 0, t: 742, playing: true },
    toast: '',
  };

  /* ---------- 小工具 ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (sec) => {
    const n = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(n / 60);
    const s = n % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };
  const dur = (sec) => {
    const m = Math.round((Number(sec) || 0) / 60);
    if (m < 60) return m + ' 分钟';
    return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分';
  };
  const showById = (id) => SHOWS.find((s) => s.id === id) || SHOWS[0];
  const epsOf = (id) => EPISODES.filter((e) => e.show === id);
  const curShow = () => showById(S.playing.show);
  const curEp = () => {
    const list = epsOf(S.playing.show);
    return list[S.playing.ep] || list[0] || EPISODES[0];
  };
  const icon = (name, cls) => '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const cover = (show, cls, fontSize, badge) =>
    '<div class="cover ' + (cls || '') + '" style="--c1:' + show.c1 + ';--c2:' + show.c2 + ';--fs:' + (fontSize || 34) + '">' +
      '<b>' + esc(show.mono) + '</b>' +
      (badge ? '<span class="badge">' + badge + '</span>' : '') +
    '</div>';

  function statusbar() {
    return '<div class="sbar">' +
      '<span class="num">17:35</span>' +
      '<span class="sb-r">' +
        '<svg width="17" height="12" viewBox="0 0 17 12" aria-hidden="true"><g fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="4.5" y="5.5" width="3" height="6.5" rx="1"/><rect x="9" y="3" width="3" height="9" rx="1"/><rect x="13.5" y="0.5" width="3" height="11.5" rx="1"/></g></svg>' +
        '<svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"><path d="M8 10.4 1 3.6A9.6 9.6 0 0 1 15 3.6z" fill="currentColor"/></svg>' +
        '<svg width="25" height="12" viewBox="0 0 25 12" aria-hidden="true"><rect x="0.6" y="0.6" width="20" height="10.8" rx="3.2" fill="none" stroke="currentColor" stroke-opacity=".45"/><rect x="2.4" y="2.4" width="14" height="7.2" rx="2" fill="currentColor"/><path d="M22.4 4.2v3.6a2 2 0 0 0 0-3.6z" fill="currentColor" fill-opacity=".45"/></svg>' +
      '</span></div>';
  }

  /* 顶部玻璃导航：标题 + 四项分段（视频里的「歌单 / 专辑 / 歌手」位置） */
  function header(title, active, search) {
    return '<div class="hdr">' +
      '<div class="hdr-row">' +
        '<div class="hdr-title">' + esc(title) + icon('chev-d') + '</div>' +
        '<div class="hdr-acts">' +
          (search ? '<button class="cbtn" data-act="toast" data-msg="搜索"><span style="display:grid">' + icon('search') + '</span></button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="segs">' + TABS.map(([id, label]) =>
        '<button data-go="' + id + '" class="' + (id === active ? 'on' : '') + '">' + label + '</button>').join('') +
      '</div>' +
    '</div>';
  }

  function headerPlain(title, back, actions) {
    return '<div class="hdr solid" style="padding-top:54px">' +
      '<div class="hdr-row" style="padding-bottom:10px">' +
        '<button class="gbtn" data-go="' + (back || 'library') + '" aria-label="返回" style="width:40px;justify-content:flex-start">' + icon('chev-l') + '</button>' +
        '<div style="font-size:15px;font-weight:650">' + esc(title) + '</div>' +
        '<div class="hdr-acts">' + (actions || '<span style="width:40px"></span>') + '</div>' +
      '</div>' +
    '</div>';
  }

  /* 底部浮动胶囊：圆钮 + 迷你播放器 + 圆钮（视频里的三段式） */
  function dock(active) {
    const show = curShow();
    const ep = curEp();
    return '<div class="dock">' +
      '<button class="cbtn" data-go="library" aria-label="资料库"><span class="sq">' + icon('grid') + '</span></button>' +
      '<button class="dock-pill" data-go="lyric">' +
        cover(show, '', 20) +
        '<span class="dp-t"><span class="dp-1">' + esc(ep.title) + '</span>' +
        '<span class="dp-2">' + esc(show.name) + '</span></span>' +
        '<span class="dp-btn" data-act="toggle">' + icon(S.playing.playing ? 'pause' : 'play', 'fill') + '</span>' +
        '<span class="dp-btn" data-act="next">' + icon('next') + '</span>' +
      '</button>' +
      '<button class="cbtn" data-act="toast" data-msg="搜索" aria-label="搜索">' + icon('search') + '</button>' +
    '</div>';
  }

  /* ---------- 首页 ---------- */
  function homeScreen() {
    const show = curShow();
    const ep = curEp();
    const pct = Math.min(100, (S.playing.t / (ep.dur || 1)) * 100);
    const nexts = [EPISODES[0], EPISODES[3], EPISODES[6]];
    const picks = [SHOWS[3], SHOWS[8], SHOWS[10], SHOWS[12]];
    return '<div class="screen">' +
      '<div class="bg-base" style="--c1:' + show.c1 + ';--c2:' + show.c2 + '"></div>' +
      statusbar() +
      header('首页', 'home', true) +
      '<div class="body"><div class="scroll">' +
        '<div class="home-hero"><div class="hh-card">' +
          cover(show, '', 20) +
          '<div class="hh-main">' +
            '<div class="hh-k">继续收听</div>' +
            '<div class="hh-t">' + esc(ep.title) + '</div>' +
            '<div class="hh-s">' + esc(show.name) + ' · 剩 ' + fmt(ep.dur - S.playing.t) + '</div>' +
            '<div class="hh-prog"><i style="width:' + pct + '%"></i></div>' +
          '</div>' +
          '<button class="hh-btn" data-go="lyric">' + icon(S.playing.playing ? 'pause' : 'play', 'fill') + '</button>' +
        '</div></div>' +
        '<div class="sec-k">新单集<span>12 集未听</span></div>' +
        nexts.map((e) =>
          '<button class="ep-row" data-go="show" data-arg="' + e.show + '">' +
            cover(showById(e.show), '', 20) +
            '<span class="er-main"><span class="er-t">' + esc(e.title) + '</span>' +
            '<span class="er-s">' + esc(showById(e.show).name) + ' · ' + esc(e.ago) + '</span></span>' +
            '<span class="er-d">' + dur(e.dur) + '</span>' +
          '</button>').join('') +
        '<div class="sec-k">为你推荐<span>按收听习惯</span></div>' +
        '<div class="pick-grid">' + picks.map((p) =>
          '<button class="pick" data-go="show" data-arg="' + p.id + '">' +
            cover(p, '', 19) +
            '<div class="pk-t">' + esc(p.name) + '</div>' +
            '<div class="pk-s">' + esc(p.host) + '</div>' +
          '</button>').join('') + '</div>' +
        '<div class="foot-note">背景色取当前播放封面的两个主色，整屏只有这一层光。</div>' +
      '</div></div>' +
      dock('home') +
    '</div>';
  }

  /* ---------- 播客：整屏封面马赛克 ---------- */
  function libraryScreen() {
    /* 视频里的马赛克是「每行 4 栏、允许 2 栏宽封面」的拼贴：按固定版式轮转，
       40 个格子正好 10 行，宽窄交错像真实唱片墙 */
    const ROWS = [[1, 1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 1, 2], [2, 2], [1, 1, 1, 1], [1, 1, 2], [2, 1, 1], [1, 2, 1], [1, 1, 1, 1]];
    const spans = [];
    ROWS.forEach((row) => row.forEach((sp) => spans.push(sp)));
    const cells = spans.map((sp, i) => ({ s: SHOWS[(i * 5 + Math.floor(i / 14) * 3) % SHOWS.length], sp }));
    const playing = S.playing.show;
    return '<div class="screen">' +
      '<div class="mosaic">' + cells.map((c) => {
        const s = c.s;
        return '<div class="cell ' + (s.id === playing ? 'play' : '') + '" style="grid-column:span ' + c.sp + '" data-go="show" data-arg="' + s.id + '">' +
          cover(s, '', c.sp === 2 ? 9 : 17, s.unread || '') +
          (s.id === playing ? '<span class="eq"><i style="height:5px"></i><i style="height:12px"></i><i style="height:8px"></i></span>' : '') +
        '</div>';
      }).join('') + '</div>' +
      '<div class="bg-base" style="--c1:' + curShow().c1 + ';--c2:' + curShow().c2 + ';opacity:0"></div>' +
      statusbar() +
      header('播客', 'library') +
      '<div class="body"></div>' +
      dock('library') +
    '</div>';
  }

  /* ---------- 节目页（专辑页） ---------- */
  function showScreen() {
    const id = S.arg || S.playing.show;
    const show = showById(id);
    const list = epsOf(id);
    const playingIdx = S.playing.show === id ? S.playing.ep : -1;
    return '<div class="screen">' +
      '<div class="show-art" style="--c1:' + show.c1 + '"><div class="sa-card">' + cover(show, '', 22) + '</div></div>' +
      statusbar() +
      '<div class="show-top">' +
        '<button class="cbtn" data-go="library" aria-label="返回">' + icon('chev-l') + '</button>' +
        '<button class="gbtn" data-act="toast" data-msg="分享">' + icon('share') + '</button>' +
      '</div>' +
      '<div class="show-head">' +
        '<h2>' + esc(show.name) + '</h2>' +
        '<div class="sh-a">' + esc(show.host) + icon('chev-r') + '</div>' +
        '<div class="sh-m">' + list.length + ' 集 · ' + esc(show.freq) + ' · 双语文字稿</div>' +
      '</div>' +
      '<div class="show-desc">' + esc(show.desc) + '</div>' +
      '<div class="trk">' + list.map((e, i) =>
        '<button class="trk-row ' + (i === playingIdx ? 'on' : '') + '" data-go="lyric" data-ep="' + i + '">' +
          '<span class="ti">' + (i === playingIdx ? '<span class="eq"><i style="height:4px"></i><i style="height:12px"></i><i style="height:7px"></i></span>' : (i + 1)) + '</span>' +
          '<span class="tt"><span class="tt-1">' + esc(e.title) + '</span>' +
          '<span class="tt-2">' + esc(e.ago) + ' · ' + fmt(e.dur) + '</span></span>' +
          '<span class="tm">' + icon('more') + '</span>' +
        '</button>').join('') +
      '</div>' +
      '<div class="foot-note" style="margin-top:auto">封面主色压成整页背景，标题与曲目直接落在上面，没有卡片。</div>' +
      dock('library') +
    '</div>';
  }

  /* ---------- 播放页：大封套 ---------- */
  function playerScreen() {
    const show = curShow();
    const ep = curEp();
    const pct = Math.min(100, (S.playing.t / (ep.dur || 1)) * 100);
    return '<div class="screen">' +
      '<div class="bg-base" style="--c1:' + show.c1 + ';--c2:' + show.c2 + '"></div>' +
      statusbar() +
      '<div class="pl-top">' +
        '<button class="cbtn" data-go="show" data-arg="' + show.id + '" aria-label="收起">' + icon('chev-d') + '</button>' +
        '<button class="gbtn" data-act="toast" data-msg="更多">' + icon('more') + '</button>' +
      '</div>' +
      '<div class="pl-art">' + cover(show, '', 20) + '</div>' +
      '<div class="pl-info">' +
        '<h2>' + esc(ep.title) + '</h2>' +
        '<div class="pl-s">' + esc(show.name) + '</div>' +
      '</div>' +
      '<div class="pl-seek">' +
        '<div class="bar"><i style="width:' + pct + '%"></i><span style="left:' + pct + '%"></span></div>' +
        '<div class="tm"><span>' + fmt(S.playing.t) + '</span><span>-' + fmt(ep.dur - S.playing.t) + '</span></div>' +
      '</div>' +
      '<div class="pl-ctl">' +
        '<button class="gbtn" data-act="toast" data-msg="循环"><span>' + icon('refresh') + '</span></button>' +
        '<button class="gbtn" data-act="prev"><span>' + icon('prev') + '</span></button>' +
        '<button class="pp" data-act="toggle">' + icon(S.playing.playing ? 'pause' : 'play', 'fill') + '</button>' +
        '<button class="gbtn" data-act="next"><span>' + icon('next') + '</span></button>' +
        '<button class="gbtn" data-act="toast" data-msg="队列"><span>' + icon('queue') + '</span></button>' +
      '</div>' +
      '<div class="pl-foot">' +
        '<button class="btn" data-go="lyric">' + icon('book') + '歌词式文字稿</button>' +
        '<button class="btn" data-act="toast" data-msg="已收藏">' + icon('star') + '收藏</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 文字稿：歌词视图 ---------- */
  function lyricScreen() {
    const show = curShow();
    const ep = curEp();
    let idx = 0;
    TRANSCRIPT.forEach((line, i) => { if (line.t <= S.playing.t) idx = i; });
    const pct = Math.min(100, (S.playing.t / (ep.dur || 1)) * 100);
    const from = Math.max(0, idx - 1);
    const lines = TRANSCRIPT.slice(from, from + 8);
    return '<div class="screen dim">' +
      '<div class="bg-base" style="--c1:' + show.c1 + ';--c2:' + show.c2 + '"></div>' +
      statusbar() +
      '<div class="np">' +
        '<div class="np-grab"><div class="grab"></div></div>' +
        '<div class="np-head">' +
          cover(show, '', 20) +
          '<div class="nh-t"><div class="nh-1">' + esc(show.name) + '</div>' +
          '<div class="nh-2">' + esc(ep.title) + '</div></div>' +
          '<button class="gbtn" data-act="toast" data-msg="已收藏">' + icon('star') + '</button>' +
          '<button class="gbtn" data-act="toast" data-msg="更多">' + icon('more') + '</button>' +
        '</div>' +
        '<div class="lyr">' + lines.map((line, i) => {
          const off = from + i - idx;
          const cls = off === 0 ? 'on' : off < 0 ? 'd2' : off === 1 ? 'd1' : off === 2 ? 'd2' : off === 3 ? 'd3' : 'd4';
          return '<div class="ln ' + cls + '">' + esc(line.en) +
            '<div class="zh">' + esc(line.zh) + '</div></div>';
        }).join('') + '</div>' +
        '<div class="np-seek">' +
          '<div class="bar"><i style="width:' + pct + '%"></i><span style="left:' + pct + '%"></span></div>' +
          '<div class="tm"><span>' + fmt(S.playing.t) + '</span><span>-' + fmt(ep.dur - S.playing.t) + '</span></div>' +
        '</div>' +
        '<div class="np-ctl">' +
          '<button class="gbtn" data-act="toast" data-msg="播放列表">' + icon('queue') + '</button>' +
          '<button class="gbtn" data-act="prev">' + icon('prev') + '</button>' +
          '<button class="pp" data-act="toggle">' + icon(S.playing.playing ? 'pause' : 'play', 'fill') + '</button>' +
          '<button class="gbtn" data-act="next">' + icon('next') + '</button>' +
          '<button class="gbtn" data-act="toast" data-msg="文字稿">' + icon('book') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 发现 ---------- */
  function discoverScreen() {
    const top = [SHOWS[0], SHOWS[1], SHOWS[9], SHOWS[3], SHOWS[4]];
    return '<div class="screen">' +
      '<div class="bg-base" style="--c1:#191820;--c2:#07070A"></div>' +
      statusbar() +
      header('发现', 'discover') +
      '<div class="body"><div class="scroll">' +
        '<div class="disc-hero"><div class="dh-bg"></div>' +
          '<div class="dh-art">' + cover(SHOWS[9], '', 20) + '</div>' +
          '<div class="dh-c"><div class="k"><i></i>电台直播</div>' +
          '<h2>' + esc(STATIONS[0] ? STATIONS[0].name : 'The Daily') + '</h2>' +
          '<p>今日更新 · 二十四分钟讲清一件事</p></div></div>' +
        '<div class="sec-k">本周热听<span>全部 ›</span></div>' +
        '<div class="rank">' + top.map((s, i) =>
          '<button class="rank-row" data-go="show" data-arg="' + s.id + '">' +
            '<span class="n">' + (i + 1) + '</span>' + cover(s, '', 20) +
            '<span class="rr"><span class="rr-1">' + esc(s.name) + '</span>' +
            '<span class="rr-2">' + esc(s.host) + ' · ' + esc(s.freq) + '</span></span>' +
            '<span class="rr-d">' + (s.unread ? s.unread + ' 新' : '') + '</span>' +
          '</button>').join('') + '</div>' +
        '<div class="foot-note">榜单行没有卡片和分隔线，靠留白与字重分层次。</div>' +
      '</div></div>' +
      dock('discover') +
    '</div>';
  }

  /* ---------- 我的 ---------- */
  function meScreen() {
    const items = [
      ['download', '已下载', '3 集 · 148 MB'],
      ['note', '笔记', '12 条'],
      ['book', '生词本', '86 个 · 今天到期 9 个'],
      ['chart', '收听统计', '本周 4 小时 20 分'],
      ['inbox', '收件箱', '2 条新回复'],
    ];
    return '<div class="screen">' +
      '<div class="bg-base" style="--c1:#1B1A20;--c2:#08080B"></div>' +
      statusbar() +
      header('我的', 'me') +
      '<div class="body"><div class="scroll">' +
        '<div class="me-head"><div class="ava">梦</div>' +
          '<div class="mh-t"><div class="mh-1">游梦</div><div class="mh-2">已连续收听 9 天 · 14 个节目</div></div>' +
          '<button class="cbtn" data-act="toast" data-msg="编辑资料">' + icon('settings') + '</button>' +
        '</div>' +
        '<div class="me-stats">' +
          '<div class="st"><b>14</b><span>订阅节目</span></div>' +
          '<div class="st"><b>128</b><span>累计小时</span></div>' +
          '<div class="st"><b>9</b><span>连续天数</span></div>' +
        '</div>' +
        '<div class="me-card">' + items.map(([ic, t, s], i) =>
          '<button class="row" data-act="toast" data-msg="' + esc(t) + '">' +
            '<span class="r-main"><span class="r-t">' + esc(t) + '</span><span class="r-s">' + esc(s) + '</span></span>' +
            icon('chev-r', 'chev') +
          '</button>' + (i < items.length - 1 ? '<div class="hair"></div>' : '')).join('') + '</div>' +
        '<div class="foot-note">统计不放在卡片里，直接用三列数字压在背景上。</div>' +
      '</div></div>' +
      dock('me') +
    '</div>';
  }

  /* ---------- 设置 ---------- */
  function settingsScreen() {
    const g1 = SETTINGS.slice(0, 3);
    const g2 = SETTINGS.slice(3, 8);
    const rowHTML = (s, last) =>
      '<button class="row" data-act="toast" data-msg="' + esc(s.name) + '">' +
        '<span class="set-ic">' + icon(s.ic.replace('i-', '')) + '</span>' +
        '<span class="r-main"><span class="r-t">' + esc(s.name) + '</span></span>' +
        '<span class="r-end">' + esc(s.val) + '</span>' + icon('chev-r', 'chev') +
      '</button>' + (last ? '' : '');
    return '<div class="screen">' +
      '<div class="bg-base" style="--c1:#232A38;--c2:#0A0D14"></div>' +
      statusbar() +
      headerPlain('设置', 'me', '<button class="gbtn" data-act="toast" data-msg="搜索">' + icon('search') + '</button>') +
      '<div class="body"><div class="scroll">' +
        '<div class="set-k">主题</div>' +
        '<div class="theme-strip">' +
          '<button class="theme-card on"><div class="sw sw-glass"></div><div class="tn">玻璃唱片</div></button>' +
          '<button class="theme-card" data-act="toast" data-msg="暖白纸感"><div class="sw sw-warm"></div><div class="tn">暖白纸感</div></button>' +
          '<button class="theme-card" data-act="toast" data-msg="CRT 绿磷光"><div class="sw sw-crt"></div><div class="tn">CRT 绿磷光</div></button>' +
        '</div>' +
        '<div class="set-k">播放与阅读</div>' +
        '<div class="set-group">' + g1.map((s, i) => rowHTML(s, i === g1.length - 1)).join('') + '</div>' +
        '<div class="set-k">数据与连接</div>' +
        '<div class="set-group">' + g2.map((s, i) => rowHTML(s, i === g2.length - 1)).join('') + '</div>' +
        '<div class="foot-note">主题小样直接用真实令牌渲染，不做假图。</div>' +
      '</div></div>' +
      dock('me') +
    '</div>';
  }

  const SCREENS = {
    home: homeScreen,
    library: libraryScreen,
    show: showScreen,
    player: playerScreen,
    lyric: lyricScreen,
    discover: discoverScreen,
    me: meScreen,
    settings: settingsScreen,
  };

  /* ---------- 渲染 ---------- */
  function paint() {
    const phone = document.getElementById('phone');
    if (phone) {
      phone.innerHTML = (SCREENS[S.route] || SCREENS.home)();
      const hint = document.getElementById('stageHint');
      if (hint) hint.innerHTML = '点封面进节目页，点迷你条进文字稿；分段是四个主入口。<br>当前：' + S.route + ' · 390×844 · ' + S.theme;
    }
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-act],[data-ep]');
    if (!t) return;
    if (t.dataset.ep) { S.playing.show = S.arg || S.playing.show; S.playing.ep = Number(t.dataset.ep); S.playing.t = 0; S.route = 'lyric'; paint(); return; }
    if (t.dataset.go) {
      S.route = t.dataset.go;
      S.arg = t.dataset.arg || null;
      paint();
      return;
    }
    const act = t.dataset.act;
    if (act === 'toggle') { S.playing.playing = !S.playing.playing; paint(); return; }
    if (act === 'next') {
      const list = epsOf(S.playing.show);
      S.playing.ep = (S.playing.ep + 1) % list.length; S.playing.t = 0; paint(); return;
    }
    if (act === 'prev') {
      const list = epsOf(S.playing.show);
      S.playing.ep = (S.playing.ep - 1 + list.length) % list.length; S.playing.t = 0; paint(); return;
    }
    if (act === 'theme') { S.theme = S.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = S.theme; paint(); return; }
    if (act === 'toast') { paint(); return; }
  });

  /* ---------- 缩略图墙 ---------- */
  const FRAMES = [
    { id: 'library', cap: '播客 · 整屏封面马赛克', st: { route: 'library' } },
    { id: 'show', cap: '节目 · 封面做主色（专辑页）', st: { route: 'show', arg: 'hwmym' } },
    { id: 'lyric', cap: '文字稿 · 歌词视图（复刻）', st: { route: 'lyric' } },
    { id: 'home', cap: '首页 · 继续收听', st: { route: 'home' } },
    { id: 'player', cap: '播放 · 大封套', st: { route: 'player' } },
    { id: 'discover', cap: '发现 · 榜单', st: { route: 'discover' } },
    { id: 'me', cap: '我的', st: { route: 'me' } },
    { id: 'settings', cap: '设置', st: { route: 'settings' } },
  ];

  function buildGallery() {
    const frames = document.getElementById('frames');
    if (!frames) return;
    const base = JSON.parse(JSON.stringify({ route: S.route, arg: S.arg }));
    frames.innerHTML = FRAMES.map((f) => {
      S.route = f.st.route;
      S.arg = f.st.arg || null;
      const html = (SCREENS[S.route] || SCREENS.home)();
      const scale = 0.54;
      return '<div class="frame-slot"><div class="frame-box" data-frame="' + f.id + '" style="width:' + Math.round(390 * scale) + 'px;height:' + Math.round(844 * scale) + 'px">' +
        '<div style="width:390px;height:844px;transform:scale(' + scale + ');transform-origin:top left">' + html + '</div></div>' +
        '<div class="frame-cap"><b>' + f.cap + '</b></div></div>';
    }).join('');
    Object.assign(S, base);
  }

  /* ---------- 启动 ---------- */
  function init() {
    const qs = new URLSearchParams(location.search);
    if (qs.get('theme')) S.theme = qs.get('theme');
    if (qs.get('route')) S.route = qs.get('route');
    if (qs.get('arg')) S.arg = qs.get('arg');
    if (qs.get('t')) S.playing.t = Number(qs.get('t')) || S.playing.t;
    if (qs.get('only') === 'phone') document.body.classList.add('only');
    if (qs.get('frames') === '0') { const g = document.getElementById('gallery'); if (g) g.remove(); }
    document.documentElement.dataset.theme = S.theme;

    const seg = (id, key, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        fn(b.dataset[key]);
        paint();
      });
    };
    seg('themeSeg', 'theme', (v) => { S.theme = v; document.documentElement.dataset.theme = v; });
    const jump = document.getElementById('jumpGallery');
    if (jump) jump.onclick = () => document.getElementById('gallery').scrollIntoView({ behavior: 'smooth' });

    paint();
    buildGallery();
    const frames = document.getElementById('frames');
    if (frames) {
      frames.addEventListener('click', (e) => {
        const box = e.target.closest('[data-frame]');
        if (!box) return;
        const f = FRAMES.find((x) => x.id === box.dataset.frame);
        if (!f) return;
        S.route = f.st.route; S.arg = f.st.arg || null;
        paint();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    setInterval(() => {
      if (!S.playing.playing) return;
      if (S.route !== 'lyric' && S.route !== 'player' && S.route !== 'home') return;
      const ep = curEp();
      S.playing.t = Math.min(ep.dur, S.playing.t + 1);
      if (S.playing.t >= ep.dur) S.playing.playing = false;
      paint();
    }, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
