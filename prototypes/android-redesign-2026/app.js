/* MyTranscript 安卓重构原型 · 渲染与交互
   全部界面由 renderPhone(state) 纯函数产出：同一份 state 既驱动左侧可点击原型，也渲染右侧静态总览。 */
(function () {
  'use strict';
  const D = window.MYT_DATA;

  /* ---------------- 基础工具 ---------------- */
  const show = id => D.SHOWS.find(s => s.id === id) || D.SHOWS[0];
  const epsOf = id => D.EPISODES.filter(e => e.show === id);
  const epOf = key => {
    const [sid, i] = String(key).split(':');
    const list = epsOf(sid);
    return { show: show(sid), ep: list[Number(i) || 0] || list[0], key };
  };
  const ic = (name, cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#${/^i-/.test(name) ? name : 'i-' + name}"/></svg>`;
  const fmt = sec => {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  };
  const durText = sec => (sec >= 3600 ? `${Math.round(sec / 60)} 分钟` : `${Math.round(sec / 60)} 分钟`);
  const cover = (s, size, o) => {
    o = o || {};
    const st = `--c1:${s.c1};--c2:${s.c2};` + (size ? `width:${size}px;height:${size}px;` : '') +
      `--fs:${o.fs || Math.round((size || 64) * 0.3)}px;` + (o.r != null ? `border-radius:${o.r}px;` : '');
    /* data-flip：同一个节目的封面在列表与详情页之间做共享元素过渡（motion.js FLIP） */
    return `<div class="cover${o.cls ? ' ' + o.cls : ''}" data-flip="cover:${s.id}" style="${st}"><b>${s.mono}</b>` +
      (o.unread ? `<span class="badge">${o.unread}</span>` : '') +
      (o.pin ? `<span class="pin">${ic('pin')}</span>` : '') +
      (o.rank ? `<span class="q-num">${o.rank}</span>` : '') +
      (o.tr ? `<span class="trb">${ic('book')}</span>` : '') + `</div>`;
  };
  const prog = (p, cls) => `<div class="prog${cls ? ' ' + cls : ''}"><i style="width:${Math.round(p * 100)}%"></i></div>`;

  /* ---------------- 演示数据集 ---------------- */
  const INBOX = ['daily:0', 'office:0', 'rest:0', 'twenties:0', 'algo:0', 'speak:0', 'taproot:0'];
  const QUEUE = ['99pi:1', 'hidden:0', 'prag:0'];
  const CONTINUE = ['hwmym:0', '99pi:0', 'hidden:0', 'prag:0'];
  const HISTORY = ['hwmym:1', 'hwmym:0', '99pi:0', 'hidden:0', 'prag:0'];
  const DOWNLOADS = ['hwmym:0', 'hidden:0'];
  const FAVS = ['hwmym:0', '99pi:0', 'hidden:0', 'rest:0'];
  const HL = new Set(D.VOCAB.map(v => v.w));
  const NOTES_ON = {
    3: '「When you lose a scene」用一般现在时讲普遍规律，不是讲某一次具体的事，所以听起来像一句格言。',
    6: '「that never got filmed」是定语从句，修饰前面的 argument；got + 过去分词表示被动。',
    10: '「the part that was left behind」= 被留下的那一部分。left behind 带有「遗落、落在后面」的意味。',
  };

  /* ---------------- 状态 ---------------- */
  const S = {
    kind: 'phone', device: 'phone', theme: 'light',
    route: 'home', arg: null,
    detent: 0, sheet: null, word: null, sel: null, rtab: 'text', zh: 'both',
    playing: { key: 'hwmym:0', t: 765, speed: 1, sleep: null, fav: true, playing: true },
    homeEmpty: false, libView: 'grid', libChip: 'all', discChip: '科技',
    radio: null, radioChip: 'all', radioFav: {},
    q: '', scope: 'all', setPane: null, setQ: '', setSearch: false,
    queue: QUEUE.slice(), toast: null, scrolled: false, seekDrag: false,
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const curEp = () => epOf(S.playing.key);
  /* ---- 电台（直播） ---- */
  const station = id => D.STATIONS.find(s => s.id === id) || D.STATIONS[0];
  const curStation = () => (S.radio ? station(S.radio) : null);
  const isLive = () => !!S.radio;
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
  const clock = min => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const NOW_MIN = 7 * 60 + 42; /* 演示用「现在」：07:42 */
  const schedOf = s => s.sched.map((x, i) => ({ t: x[0], name: x[1], start: toMin(x[0]), end: i + 1 < s.sched.length ? toMin(s.sched[i + 1][0]) : toMin(x[0]) + 60 }));
  const nowProgram = s => {
    const list = schedOf(s);
    return list.filter(x => x.start <= NOW_MIN).pop() || list[0];
  };
  const nextProgram = s => schedOf(s).find(x => x.start > NOW_MIN) || null;
  const sentIdx = () => {
    let i = 0;
    D.TRANSCRIPT.forEach((s, k) => { if (S.playing.t >= s.t) i = k; });
    return i;
  };
  const accentOf = st => {
    if (st.radio) { const s = station(st.radio); return st.theme === 'dark' ? `color-mix(in oklab, ${s.c1} 62%, #fff)` : s.c1; }
    const s = show(epOf(st.playing.key).show.id);
    return st.theme === 'dark' ? `color-mix(in oklab, ${s.c1} 62%, #fff)` : s.c1;
  };

  /* ---------------- 外壳部件 ---------------- */
  function statusbar() {
    return `<div class="statusbar"><span class="num">9:41</span><span class="sb-r">
      <svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 11h2V8H1zM5.5 11h2V6h-2zM10 11h2V3.5h-2zM14.5 11h2V1h-2z" fill="currentColor"/></svg>
      <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 9.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zM8 6.2c1.9 0 3.6.8 4.8 2l1.2-1.3A8.3 8.3 0 0 0 8 4.3c-2.3 0-4.4.9-6 2.6l1.2 1.3A6.8 6.8 0 0 1 8 6.2zM8 2.2c2.9 0 5.5 1.2 7.4 3.1l1.2-1.3A11.4 11.4 0 0 0 8 .2C5.3.2 2.9 1.4 1.4 3.4l1.2 1.3A10.4 10.4 0 0 1 8 2.2z" fill="currentColor"/></svg>
      <svg width="25" height="12" viewBox="0 0 25 12"><rect x=".6" y=".6" width="20.8" height="10.8" rx="3.4" fill="none" stroke="currentColor" stroke-opacity=".45"/><rect x="2.2" y="2.2" width="15.4" height="7.6" rx="2.2" fill="currentColor"/><rect x="22.6" y="4" width="1.8" height="4" rx=".9" fill="currentColor" fill-opacity=".5"/></svg>
    </span></div>`;
  }
  function topBig(title, sub, actions) {
    return `<header class="topbar"><div class="tb-row"><div class="tb-title">${title}</div><div class="tb-actions">${actions || ''}</div></div>
      <div class="tb-big"><h1>${title}</h1>${sub ? `<div class="tb-sub">${sub}</div>` : ''}</div></header>`;
  }
  function navbar(title, actions, back) {
    return `<header class="topbar"><div class="navbar">${back === false ? '<span style="width:14px"></span>' : `<button class="ib" data-act="back">${ic('chev-l')}</button>`}
      <div class="nb-title">${title}</div><div class="nb-actions">${actions || ''}</div></div></header>`;
  }
  const NAV = [
    { id: 'home', name: '首页', ic: 'home' },
    { id: 'library', name: '播客', ic: 'lib' },
    { id: 'radio', name: '电台', ic: 'radio' },
    { id: 'discover', name: '发现', ic: 'compass' },
    { id: 'me', name: '我的', ic: 'user' },
  ];
  function bottomNav() {
    const cur = NAV.some(n => n.id === S.route) ? S.route : (S.route === 'search' ? '' : '');
    /* data-flip="navpill"：选中胶囊在底栏各项之间滑动（motion.js FLIP） */
    return `<nav class="nav">${NAV.map(n => `<button data-act="nav" data-arg="${n.id}" class="${cur === n.id ? 'on' : ''}">
      <span class="pill"${cur === n.id ? ' data-flip="navpill"' : ''}>${ic(n.ic)}</span>${n.name}${n.id === 'home' ? `<span class="dot num">3</span>` : ''}</button>`).join('')}</nav>`;
  }
  function minibar() {
    if (isLive()) {
      const s = curStation(), pr = nowProgram(s);
      return `<div class="minibar live" data-act="detent" data-arg="1">
        <span class="st-logo" style="--c1:${s.c1};--c2:${s.c2};width:44px;height:44px;font-size:13px">${s.mono}</span>
        <div class="mb-txt"><div class="mb-t">${pr.name}</div><div class="mb-s"><i class="live-dot"></i>${s.name} · 直播</div></div>
        <div class="mb-btns"><button class="ib sm" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button></div>
      </div>`;
    }
    const { show: sh, ep } = curEp();
    const p = S.playing.t / ep.dur;
    return `<div class="minibar" data-act="detent" data-arg="1">
      ${cover(sh, 44, { r: 12 })}
      <div class="mb-txt"><div class="mb-t">${ep.title}</div><div class="mb-s">${sh.name}</div></div>
      <div class="mb-btns">
        <button class="ib sm" data-act="skip" data-arg="-15">${ic('rotate')}</button>
        <button class="ib sm" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button>
      </div>
      <div class="mb-line"><i data-live="mini" style="width:${p * 100}%"></i></div>
    </div>`;
  }

  /* ---------------- 首页 ---------------- */
  function continueCard(key) {
    const { show: sh, ep } = epOf(key);
    const left = ep.dur * (1 - ep.prog);
    return `<div class="hero" style="--c1:${sh.c1}">
      <div class="h-top">${cover(sh, 88, { r: 18 })}
        <div class="h-txt"><div class="h-show">${sh.name}</div><div class="h-title">${ep.title}</div></div></div>
      <div class="h-prog">${prog(ep.prog)}<span class="num">剩 ${Math.round(left / 60)} 分钟</span></div>
      <div class="h-act">
        <button class="btn primary" data-act="play" data-arg="${key}">${ic('play', 'sm')}继续播放</button>
        <button class="btn soft" data-act="read" data-arg="${key}">${ic('book', 'sm')}读文字稿</button>
      </div></div>`;
  }
  function epRow(key, o) {
    o = o || {};
    const { show: sh, ep } = epOf(key);
    return `<button class="row" data-act="${o.act || 'openEp'}" data-arg="${key}">
      ${cover(sh, 48, { r: 12, tr: ep.tr })}
      <span class="grow"><span class="t">${ep.title}</span>
        <span class="m">${sh.name}<i class="dot"></i>${durText(ep.dur)}<i class="dot"></i>${ep.ago}</span></span>
      <span class="trail"><span class="playbtn" data-act="play" data-arg="${key}">${ic('play')}</span></span></button>`;
  }
  function home() {
    const actions = `<button class="ib" data-act="nav" data-arg="search">${ic('search')}</button>`;
    if (S.homeEmpty) {
      return topBig('首页', '12月5日 周六', actions) + `<div class="scroll">
        <div class="onboard"><h3>你的播客还没有内容</h3><p>三步就能开始读播客。</p>
          <div class="steps">
            <button class="step" data-act="sheet" data-arg="add"><span class="n">1</span><span class="st"><b>导入内置精选源</b><span>14 个已经做好双语文字稿的节目</span></span>${ic('chev-r', 'sm')}</button>
            <button class="step" data-act="sheet" data-arg="add"><span class="n">2</span><span class="st"><b>通过 RSS 添加</b><span>粘贴任意播客的 RSS 地址</span></span>${ic('chev-r', 'sm')}</button>
            <button class="step" data-act="read" data-arg="hwmym:0"><span class="n">3</span><span class="st"><b>先试读一集</b><span>打开示例单集，看文字稿长什么样</span></span>${ic('chev-r', 'sm')}</button>
          </div></div>
        <div class="sec"><div class="sec-head"><h2>为什么是「读」播客</h2></div>
          <div class="card pad" style="margin:0 20px"><div style="font-size:14px;line-height:1.6;color:var(--t2)">每集都有逐词对齐的中英文字稿：点句子跳播、点单词查词、选中句子做笔记。听不懂的地方，读一遍就懂了。</div></div></div>
      </div>`;
    }
    return topBig('首页', '12月5日 周六', actions) + `<div class="scroll">
      <div class="sec" style="margin-top:6px"><div class="sec-head"><h2>继续收听</h2><button class="more" data-act="nav" data-arg="history">全部${ic('chev-r')}</button></div></div>
      <div class="hscroll">${CONTINUE.map(continueCard).join('')}</div>

      <div class="sec"><div class="sec-head"><h2>今日新单集</h2><button class="more" data-act="nav" data-arg="inbox">收件箱 7${ic('chev-r')}</button></div></div>
      <div class="rows">${INBOX.slice(0, 5).map(k => epRow(k)).join('')}</div>

      <div class="sec"><div class="sec-head"><h2>接下来播放</h2><button class="more" data-act="nav" data-arg="queue">队列 ${S.queue.length}${ic('chev-r')}</button></div></div>
      <div class="hscroll">${S.queue.map(k => { const { show: sh, ep } = epOf(k); return `<button class="qcard" style="width:112px" data-act="openEp" data-arg="${k}">${cover(sh, 112, { r: 16 })}<div class="q-t">${ep.title}</div><div class="q-m">${durText(ep.dur)}</div></button>`; }).join('')}</div>

      <div class="sec"><div class="sec-head"><h2>本周收听</h2><button class="more" data-act="nav" data-arg="stats">详情${ic('chev-r')}</button></div></div>
      <div class="week"><div class="w-nums"><div class="w-big num">3<small>小时</small>12<small>分</small></div><div class="w-sub">连续收听 5 天</div></div>
        <div class="w-bars">${D.WEEK.map((d, i) => `<div><i class="${i === 4 ? 'on' : ''}" style="height:${Math.round(d.v * 34)}px"></i><span>${d.d}</span></div>`).join('')}</div></div>

      <div class="sec"><div class="sec-head"><h2>为你推荐</h2><button class="more" data-act="toast" data-arg="已换一批">${ic('refresh', 'sm')}换一批</button></div></div>
      <div class="hscroll">${D.SHOWS.slice(3, 8).map(s => `<div class="rec"><div class="r-top">${cover(s, 64, { r: 14 })}<div><div class="r-name">${s.name}</div><div class="r-host">${s.host} · ${s.freq}</div></div></div>
        <div class="r-desc">${s.desc}</div>
        <div class="r-foot"><span style="font-size:12px;color:var(--t3)">${epsOf(s.id).length} 集</span><button class="btn xs soft" data-act="toast" data-arg="已订阅 ${s.name}">订阅</button></div></div>`).join('')}</div>
    </div>`;
  }

  /* ---------------- 播客库 ---------------- */
  function library() {
    const actions = `<button class="ib" data-act="libview" data-arg="${S.libView === 'grid' ? 'list' : 'grid'}">${ic(S.libView === 'grid' ? 'list' : 'grid')}</button>
      <button class="ib" data-act="sheet" data-arg="add">${ic('plus')}</button>`;
    const chips = [['all', '全部'], ['recent', '最近更新'], ['unread', '有未读'], ['cat', '按分类']];
    let list = D.SHOWS.slice();
    if (S.libChip === 'unread') list = list.filter(s => s.unread);
    if (S.libChip === 'recent') list = list.slice().sort((a, b) => (b.unread ? 1 : 0) - (a.unread ? 1 : 0));
    const body = S.libView === 'grid'
      ? `<div class="pgrid">${list.map(s => `<button class="pcell" data-act="openPod" data-arg="${s.id}">${cover(s, 0, { cls: 'sq', fs: 46, unread: s.unread, pin: s.pinned })}<div class="p-name">${s.name}</div><div class="p-meta">${s.freq} · ${s.unread ? s.unread + ' 集未读' : '已听完'}</div></button>`).join('')}</div>`
      : `<div class="rows plist">${list.map(s => `<button class="row" data-act="openPod" data-arg="${s.id}">${cover(s, 56, { r: 14, unread: s.unread })}<span class="grow"><span class="t">${s.name}</span><span class="m">${s.host}<i class="dot"></i>${s.freq}<i class="dot"></i>${epsOf(s.id).length} 集</span></span><span class="trail">${ic('chev-r', 'sm')}</span></button>`).join('')}</div>`;
    return topBig('播客', `${D.SHOWS.length} 个订阅`, actions) + `<div class="scroll">
      <div style="padding:0 20px 10px"><div class="field">${ic('search')}<input placeholder="在我的播客中搜索" value="${S.q}" data-in="q"></div></div>
      <div class="chips">${chips.map(c => `<button class="chip${S.libChip === c[0] ? ' on' : ''}" data-act="libchip" data-arg="${c[0]}">${c[1]}</button>`).join('')}</div>
      <div style="height:16px"></div>${body}</div>`;
  }

  /* ---------------- 发现 ---------------- */
  function discover() {
    const cats = ['科技', '设计', '心理', '历史', '犯罪', '商业', '科学', '音乐'];
    return topBig('发现', '全网播客与本站精选', '') + `<div class="scroll">
      <div style="padding:0 20px 10px"><div class="field">${ic('search')}<input placeholder="搜索全网播客、节目、主题" data-in="dq"></div></div>
      <div class="chips">${cats.map(c => `<button class="chip${S.discChip === c ? ' on' : ''}" data-act="discchip" data-arg="${c}">${c}</button>`).join('')}</div>

      <div class="sec"><div class="sec-head"><h2>排行榜</h2><button class="more" data-act="toast" data-arg="切换地区">美国 · 总榜${ic('chev-r')}</button></div></div>
      <div class="hscroll">${D.SHOWS.slice(0, 8).map((s, i) => `<button class="chart-card" data-act="openPod" data-arg="${s.id}">${cover(s, 150, { r: 20, rank: i + 1 })}<div class="c-name">${s.name}</div><div class="c-host">${s.host}</div>
        <div class="c-sub"><span class="btn xs soft" data-act="toast" data-arg="已订阅">订阅</span></div></button>`).join('')}</div>

      <div class="sec"><div class="sec-head"><h2>精选合集</h2></div>
        <div class="collect"><div class="cl-h">${cover(D.SHOWS[4], 52, { r: 14 })}<div><div class="cl-t">把历史讲成故事</div><div class="cl-s">5 个节目 · 共 320 集</div></div></div>
          <div class="cl-body">从古埃及到二十世纪，适合通勤时按顺序听。</div>
          <div class="cl-row">${[D.SHOWS[4], D.SHOWS[11], D.SHOWS[8]].map(s => cover(s, 56, { r: 14 })).join('')}</div></div>
        <div class="collect"><div class="cl-h">${cover(D.SHOWS[6], 52, { r: 14 })}<div><div class="cl-t">给工程师的周末</div><div class="cl-s">4 个节目 · 共 180 集</div></div></div>
          <div class="cl-body">算法、语言、工程实践，不追热点。</div>
          <div class="cl-row">${[D.SHOWS[6], D.SHOWS[7], D.SHOWS[5]].map(s => cover(s, 56, { r: 14 })).join('')}</div></div>
      </div>

      <div class="sec"><div class="sec-head"><h2>本站目录</h2><span class="sub">14 个节目 · 全部有双语文字稿</span></div></div>
      <div class="rows plist">${D.SHOWS.slice(8, 12).map(s => `<div class="row">${cover(s, 56, { r: 14 })}<span class="grow"><span class="t">${s.name}</span><span class="m">${s.desc.slice(0, 26)}…</span></span>
        <span class="trail"><span class="btn xs soft" data-act="toast" data-arg="已订阅 ${s.name}">订阅</span></span></div>`).join('')}</div>
    </div>`;
  }

  /* ---------------- 我的 ---------------- */
  function me() {
    const actions = `<button class="ib" data-act="nav" data-arg="settings">${ic('settings')}</button>`;
    const row = (icn, name, val, route) => `<button class="row" data-act="nav" data-arg="${route}"><span class="ic-box">${ic(icn)}</span><span class="grow"><span class="t">${name}</span></span><span class="trail"><span class="val num">${val}</span>${ic('chev-r', 'sm')}</span></button>`;
    return topBig('我的', '', actions) + `<div class="scroll">
      <div class="me-card"><div class="mc-k">本月收听</div>
        <div class="mc-big num">28<small>小时</small>40<small>分</small></div>
        <div class="mc-row"><div class="mc-bars">${D.WEEK.map((d, i) => `<i class="${i === 4 ? 'on' : ''}" style="height:${Math.round(d.v * 48)}px"></i>`).join('')}</div></div>
        <div class="mc-stats"><div><b class="num">12</b><span>听完的集</span></div><div><b class="num">5</b><span>连续天数</span></div><div><b class="num">9</b><span>读过文字稿</span></div></div>
      </div>
      <div class="quick">
        <button data-act="nav" data-arg="inbox"><span class="qi">${ic('inbox')}</span><span>收件箱</span><span class="badge num">7</span></button>
        <button data-act="nav" data-arg="queue"><span class="qi">${ic('queue')}</span><span>队列</span><span class="badge soft num">${S.queue.length}</span></button>
        <button data-act="nav" data-arg="history"><span class="qi">${ic('clock')}</span><span>历史</span></button>
        <button data-act="nav" data-arg="downloads"><span class="qi">${ic('download')}</span><span>下载</span><span class="badge soft num">2</span></button>
      </div>
      <div class="sec"><div class="sec-head"><h3>资料</h3></div>
        <div class="me-list">${row('star', '收藏', 24, 'favorites')}${row('bookmark', '书签', 18, 'bookmarks')}${row('note', '笔记', 9, 'notes')}${row('book', '生词本', 26, 'vocab')}</div></div>
      <div class="sec"><div class="sec-head"><h3>数据</h3></div>
        <div class="me-list">${row('chart', '统计与回顾', '', 'stats')}</div></div>
      <div class="sec"><div class="sec-head"><h3>工具</h3></div>
        <div class="me-list">${row('folder', '本地文件', '', 'local')}${row('headphones', '收听模式', '专注', 'modes')}</div></div>
      <div class="sec"><div class="sec-head"><h3>应用</h3></div>
        <div class="me-list">${row('settings', '设置', '', 'settings')}${row('info', '关于', '1.2.0', 'settings/about')}</div></div>
    </div>`;
  }

  /* ---------------- 搜索 ---------------- */
  function hl(text, q) {
    if (!q) return text;
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return text;
    return text.slice(0, i) + `<span class="hit">${text.slice(i, i + q.length)}</span>` + text.slice(i + q.length);
  }
  function search() {
    const q = S.q.trim();
    const scopes = [['all', '全部'], ['pod', '节目'], ['ep', '单集'], ['tr', '文字稿'], ['voc', '生词']];
    const head = `<header class="topbar"><div class="navbar"><button class="ib" data-act="back">${ic('chev-l')}</button>
      <div class="field focus" style="flex:1;height:42px">${ic('search')}<input placeholder="搜索节目、单集、文字稿" value="${S.q}" data-in="q" autofocus></div>
      <button class="nb-text" data-act="nav" data-arg="search">取消</button></div></header>
      <div class="scope">${scopes.map(s => `<button class="chip${S.scope === s[0] ? ' on' : ''}" data-act="scope" data-arg="${s[0]}">${s[1]}</button>`).join('')}</div>`;
    if (!q) {
      return head + `<div class="scroll"><div class="grp">最近搜索</div>
        <div class="recent">${['stairwell', 'rehearsed', 'How We Made', '99% Invisible'].map(t => `<button class="row tight" data-act="setq" data-arg="${t}">${ic('clock', 'sm')}<span class="grow"><span class="t one" style="font-weight:500">${t}</span></span>${ic('close', 'sm')}</button>`).join('')}</div>
        <div class="grp">试试搜索</div>
        <div class="chips pad0" style="padding:0 20px">${['剧本', '排练', '地铁图', '记忆', '算法'].map(t => `<button class="chip" data-act="setq" data-arg="${t}">${t}</button>`).join('')}</div></div>`;
    }
    const pods = D.SHOWS.filter(s => (s.name + s.desc).toLowerCase().includes(q.toLowerCase()));
    const eps = D.EPISODES.filter(e => e.title.toLowerCase().includes(q.toLowerCase()));
    const sents = D.TRANSCRIPT.filter(s => s.en.toLowerCase().includes(q.toLowerCase()) || s.zh.includes(q));
    const voc = D.VOCAB.filter(v => v.w.includes(q.toLowerCase()) || v.d.includes(q));
    const inScope = (k) => S.scope === 'all' || S.scope === k;
    return head + `<div class="scroll">
      ${inScope('pod') && pods.length ? `<div class="res-h"><b>节目</b><span>${pods.length} 个</span></div>
        <div class="rows plist">${pods.slice(0, 3).map(s => `<button class="row" data-act="openPod" data-arg="${s.id}">${cover(s, 56, { r: 14 })}<span class="grow"><span class="t">${hl(s.name, q)}</span><span class="m">${hl(s.desc.slice(0, 28), q)}…</span></span></button>`).join('')}</div>` : ''}
      ${inScope('ep') && eps.length ? `<div class="res-h"><b>单集</b><span>${eps.length} 集</span></div>
        <div class="rows">${eps.slice(0, 3).map(e => { const k = e.show + ':' + epsOf(e.show).indexOf(e); return epRow(k, { act: 'openEp' }); }).join('')}</div>` : ''}
      ${inScope('tr') && sents.length ? `<div class="res-h"><b>文字稿</b><span>${sents.length} 句</span></div>
        ${sents.slice(0, 4).map(s => { const i = D.TRANSCRIPT.indexOf(s); return `<button class="snip" data-act="readAt" data-arg="${i}">${cover(show('hwmym'), 36, { r: 10 })}<span class="s-body">
          <div class="quote">${hl(s.en, q)}</div><div class="s-m">${ic('clock', 'sm')}<span class="num">${fmt(s.t)}</span> · S4E6</div></span></button>`; }).join('')}` : ''}
      ${inScope('voc') && voc.length ? `<div class="res-h"><b>生词</b><span>${voc.length} 个</span></div>
        ${voc.map(v => `<div class="vocab"><div><span class="v-w">${hl(v.w, q)}</span><span class="v-p">${v.p}</span><div class="v-d">${v.d}</div></div></div>`).join('')}` : ''}
      ${!pods.length && !eps.length && !sents.length && !voc.length ? `<div class="empty"><div class="ill">${ic('search', 'xl')}</div><h4>没有匹配项</h4><p>换 个关键词，或者去发现页搜索全网播客。</p><button class="btn soft sm" data-act="nav" data-arg="discover">去发现页</button></div>` : ''}
    </div>`;
  }

  /* ---------------- 节目 / 单集详情 ---------------- */
  function podcast(id) {
    const s = show(id);
    const eps = epsOf(s.id);
    const chips = ['最新', '最早', '未听', '已下载'];
    return navbar('', `<button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>`) + `<div class="scroll">
      <div class="pod-hero">${cover(s, 104, { r: 22 })}<div class="ph-t"><h2>${s.name}</h2><div class="ph-m">${s.host} · ${s.freq}</div>
        <div class="ph-a"><button class="btn primary sm" data-act="play" data-arg="${s.id}:0">${ic('play', 'sm')}最新一集</button><button class="btn soft sm" data-act="toast" data-arg="已订阅">已订阅</button></div></div></div>
      <div class="desc clamp">${s.desc}</div><button class="desc-more" data-act="toast" data-arg="展开简介">展开</button>
      <div style="height:14px"></div>
      <div class="chips">${chips.map((c, i) => `<button class="chip${i === 0 ? ' on' : ''}" data-act="toast" data-arg="${c}">${c}</button>`).join('')}<button class="chip line" data-act="toast" data-arg="页内搜索">${ic('search', 'sm')}</button></div>
      <div style="height:14px"></div>
      ${eps.map((e, i) => `<div class="ep-card"><div class="ec-date">${e.date} · ${durText(e.dur)}</div>
        <div class="ec-title" data-act="openEp" data-arg="${s.id}:${i}">${e.title}</div>
        <div class="ec-meta">${e.tr ? `<span class="tg">${ic('book')}有文字稿</span>` : '<span>无文字稿</span>'}${e.dl ? `<i class="dot"></i><span class="tg">${ic('download')}已下载</span>` : ''}${e.prog >= 1 ? `<i class="dot"></i><span>已听完</span>` : ''}</div>
        ${e.prog > 0 && e.prog < 1 ? `<div class="ec-prog">${prog(e.prog)}</div>` : ''}
        <div class="ec-act"><button class="btn primary sm" data-act="play" data-arg="${s.id}:${i}">${ic('play', 'sm')}播放</button>
          <button class="btn soft sm" data-act="toast" data-arg="已加入队列">${ic('queue', 'sm')}队列</button><span class="sp"></span>
          <button class="ib sm" data-act="sheet" data-arg="more">${ic('more')}</button></div></div>`).join('')}
    </div>`;
  }
  function episode(key) {
    const { show: s, ep } = epOf(key);
    const chaps = D.CHAPTERS;
    return navbar('单集', `<button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>`) + `<div class="scroll">
      <div class="ep-hero">${cover(s, 128, { r: 26 })}<h2>${ep.title}</h2>
        <div class="eh-m">${s.name} · ${ep.date} · ${durText(ep.dur)} · ${chaps.length} 章</div>
        <div class="eh-a"><button class="btn primary" data-act="play" data-arg="${key}">${ic('play', 'sm')}播放</button><button class="btn soft" data-act="read" data-arg="${key}">${ic('book', 'sm')}读文字稿</button></div></div>
      <div style="height:18px"></div>
      <div class="chips">${[['queue', '加入队列'], ['download', '下载'], ['star', '收藏'], ['share', '分享']].map(a => `<button class="chip" data-act="toast" data-arg="已${a[1]}">${ic(a[0], 'sm')}${a[1]}</button>`).join('')}</div>
      <div class="sec"><div class="sec-head"><h3>章节</h3></div>
        <div class="ep-sec">${chaps.map((c, i) => `<button class="chap" data-act="seek" data-arg="${c.t}"><span class="c-i num">${i + 1}</span><span class="c-t${i === 2 ? ' on' : ''}">${c.name}</span><span class="c-d num">${fmt(c.t)}</span></button>`).join('')}</div></div>
      <div class="sec"><div class="sec-head"><h3>文字稿</h3><button class="more" data-act="read" data-arg="${key}">读全文${ic('chev-r')}</button></div>
        <div class="ep-sec" style="padding:12px 14px">${D.TRANSCRIPT.slice(0, 3).map(x => `<div style="padding:6px 0"><div class="quote">${x.en}</div><div style="font-size:13px;color:var(--t2);margin-top:2px">${x.zh}</div></div>`).join('')}</div></div>
      <div class="sec"><div class="sec-head"><h3>节目说明</h3></div>
        <div class="ep-sec" style="padding:0 14px"><div class="shownotes"><b>这一集：</b>两位编剧把第四季第六集里被删掉的戏拿出来重读，包括那场楼梯间的两页争吵。<br><br><b>提到的：</b>试播集的改动、第十七条拍摄、演员的即兴台词。</div></div></div>
    </div>`;
  }

  /* ---------------- 通用列表页 ---------------- */
  function listPage(title, actions, chips, body) {
    return navbar(title, actions) + `<div class="scroll">
      ${chips ? `<div class="list-tools"><div class="chips pad0" style="flex:1">${chips.map((c, i) => `<button class="chip${i === 0 ? ' on' : ''}" data-act="toast" data-arg="${c}">${c}</button>`).join('')}</div></div>` : ''}
      ${body}</div>`;
  }
  function groupedRows(keys) {
    const groups = {};
    keys.forEach(k => { const e = epOf(k).ep; (groups[e.date] = groups[e.date] || []).push(k); });
    return Object.keys(groups).map(d => `<div class="grp">${d}</div><div class="rows">${groups[d].map(k => epRow(k)).join('')}</div>`).join('');
  }
  const inbox = () => listPage('收件箱', `<button class="nb-text" data-act="toast" data-arg="已清空">清空</button>`, ['全部', '未听', '有文字稿'], groupedRows(INBOX));
  function queue() {
    const now = curEp();
    return listPage('队列', `<button class="nb-text" data-act="toast" data-arg="已清空队列">清空</button>`, null,
      `<div class="grp">正在播放</div>
      <div class="now-fixed">${cover(now.show, 52, { r: 14 })}<div class="nf-t"><div class="nf-k">正在播放</div><div class="nf-t2">${now.ep.title}</div></div>
        <button class="ib sm" data-act="detent" data-arg="1">${ic('play')}</button></div>
      <div class="grp">接下来 ${S.queue.length} 集</div>
      <div class="rows">${S.queue.map((k, i) => `<div class="row">${ic('sort', 'sm')}${cover(epOf(k).show, 48, { r: 12 })}<span class="grow"><span class="t">${epOf(k).ep.title}</span><span class="m">${epOf(k).show.name}<i class="dot"></i>${durText(epOf(k).ep.dur)}</span></span>
        <button class="ib sm" data-act="dequeue" data-arg="${i}">${ic('close', 'sm')}</button></div>`).join('')}</div>
      <div class="sec"><div class="card pad" style="margin:0 20px;display:flex;gap:10px;align-items:center">${ic('info', 'sm')}<span style="font-size:13px;color:var(--t2);flex:1">队列播完后自动停止。拖动 ${ic('sort', 'sm')} 可调整顺序。</span></div></div>`);
  }
  const history = () => listPage('收听历史', `<button class="nb-text" data-act="toast" data-arg="已清除">清除</button>`, ['全部', '今天', '本周'],
    `<div class="stat3" style="padding-top:12px"><div class="st"><b class="num">42<small>集</small></b><span>本月听完</span></div><div class="st"><b class="num">28<small>小时</small></b><span>本月时长</span></div><div class="st"><b class="num">5<small>天</small></b><span>连续收听</span></div></div>
     <div style="height:8px"></div>${groupedRows(HISTORY)}`);
  const favorites = () => listPage('收藏', '', ['全部', '节目', '单集'], groupedRows(FAVS));
  const bookmarks = () => listPage('书签', `<button class="ib" data-act="toast" data-arg="导出">${ic('share')}</button>`, null,
    D.BOOKMARKS.map(b => `<button class="note-card" style="display:block;width:calc(100% - 40px)" data-act="readAt" data-arg="1"><div class="nc-q">${b.q}</div>
      <div class="nc-f">${ic('bookmark', 'sm')}<span>${b.ep} · ${b.at}</span><span class="sp" style="flex:1"></span><span>${b.when}</span></div></button>`).join(''));
  const notes = () => listPage('笔记', `<button class="ib" data-act="toast" data-arg="新建笔记">${ic('plus')}</button>`, ['全部', '本集', '有批注'],
    D.NOTES.map(n => `<div class="note-card"><div class="nc-q">${n.q}</div><div class="nc-zh">${n.zh}</div>${n.my ? `<div class="nc-my">${n.my}</div>` : ''}
      <div class="nc-f">${ic('note', 'sm')}<span>${n.ep} · ${n.at}</span><span style="flex:1"></span><span>${n.when}</span></div></div>`).join(''));
  const vocab = () => listPage('生词本', `<button class="btn xs accent" data-act="toast" data-arg="开始复习">复习</button>`, ['全部', '今天', '已掌握'],
    D.VOCAB.map(v => `<div class="vocab"><div><span class="v-w">${v.w}</span><span class="v-p">${v.p}</span><div class="v-d">${v.d}</div></div>
      <div class="v-n"><span class="badge soft num">${v.n} 次</span><div style="font-size:11px;color:var(--t3);margin-top:4px">${v.due}</div></div></div>`).join(''));
  const downloads = () => listPage('下载', `<button class="ib" data-act="toast" data-arg="刷新">${ic('refresh')}</button>`, null,
    `<div class="card pad" style="margin:0 20px 12px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>已用空间</span><b class="num">1.2 GB / 8 GB</b></div>${prog(0.15, 'thick')}</div>
     ${groupedRows(DOWNLOADS)}`);
  const local = () => listPage('本地文件', `<button class="nb-text" data-act="sheet" data-arg="add">导入</button>`, null,
    `<div class="empty"><div class="ill">${ic('folder', 'xl')}</div><h4>还没有本地音频</h4><p>导入一个文件夹，会递归扫描三层以内的音频文件；文件不上传，也不占离线目录。</p><button class="btn soft sm" data-act="sheet" data-arg="add">导入文件夹</button></div>`);

  /* ---------------- 统计 ---------------- */
  function stats() {
    const top = [[D.SHOWS[0], 0.92], [D.SHOWS[3], 0.74], [D.SHOWS[8], 0.61], [D.SHOWS[1], 0.45], [D.SHOWS[4], 0.3]];
    return navbar('统计与回顾', '') + `<div class="scroll">
      <div class="stat3" style="padding-top:12px"><div class="st"><b class="num">28<small>小时</small></b><span>本月时长</span></div><div class="st"><b class="num">12<small>集</small></b><span>听完</span></div><div class="st"><b class="num">5<small>天</small></b><span>连续</span></div></div>
      <div class="sec"><div class="sec-head"><h3>听最多的节目</h3><span class="sub">全部时间</span></div>
        <div class="bars">${top.map(([s, v]) => `<div class="b-row" style="--c1:${s.c1}"><span class="b-name">${s.name}</span><span class="b-track"><i style="width:${v * 100}%"></i></span><span class="b-val num">${Math.round(v * 9)} 小时</span></div>`).join('')}</div></div>
      <div class="sec"><div class="sec-head"><h3>最近 7 天</h3><span class="sub">点一天看明细</span></div>
        <div class="bars"><div class="days">${D.WEEK.map((d, i) => `<div class="d"><i class="${i === 4 ? 'on' : ''}" style="height:${Math.round(d.v * 70)}px"></i><span>${d.d}</span></div>`).join('')}</div></div></div>
      <div class="sec"><div class="sec-head"><h3>年度回顾</h3><button class="more" data-act="toast" data-arg="2026">2026${ic('chev-r')}</button></div></div>
      <div class="year">${D.YEAR.map(y => `<div class="ycard"><div class="y-m">${y.m}</div><div class="y-b num">${y.v}</div><div class="y-l">${y.l}</div></div>`).join('')}</div>
    </div>`;
  }

  /* ---------------- 设置 ---------------- */
  function settings() {
    if (S.setPane) return settingsPane(S.setPane);
    const q = S.setQ.trim();
    const rows = D.SETTINGS.filter(s => !q || (s.name + s.val).toLowerCase().includes(q.toLowerCase()));
    return navbar('设置', '') + `<div class="scroll">
      <div style="padding:6px 20px 12px"><div class="field">${ic('search')}<input placeholder="搜索设置项" value="${S.setQ}" data-in="setq"></div></div>
      <div class="set-list">${rows.map(s => `<button class="row" data-act="setpane" data-arg="${s.id}"><span class="ic-box">${ic(s.ic)}</span><span class="grow"><span class="t">${s.name}</span></span><span class="trail"><span class="val">${s.val}</span>${ic('chev-r', 'sm')}</span></button>`).join('')}</div>
      <div class="sec"><div class="card pad" style="margin:0 20px;font-size:13px;color:var(--t2);line-height:1.55">播放速度、睡眠定时、译文显示这些高频项，在播放页和阅读页可以直接改，不用进设置。</div></div>
    </div>`;
  }
  function opt(title, sub, right) {
    return `<div class="opt"><div class="o-t"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>${right || ''}</div>`;
  }
  const sw = on => `<span class="sw${on ? ' on' : ''}" data-act="sw"></span>`;
  const radio = on => `<span class="radio${on ? ' on' : ''}"></span>`;
  function settingsPane(id) {
    const meta = D.SETTINGS.find(s => s.id === id) || { name: '' };
    const head = navbar(meta.name, '');
    let body = '';
    if (id === 'play') {
      body = `<div class="set-pane"><div class="sp-note">播放速度也可以在播放页直接改。</div>
        <div class="set-list"><div class="opt"><div class="o-t"><b>播放速度</b><span>0.5× – 3.0×，按节目记住</span></div><div class="o-v num">1.0×${ic('chev-r', 'sm')}</div></div>
        <div class="opt"><div class="o-t"><b>跳过片头</b><span>每集开头自动跳过</span></div><div class="o-v num">30 秒</div></div>
        ${opt('自动播放下一集', '队列播完前先问一次', sw(true))}
        ${opt('蓝牙耳机按键映射', '双击下一集，三击上一集', sw(false))}
        ${opt('静音时自动跳过', '检测到长时间静音就跳过', sw(false))}</div>
        <div class="grp" style="padding-left:2px">睡眠定时</div>
        <div class="set-list">${['关闭', '15 分钟', '30 分钟', '播完本集'].map((t, i) => `<button class="opt" data-act="toast" data-arg="睡眠：${t}"><div class="o-t"><b>${t}</b></div>${radio(i === 0)}</button>`).join('')}</div></div>`;
    } else if (id === 'text') {
      body = `<div class="set-pane"><div class="sp-note">文字稿是这个应用的主角，这里的设置会直接影响阅读体验。</div>
        <div class="set-list">${opt('中文译文', '并排 / 点按显示 / 关闭', `<div class="o-v">并排${ic('chev-r', 'sm')}</div>`)}
        ${opt('英文字体', '衬线更适合长文阅读', `<div class="o-v">衬线${ic('chev-r', 'sm')}</div>`)}
        ${opt('自动滚动', '当前句保持在屏幕上三分之一处', sw(true))}
        ${opt('点词查词', '点单词弹出词卡', sw(true))}
        ${opt('生词高亮', '生词本里的词在文字稿里高亮', sw(true))}</div>
        <div class="grp" style="padding-left:2px">字号</div>
        <div class="set-list" style="padding:4px 14px 14px"><div class="slider"><div class="sl-t"><span>英文字号</span><b class="num">17</b></div>
          <div class="sl-track"><i style="width:40%"></i><u style="left:40%"></u></div><div class="sl-ticks"><span>14</span><span>16</span><span>18</span><span>20</span><span>22</span></div></div></div>
        <div class="grp" style="padding-left:2px">本机转写</div>
        <div class="set-list">${opt('没有文字稿时自动生成', '用本机模型转写，不上传音频', sw(true))}${opt('转写语言', '自动识别', `<div class="o-v">自动${ic('chev-r', 'sm')}</div>`)}</div></div>`;
    } else if (id === 'look') {
      body = `<div class="set-pane"><div class="sp-note">主题只改颜色，不改版式；版式由设计系统统一保证。</div>
        <div class="set-list">${['跟随系统', '浅色', '深色'].map((t, i) => `<button class="opt" data-act="toast" data-arg="外观：${t}"><div class="o-t"><b>${t}</b></div>${radio(i === 0)}</button>`).join('')}</div>
        <div class="grp" style="padding-left:2px">强调色</div>
        <div class="set-list">${opt('跟随封面', '用当前播放封面的主色作为强调色', sw(true))}
        <div class="opt"><div class="o-t"><b>默认强调色</b><span>没有播放内容时使用</span></div><div class="o-v" style="gap:8px"><i style="width:22px;height:22px;border-radius:50%;background:#D9442B;box-shadow:0 0 0 2px var(--s1),0 0 0 3.5px var(--t1)"></i><i style="width:22px;height:22px;border-radius:50%;background:#1D4ED8"></i><i style="width:22px;height:22px;border-radius:50%;background:#0F766E"></i><i style="width:22px;height:22px;border-radius:50%;background:#B45309"></i></div></div></div>
        <div class="grp" style="padding-left:2px">动效</div>
        <div class="set-list">${opt('减少动态效果', '关闭位移与缩放，只保留淡入', sw(false))}</div></div>`;
    } else if (id === 'subs') {
      body = `<div class="set-pane"><div class="sp-note">14 个节目全部走同一条管线：RSS → 词级对齐 → 双语文字稿。</div>
        <div class="set-list">${opt('自动更新', '每天检查一次新单集', sw(true))}${opt('更新频率', '', `<div class="o-v">每天${ic('chev-r', 'sm')}</div>`)}${opt('新单集进入收件箱', '先放收件箱，由你决定入队', sw(true))}</div>
        <div class="grp" style="padding-left:2px">导入与导出</div>
        <div class="set-list"><button class="opt" data-act="sheet" data-arg="add"><div class="o-t"><b>添加订阅</b><span>RSS / 内置源 / OPML</span></div><div class="o-v">${ic('chev-r', 'sm')}</div></button>
        <button class="opt" data-act="toast" data-arg="已导出 OPML"><div class="o-t"><b>导出 OPML</b></div><div class="o-v">${ic('chev-r', 'sm')}</div></button></div></div>`;
    } else if (id === 'dl') {
      body = `<div class="set-pane"><div class="card pad"><div style="display:flex;justify-content:space-between;font-size:13px"><span>已用空间</span><b class="num">1.2 GB / 8 GB</b></div>${prog(0.15, 'thick')}
        <div style="font-size:12px;color:var(--t3);margin-top:8px">2 个单集 · 3 个节目</div></div>
        <div style="height:12px"></div>
        <div class="set-list">${opt('自动下载新单集', '仅在 Wi-Fi 下', sw(false))}${opt('下载音质', '', `<div class="o-v">标准${ic('chev-r', 'sm')}</div>`)}${opt('下载文字稿', '离线也能读', sw(true))}</div>
        <div class="set-list" style="margin-top:12px"><button class="opt" data-act="toast" data-arg="已清理缓存"><div class="o-t"><b style="color:var(--danger)">清理全部下载</b><span>不可撤销</span></div></button></div></div>`;
    } else if (id === 'ai') {
      body = `<div class="set-pane"><div class="sp-note">AI 只在你点「讲解」时调用，文字稿和音频都不会自动上传。</div>
        <div class="set-list">${opt('启用 AI 讲解', '选中句子后可用', sw(true))}${opt('接口', '', `<div class="o-v">已配置${ic('chev-r', 'sm')}</div>`)}${opt('模型', '', `<div class="o-v">自动${ic('chev-r', 'sm')}</div>`)}${opt('讲解语言', '', `<div class="o-v">中文${ic('chev-r', 'sm')}</div>`)}</div></div>`;
    } else if (id === 'plug') {
      body = `<div class="set-pane"><div class="set-list">${[['本地音频转写', '已启用', true], ['字幕悬浮窗', '已启用', true], ['朗读', '已启用', true]].map(p => opt(p[0], p[1], sw(p[2]))).join('')}</div>
        <div class="sec"><div class="card pad" style="margin:0 20px;font-size:13px;color:var(--t2);line-height:1.55">插件只能通过宿主授权的接口访问数据，拿不到原始存储句柄和密钥。</div></div></div>`;
    } else if (id === 'data') {
      body = `<div class="set-pane"><div class="set-list">${opt('自动备份', '每天备份到本机', sw(true))}${opt('同步', '换设备时合并播放位置', sw(false))}</div>
        <div class="grp" style="padding-left:2px">导入与导出</div>
        <div class="set-list"><button class="opt" data-act="toast" data-arg="已导出"><div class="o-t"><b>导出全部数据</b><span>订阅、队列、笔记、生词</span></div><div class="o-v">${ic('chev-r', 'sm')}</div></button>
        <button class="opt" data-act="toast" data-arg="选择文件"><div class="o-t"><b>导入数据</b></div><div class="o-v">${ic('chev-r', 'sm')}</div></button></div>
        <div class="set-list" style="margin-top:12px"><button class="opt" data-act="toast" data-arg="已清空缓存"><div class="o-t"><b style="color:var(--danger)">清除缓存</b><span>文字稿索引与图片缓存</span></div></button></div></div>`;
    } else {
      body = `<div class="set-pane"><div class="card pad" style="margin:0 20px;text-align:center"><div style="font-size:18px;font-weight:700">MyTranscript</div><div style="font-size:13px;color:var(--t2);margin-top:4px">版本 1.2.0 · 构建 20261205</div></div>
        <div style="height:12px"></div>
        <div class="set-list">${opt('开源许可', '', `<div class="o-v">${ic('chev-r', 'sm')}</div>`)}${opt('隐私说明', '数据都留在本机', `<div class="o-v">${ic('chev-r', 'sm')}</div>`)}${opt('问题反馈', '', `<div class="o-v">${ic('chev-r', 'sm')}</div>`)}</div></div>`;
    }
    return head + `<div class="scroll">${body}</div>`;
  }

  /* ---------------- 电台（一级，与播客同级） ---------------- */
  const CATS = [['all', '全部'], ['fav', '收藏'], ['news', '新闻'], ['music', '音乐'], ['talk', '谈话']];
  const stLogo = (s, size, fs) => `<span class="st-logo" style="--c1:${s.c1};--c2:${s.c2}${size ? `;width:${size}px;height:${size}px` : ''}${fs ? `;font-size:${fs}px` : ''}">${s.mono}</span>`;
  function radioPage() {
    const actions = `<button class="ib" data-act="nav" data-arg="search">${ic('search')}</button>
      <button class="ib" data-act="sheet" data-arg="addStation">${ic('plus')}</button>`;
    let list = D.STATIONS.slice();
    if (S.radioChip === 'fav') list = list.filter(s => s.fav);
    else if (S.radioChip !== 'all') list = list.filter(s => s.cat === S.radioChip);
    const on = curStation();
    const live = on || D.STATIONS[0];
    const lpr = nowProgram(live);
    return topBig('电台', `${D.STATIONS.length} 个台 · ${D.STATIONS.filter(s => s.fav).length} 个收藏`, actions) + `<div class="scroll">
      <div class="sec" style="margin-top:6px"><div class="sec-head"><h2>正在直播</h2><span class="sub">点一下就听，不用选集</span></div></div>
      <div class="hscroll"><div class="lv-card" style="--c1:${live.c1};--c2:${live.c2}" data-act="playStation" data-arg="${live.id}">
        <div class="lvc-top">${stLogo(live, 64, 18)}<div class="lvc-t"><div class="lvc-k"><i class="live-dot"></i>直播中 · ${live.city}</div>
          <div class="lvc-n">${lpr.name}</div><div class="lvc-s">${live.name}</div></div></div>
        <div class="lvc-bar"><i style="width:${Math.round(((NOW_MIN - lpr.start) / Math.max(1, lpr.end - lpr.start)) * 100)}%"></i></div>
        <div class="lvc-foot"><span class="num">${lpr.t} – ${clock(lpr.end)}</span>
          <span class="btn xs primary">${ic(on ? 'pause' : 'play', 'sm')}${on ? '正在听' : '收听'}</span></div>
      </div></div>
      <div class="sec"><div class="sec-head"><h2>我的电台</h2><button class="more" data-act="sheet" data-arg="addStation">添加${ic('chev-r')}</button></div></div>
      <div class="chips">${CATS.map(c => `<button class="chip${S.radioChip === c[0] ? ' on' : ''}" data-act="radiochip" data-arg="${c[0]}">${c[1]}</button>`).join('')}</div>
      <div style="height:12px"></div>
      <div class="rows">${list.map(s => {
        const pr = nowProgram(s), playing = S.radio === s.id;
        return `<div class="station${playing ? ' on' : ''}">
          <button class="st-main" data-act="playStation" data-arg="${s.id}">${stLogo(s, 52)}
            <span class="st-t"><span class="st-n">${s.name}${s.fav ? `<span class="st-fav">${ic('star', 'sm')}</span>` : ''}</span>
              <span class="st-s">${playing ? `<i class="live-dot"></i>` : ''}${pr.name}</span>
              <span class="st-f">${s.city} · ${s.freq}</span></span></button>
          <button class="ib sm" data-act="openStation" data-arg="${s.id}" aria-label="节目单">${ic('chev-r', 'sm')}</button>
        </div>`;
      }).join('')}</div>
      <div class="sec"><div class="card pad" style="margin:0 20px;font-size:13px;color:var(--t2);line-height:1.55">电台是直播：没有进度条，也不能跳到某一集。播放时把播放页向上推就是今天的节目单。</div></div>
    </div>`;
  }
  function stationPage(id) {
    const s = station(id), pr = nowProgram(s), playing = S.radio === s.id;
    const list = schedOf(s);
    return navbar('', `<button class="ib" data-act="radiofav" data-arg="${s.id}">${ic('star')}</button>
      <button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>`) + `<div class="scroll">
      <div class="st-hero" style="--c1:${s.c1};--c2:${s.c2}">${stLogo(s, 96, 26)}
        <h2>${s.name}</h2><div class="sh-m">${s.city} · ${s.freq}</div>
        <div class="sh-d">${s.desc}</div>
        <div class="sh-a"><button class="btn primary" data-act="playStation" data-arg="${s.id}">${ic(playing ? 'pause' : 'play', 'sm')}${playing ? '正在听' : '收听直播'}</button>
          <button class="btn soft" data-act="radiofav" data-arg="${s.id}">${ic('star', 'sm')}${s.fav ? '已收藏' : '收藏'}</button></div></div>
      <div class="sec"><div class="sec-head"><h3>今天节目单</h3><span class="sub">${s.city}时间</span></div>
        <div class="ep-sec">${list.map(x => {
          const on = x.start === pr.start, past = x.end <= NOW_MIN;
          return `<div class="lv-row${on ? ' on' : ''}${past ? ' past' : ''}"><span class="lv-t num">${x.t}</span>
            <span class="lv-b"><span class="lv-name">${x.name}</span>${on ? `<span class="lv-live"><i class="live-dot"></i>正在播出</span>` : ''}</span>
            ${on ? `<span class="lv-eq"><i></i><i></i><i></i></span>` : ''}</div>`;
        }).join('')}</div></div>
      <div class="sec"><div class="card pad" style="margin:0 20px;font-size:13px;color:var(--t2);line-height:1.55">节目单只读：电台是直播流，不能回放已播出的节目。</div></div>
    </div>`;
  }
  const modes = () => navbar('收听模式', '') + `<div class="scroll"><div style="height:12px"></div>
    ${D.MODES.map(m => `<button class="mode${m.on ? ' on' : ''}" data-act="mode" data-arg="${m.id}"><span class="m-ic">${ic(m.ic)}</span>
      <span class="m-b"><span class="m-n">${m.name}</span><span class="m-d">${m.desc}</span><span class="m-p">${m.tags.map(t => `<span>${t}</span>`).join('')}</span></span>${radio(m.on)}</button>`).join('')}
    <div class="sec"><div class="card pad" style="margin:0 20px;font-size:13px;color:var(--t2);line-height:1.55">模式只是把一组设置打包：切换时会改上面列出的三项，随时可以再单独改。</div></div></div>`;

  /* ---------------- 播放器：档位 1（直播态） ---------------- */
  function playerLive() {
    const s = curStation(), pr = nowProgram(s), nx = nextProgram(s);
    const left = Math.max(0, pr.end - NOW_MIN);
    const sec = [['sched', 'i-queue', '节目单'], ['sleep', 'i-sleep', S.playing.sleep || '睡眠'], ['fav', 'i-star', '收藏'],
      ['share', 'i-share', '分享'], ['vol', 'i-volume', '音量']];
    return `<div class="pv pv-cover pv-live${S.detent === 1 ? ' d1' : ''}" data-flip="pv:cover" style="--c1:${s.c1};--c2:${s.c2}">
      <div class="pv-glow"></div>
      <div class="pv-grab" data-drag>
        <button class="ib" data-act="detent" data-arg="0">${ic('chev-d')}</button>
        <div class="pv-now"><i class="live-dot"></i>直播中 · ${s.city}</div>
        <button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>
      </div>
      <div class="pv-art" data-drag><div class="lv-art"><span class="lv-ring"></span><span class="lv-ring r2"></span>
        <span class="st-logo" style="--c1:${s.c1};--c2:${s.c2}">${s.mono}</span></div></div>
      <div class="pv-meta"><h2>${pr.name}</h2>
        <button class="pv-show" data-act="openStation" data-arg="${s.id}">${s.name} · ${s.freq}${ic('chev-r', 'sm')}</button></div>
      <div class="lv-prog"><div class="lv-bar"><i style="width:${Math.round(((NOW_MIN - pr.start) / Math.max(1, pr.end - pr.start)) * 100)}%"></i></div>
        <div class="lv-times"><span class="num">${pr.t}</span><span>还有 ${left} 分钟</span><span class="num">${clock(pr.end)}</span></div></div>
      <div class="pv-ctl">
        <button class="ctl" data-act="livePrev">${ic('prev')}</button>
        <button class="ctl main" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button>
        <button class="ctl" data-act="liveNext">${ic('next')}</button>
      </div>
      <div class="lv-next">${nx ? `<span class="lv-k">接下来</span><span class="lv-n">${nx.t} ${nx.name}</span>` : `<span class="lv-k">接下来</span><span class="lv-n">节目表已结束</span>`}</div>
      <div class="pv-sec"><div class="chips">${sec.map(x => `<button class="chip" data-act="liveSheet" data-arg="${x[0]}">${ic(x[1])}<span>${x[2]}</span></button>`).join('')}</div></div>
      <div class="pv-foot"></div>
    </div>`;
  }
  /* ---------------- 播放器：档位 1 ---------------- */
  function playerCover() {
    const { show: sh, ep } = curEp();
    const p = S.playing.t / ep.dur;
    const ci = sentIdx();
    const chap = D.CHAPTERS.slice().reverse().find(c => S.playing.t >= c.t) || D.CHAPTERS[0];
    const sec = [['speed', 'i-speed', S.playing.speed + '×'], ['sleep', 'i-sleep', S.playing.sleep || '睡眠'], ['chapter', 'i-chapter', '章节'],
      ['queue', 'i-queue', '队列'], ['trans', 'i-translate', '译文'], ['download', 'i-download', '下载'], ['share', 'i-share', '分享'], ['star', 'i-star', '收藏']];
    return `<div class="pv pv-cover${S.detent === 1 ? ' d1' : ''}" data-flip="pv:cover" style="--c1:${sh.c1};--c2:${sh.c2}">
      <div class="pv-glow"></div>
      <div class="pv-grab" data-drag>
        <button class="ib" data-act="detent" data-arg="0">${ic('chev-d')}</button>
        <div class="pv-now">正在播放${chap ? ` · <em>${chap.name}</em>` : ''}</div>
        <button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>
      </div>
      <div class="pv-art" data-drag>${cover(sh, 0, { r: 26, fs: 84 })}</div>
      <div class="pv-meta"><h2>${ep.title}</h2>
        <button class="pv-show" data-act="openPod" data-arg="${sh.id}">${sh.name}${ic('chev-r', 'sm')}</button></div>
      <div class="pv-seek">
        <div class="seek-hit" data-seek><div class="seek-track">
          <div class="buf" style="width:${Math.min(100, p * 100 + 14)}%"></div>
          <div class="fill" data-live="fill" style="width:${p * 100}%"></div>
          ${D.CHAPTERS.slice(1).map(c => `<span class="tick" style="left:${(c.t / ep.dur) * 100}%"></span>`).join('')}
          <span class="knob" data-live="knob" style="left:${p * 100}%"></span></div></div>
        <div class="seek-bubble" data-live="bubble"><span class="num" data-live="btime">${fmt(S.playing.t)}</span><b data-live="btext">${D.TRANSCRIPT[ci].zh}</b></div>
        <div class="seek-times"><span class="num" data-live="cur">${fmt(S.playing.t)}</span><span class="num">−${fmt(ep.dur - S.playing.t)}</span></div>
      </div>
      <div class="pv-ctl">
        <button class="ctl" data-act="toast" data-arg="上一集">${ic('prev')}</button>
        <button class="ctl skip" data-act="skip" data-arg="-15"><svg class="ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><path d="M12 2.8a9.2 9.2 0 0 0-6.5 2.7"/></svg><span class="num">15</span></button>
        <button class="ctl main" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button>
        <button class="ctl skip" data-act="skip" data-arg="30"><svg class="ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><path d="M12 21.2a9.2 9.2 0 0 0 6.5-2.7"/></svg><span class="num">30</span></button>
        <button class="ctl" data-act="toast" data-arg="下一集">${ic('next')}</button>
      </div>
      <div class="pv-sec"><div class="chips">${sec.map(s => `<button class="chip${s[0] === 'star' && S.playing.fav ? ' on' : ''}" data-act="sheet" data-arg="${s[0]}">${ic(s[1])}<span>${s[2]}</span></button>`).join('')}</div></div>
      <div class="pv-foot"></div>
    </div>`;
  }

  /* ---------------- 播放器：档位 2（阅读） ---------------- */
  function words(en, i) {
    return en.split(' ').map(tok => {
      const m = tok.match(/^([^A-Za-z']*)([A-Za-z']+)([^A-Za-z']*)$/);
      if (!m) return tok;
      const key = m[2].toLowerCase();
      const on = S.word && S.word.w === key && S.word.i === i;
      return m[1] + `<span class="w${HL.has(key) ? ' hl' : ''}${on ? ' on' : ''}" data-act="word" data-arg="${key}|${i}">${m[2]}</span>` + m[3];
    }).join(' ');
  }
  function readerPanel() {
    const ci = sentIdx();
    if (S.rtab === 'text') {
      return D.TRANSCRIPT.map((s, i) => {
        const cls = i === ci ? 'cur' : (i < ci ? (i === ci - 1 ? 'near past' : 'past') : (i === ci + 1 ? 'near fut' : 'fut'));
        const zhCls = S.zh === 'off' ? ' hide-zh' : (S.zh === 'tap' ? ' tap-zh' : '');
        return `<div class="sent ${cls}${zhCls}" data-act="sent" data-arg="${i}"><span class="ts num">${fmt(s.t)}</span>
          <p class="en">${words(s.en, i)}</p><p class="zh">${s.zh}</p></div>`;
      }).join('');
    }
    if (S.rtab === 'notes') {
      return `<div class="panel">${D.NOTES.map(n => `<div class="p-item"><span class="p-ic">${ic('note', 'sm')}</span><span class="p-b"><span class="p-t">${n.q}</span>
        ${n.my ? `<span class="p-s">${n.my}</span>` : ''}<span class="p-d">${n.at} · ${n.when}</span></span></div>`).join('')}
        <button class="btn soft block" style="margin-top:12px" data-act="sheet" data-arg="ai">${ic('spark', 'sm')}对当前句做讲解</button></div>`;
    }
    if (S.rtab === 'marks') {
      return `<div class="panel">${D.BOOKMARKS.map(b => `<button class="p-item" style="width:100%" data-act="seek" data-arg="${b.at}"><span class="p-ic">${ic('bookmark', 'sm')}</span><span class="p-b"><span class="p-t">${b.q}</span><span class="p-d">${b.at} · ${b.when}</span></span></button>`).join('')}</div>`;
    }
    if (S.rtab === 'vocab') {
      return `<div class="panel">${D.VOCAB.map(v => `<div class="p-item"><span class="p-ic">${ic('book', 'sm')}</span><span class="p-b"><span class="p-t">${v.w} <span style="font-weight:400;color:var(--t3);font-family:var(--serif)">${v.p}</span></span><span class="p-s">${v.d}</span><span class="p-d">本集出现 ${v.n} 次 · 复习 ${v.due}</span></span></div>`).join('')}</div>`;
    }
    return `<div class="panel">${D.CHAPTERS.map((c, i) => `<button class="p-item" style="width:100%" data-act="seek" data-arg="${c.t}"><span class="p-ic num" style="font-size:12px;font-weight:700">${i + 1}</span><span class="p-b"><span class="p-t">${c.name}</span><span class="p-d num">${fmt(c.t)}</span></span></button>`).join('')}</div>`;
  }
  /* ---------------- 阅读页：档位 2（直播态 = 节目单） ---------------- */
  function readerLive() {
    const s = curStation(), pr = nowProgram(s);
    const list = schedOf(s);
    return `<div class="pv pv-read${S.detent === 2 ? ' d2' : ''}" data-flip="pv:read" style="--c1:${s.c1};--c2:${s.c2}">
      <div class="rd-top" data-drag>
        <button class="ib" data-act="detent" data-arg="1">${ic('chev-d')}</button>
        <div class="rd-t">${s.name}</div>
        <button class="ib" data-act="liveSheet" data-arg="fav">${ic('star')}</button>
        <button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>
      </div>
      <div class="rd-tabs"><div class="seg full">
        <button class="on">节目单</button><button data-act="liveSheet" data-arg="favs">收藏的台</button></div></div>
      <div class="rd-scroll" id="rdScroll"><div class="panel">
        <div class="lv-day">今天 · ${s.city}时间</div>
        ${list.map(x => {
          const on = x.start === pr.start, past = x.end <= NOW_MIN;
          return `<div class="lv-row${on ? ' on' : ''}${past ? ' past' : ''}"><span class="lv-t num">${x.t}</span>
            <span class="lv-b"><span class="lv-name">${x.name}</span>${on ? `<span class="lv-live"><i class="live-dot"></i>正在播出 · 还有 ${pr.end - NOW_MIN} 分钟</span>` : ''}</span>
            ${on ? `<span class="lv-eq"><i></i><i></i><i></i></span>` : ''}</div>`;
        }).join('')}
      </div></div>
      <div class="rd-bar"><span class="rb-live"><i class="live-dot"></i>直播</span>
        <span class="rb-time">${pr.name}</span>
        <span class="sp"></span>
        <button class="ctl main" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button>
        <span class="sp"></span>
        <button class="ib sm" data-act="detent" data-arg="1">${ic('slide')}</button>
      </div>
    </div>`;
  }
  function reader() {
    const { show: sh, ep } = curEp();
    const p = S.playing.t / ep.dur;
    const tabs = [['text', '文字稿'], ['notes', '笔记'], ['marks', '书签'], ['vocab', '生词'], ['series', '章节']];
    return `<div class="pv pv-read${S.detent === 2 ? ' d2' : ''}" data-flip="pv:read" style="--c1:${sh.c1};--c2:${sh.c2}">
      <div class="rd-top" data-drag>
        <button class="ib" data-act="detent" data-arg="1">${ic('chev-d')}</button>
        <div class="rd-t">${ep.title}</div>
        <button class="ib" data-act="sheet" data-arg="find">${ic('search')}</button>
        <button class="ib" data-act="sheet" data-arg="type">${ic('aa')}</button>
        <button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button>
      </div>
      <div class="rd-tabs"><div class="seg full">${tabs.map(t => `<button class="${S.rtab === t[0] ? 'on' : ''}" data-act="rtab" data-arg="${t[0]}">${t[1]}</button>`).join('')}</div></div>
      <div class="rd-scroll" id="rdScroll">${readerPanel()}</div>
      <div class="rd-bar"><div class="rb-line"><i data-live="fill2" style="width:${p * 100}%"></i></div>
        <span class="rb-time num" data-live="cur2">${fmt(S.playing.t)}</span>
        <button class="ctl" data-act="skip" data-arg="-15">${ic('rotate')}</button>
        <button class="ctl main" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button>
        <button class="ctl" data-act="skip" data-arg="30">${ic('rotate')}</button>
        <span class="sp"></span>
        <button class="ib sm" data-act="detent" data-arg="1">${ic('slide')}</button>
      </div>
    </div>`;
  }

  /* ---------------- 浮层 Sheet ---------------- */
  function sheetBody() {
    const ci = sentIdx();
    if (S.sheet === 'word' && S.word) {
      const w = S.word.w, i = S.word.i;
      const d = D.DICT[w];
      const count = D.TRANSCRIPT.filter(s => s.en.toLowerCase().includes(w)).length;
      const exs = D.TRANSCRIPT.map((s, k) => ({ s, k })).filter(x => x.s.en.toLowerCase().includes(w)).slice(0, 3);
      return `<div class="sheet wordcard"><div class="grab"></div>
        <div class="sh-head"><h3 style="font-size:0;height:0"></h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body">
          <div class="wc-top"><div><div class="wc-w">${w}</div>${d ? `<div class="wc-p">${d[0]}</div>` : ''}<span class="wc-pos">${d ? d[1] : (D.STOP.has(w) ? '功能词' : '未收录')}</span></div>
            <button class="ib soft sm wc-say" data-act="toast" data-arg="朗读 ${w}">${ic('volume')}</button></div>
          ${d ? `<div class="wc-def">${d[2].map((x, k) => `<div><i>${k + 1}</i><span>${x}</span></div>`).join('')}</div>`
          : `<div class="wc-def"><div style="color:var(--t2);font-size:14px">${D.STOP.has(w) ? '功能词：只起语法作用，一般不单独记。' : '离线词库未收录这个词，可以用 AI 讲解。'}</div></div>`}
          <div class="wc-sec"><div class="wc-k">本集出现 ${count} 次</div>
            ${exs.map(x => `<button class="wc-ex" data-act="readAt" data-arg="${x.k}"><div class="e-en">${x.s.en.replace(new RegExp('(' + w + ')', 'i'), '<mark>$1</mark>')}</div><div class="e-zh">${x.s.zh}</div></button>`).join('')}</div>
          <div class="wc-act"><button class="btn soft sm" data-act="toast" data-arg="已加入生词本">${ic('plus', 'sm')}生词本</button>
            <button class="btn soft sm" data-act="toast" data-arg="已高亮">${ic('highlight', 'sm')}高亮</button>
            <button class="btn primary sm" data-act="sheet" data-arg="ai">${ic('spark', 'sm')}讲解</button></div>
        </div></div>`;
    }
    if (S.sheet === 'ai') {
      const s = D.TRANSCRIPT[S.word ? S.word.i : ci];
      const kws = [...new Set(s.en.toLowerCase().match(/[a-z']+/g).filter(x => D.DICT[x]))].slice(0, 6);
      return `<div class="sheet ai"><div class="grab"></div>
        <div class="sh-head"><h3>${ic('spark', 'sm')}AI 讲解</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body"><div class="ai-q">${s.en}</div>
          <div class="ai-card"><div class="ai-k">${ic('translate')}译文<button class="ai-save" data-act="toast" data-arg="已存为笔记">${ic('note', 'sm')}存为笔记</button></div><div class="ai-v">${s.zh}</div></div>
          ${NOTES_ON[D.TRANSCRIPT.indexOf(s)] ? `<div class="ai-card"><div class="ai-k">${ic('info')}为什么这么写</div><div class="ai-v">${NOTES_ON[D.TRANSCRIPT.indexOf(s)]}</div></div>` : ''}
          <div class="ai-card"><div class="ai-k">${ic('book')}重点词</div><div class="kw">${kws.map(k => `<span><b>${k}</b>${D.DICT[k][2][0]}</span>`).join('')}</div></div>
          <div class="ai-presets">${['讲解这句', '翻译', '用简单英语重写', '语法'].map(t => `<button class="chip" data-act="toast" data-arg="已发送：${t}">${t}</button>`).join('')}</div>
          <div class="ai-input"><div class="field">${ic('spark', 'sm')}<input placeholder="继续问这句…"></div><button class="ib soft" data-act="toast" data-arg="已发送">${ic('chev-r')}</button></div>
        </div></div>`;
    }
    if (S.sheet === 'chapter') {
      const ci2 = D.CHAPTERS.slice().reverse().find(c => S.playing.t >= c.t) || D.CHAPTERS[0];
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>章节</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list">${D.CHAPTERS.map((c, i) => `<button class="row" data-act="seek" data-arg="${c.t}"><span class="c-i num" style="width:22px;font-size:12px;font-weight:700;color:var(--t3)">${i + 1}</span>
          <span class="grow"><span class="t${c === ci2 ? ' one' : ' one'}" style="font-weight:${c === ci2 ? 650 : 500};color:${c === ci2 ? 'var(--accent)' : 'var(--t1)'}">${c.name}</span></span><span class="trail num" style="font-size:12px">${fmt(c.t)}</span></button>`).join('')}</div></div>`;
    }
    if (S.sheet === 'queue') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>播放队列</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list"><div class="row" style="box-shadow:none">${cover(curEp().show, 44, { r: 12 })}<span class="grow"><span class="t one">${curEp().ep.title}</span><span class="m">正在播放</span></span></div>
        ${S.queue.map((k, i) => `<div class="row">${ic('sort', 'sm')}${cover(epOf(k).show, 44, { r: 12 })}<span class="grow"><span class="t one">${epOf(k).ep.title}</span><span class="m">${epOf(k).show.name}</span></span>
          <button class="ib sm" data-act="dequeue" data-arg="${i}">${ic('close', 'sm')}</button></div>`).join('')}</div></div>`;
    }
    if (S.sheet === 'speed') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>播放速度</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body"><div class="speed-grid">${[0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map(v => `<button class="${S.playing.speed === v ? 'on' : ''}" data-act="speed" data-arg="${v}">${v}×</button>`).join('')}</div>
          <div class="opt"><div class="o-t"><b>按节目记住速度</b></div>${sw(true)}</div></div></div>`;
    }
    if (S.sheet === 'sleep') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>睡眠定时</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list">${['关闭', '15 分钟', '30 分钟', '60 分钟', '播完本集'].map((t, i) => `<button class="row" data-act="sleep" data-arg="${t}"><span class="grow"><span class="t one" style="font-weight:500">${t}</span></span>${radio(i === 0)}</button>`).join('')}
          <div class="opt"><div class="o-t"><b>停止前渐弱音量</b><span>最后 60 秒慢慢变小</span></div>${sw(true)}</div></div></div>`;
    }
    if (S.sheet === 'trans') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>译文显示</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list">${[['both', '并排显示', '英文在上，中文在下'], ['tap', '点按显示', '点一下句子才出译文'], ['off', '关闭', '只读英文']].map(t => `<button class="row" data-act="zh" data-arg="${t[0]}"><span class="grow"><span class="t one" style="font-weight:500">${t[1]}</span><span class="m">${t[2]}</span></span>${radio(S.zh === t[0])}</button>`).join('')}</div></div>`;
    }
    if (S.sheet === 'type') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>排版</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body"><div class="slider" style="padding-top:4px"><div class="sl-t"><span>英文字号</span><b class="num">17</b></div>
          <div class="sl-track"><i style="width:40%"></i><u style="left:40%"></u></div><div class="sl-ticks"><span>14</span><span>16</span><span>18</span><span>20</span><span>22</span></div></div>
          <div class="opt"><div class="o-t"><b>英文字体</b></div><div class="seg"><button class="on">衬线</button><button>无衬线</button></div></div>
          <div class="opt"><div class="o-t"><b>行距</b></div><div class="seg"><button>紧</button><button class="on">标准</button><button>松</button></div></div>
          <div class="opt"><div class="o-t"><b>当前句放大</b><span>读到的那一句放大并加竖条</span></div>${sw(true)}</div></div></div>`;
    }
    if (S.sheet === 'find') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>页内查找</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body"><div class="field focus">${ic('search')}<input placeholder="在本集文字稿里找…" autofocus></div>
          <div class="sheet-list" style="margin-top:8px">${D.TRANSCRIPT.filter(s => /stairwell/i.test(s.en)).map(s => `<button class="row" data-act="readAt" data-arg="${D.TRANSCRIPT.indexOf(s)}"><span class="grow"><span class="t one" style="font-weight:500;font-family:var(--serif)">${s.en.replace(/stairwell/i, '<span class="hit">$&</span>')}</span><span class="m num">${fmt(s.t)}</span></span></button>`).join('')}</div></div></div>`;
    }
    if (S.sheet === 'add') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>添加订阅</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body"><div class="field">${ic('link')}<input placeholder="粘贴 RSS 地址"></div>
          <div class="sheet-list" style="margin-top:8px">
            <button class="row" data-act="toast" data-arg="已导入 14 个内置源"><span class="lead">${ic('spark')}</span><span class="grow"><span class="t one" style="font-weight:500">导入内置精选源</span><span class="m">14 个已做好双语文字稿的节目</span></span></button>
            <button class="row" data-act="toast" data-arg="选择 OPML 文件"><span class="lead">${ic('folder')}</span><span class="grow"><span class="t one" style="font-weight:500">从 OPML 导入</span><span class="m">从其他播客应用迁移订阅</span></span></button>
            <button class="row" data-act="toast" data-arg="已导出 OPML"><span class="lead">${ic('share')}</span><span class="grow"><span class="t one" style="font-weight:500">导出 OPML</span></span></button>
          </div></div></div>`;
    }
    if (S.sheet === 'addStation') {
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>添加电台</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body"><div class="field">${ic('search')}<input placeholder="搜索电台名、城市或频率"></div>
          <div class="sheet-list" style="margin-top:8px">
            <button class="row" data-act="toast" data-arg="按城市浏览"><span class="lead">${ic('compass')}</span><span class="grow"><span class="t one" style="font-weight:500">按城市浏览</span><span class="m">伦敦 · 纽约 · 巴黎 · 东京 · 悉尼</span></span></button>
            <button class="row" data-act="toast" data-arg="粘贴直播流地址"><span class="lead">${ic('link')}</span><span class="grow"><span class="t one" style="font-weight:500">粘贴直播流地址</span><span class="m">m3u8 / Icecast / Shoutcast</span></span></button>
            <button class="row" data-act="toast" data-arg="从 OPML 导入电台"><span class="lead">${ic('folder')}</span><span class="grow"><span class="t one" style="font-weight:500">从 OPML 导入</span><span class="m">从其他播放器迁移电台列表</span></span></button>
          </div></div></div>`;
    }
    if (S.sheet === 'sched') {
      const s = curStation() || station(S.arg) || D.STATIONS[0];
      const pr = nowProgram(s);
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>${s.name} · 节目单</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list">${schedOf(s).map(x => {
          const on = x.start === pr.start, past = x.end <= NOW_MIN;
          return `<div class="lv-row${on ? ' on' : ''}${past ? ' past' : ''}"><span class="lv-t num">${x.t}</span>
            <span class="lv-b"><span class="lv-name">${x.name}</span>${on ? `<span class="lv-live"><i class="live-dot"></i>正在播出</span>` : ''}</span></div>`;
        }).join('')}</div></div>`;
    }
    if (S.sheet === 'favs') {
      const favs = D.STATIONS.filter(s => s.fav);
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>收藏的台</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list">${favs.length ? favs.map(s => `<button class="row" data-act="playStation" data-arg="${s.id}">${stLogo(s, 44, 13)}
          <span class="grow"><span class="t one">${s.name}</span><span class="m">${nowProgram(s).name}<i class="dot"></i>${s.city}</span></span>
          <span class="trail">${S.radio === s.id ? `<i class="live-dot"></i>` : ic('play', 'sm')}</span></button>`).join('')
          : `<div class="empty"><div class="ill">${ic('star', 'xl')}</div><h4>还没有收藏的台</h4><p>在电台详情页点收藏，就会出现在这里。</p></div>`}</div></div>`;
    }
    if (S.sheet === 'more') {
      if (isLive()) {
        const s = curStation();
        const acts = [['share', '分享电台', 'i-share'], ['star', s.fav ? '取消收藏' : '收藏', 'i-star'], ['sched', '节目单', 'i-queue'], ['sleep', '睡眠定时', 'i-sleep'], ['info', '电台信息', 'i-info']];
        return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>${s.name}</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
          <div class="sh-body sheet-list">${acts.map(a => `<button class="row" data-act="liveSheet" data-arg="${a[0]}"><span class="lead">${ic(a[2])}</span><span class="grow"><span class="t one" style="font-weight:500">${a[1]}</span></span></button>`).join('')}</div></div>`;
      }
      const acts = [['share', '分享', 'i-share'], ['download', '下载', 'i-download'], ['star', S.playing.fav ? '取消收藏' : '收藏', 'i-star'], ['check', '标记已听', 'i-check'],
        ['queue', '加入队列', 'i-queue'], ['slide', '查看单集', 'i-slide'], ['info', '节目信息', 'i-info']];
      return `<div class="sheet"><div class="grab"></div><div class="sh-head"><h3>更多</h3><button class="ib sm" data-act="sheet" data-arg="">${ic('close', 'sm')}</button></div>
        <div class="sh-body sheet-list">${acts.map(a => `<button class="row" data-act="toast" data-arg="${a[1]}"><span class="lead">${ic(a[2])}</span><span class="grow"><span class="t one" style="font-weight:500">${a[1]}</span></span></button>`).join('')}</div></div>`;
    }
    return '';
  }
  function sheetHost() {
    if (!S.sheet) return '';
    return `<div class="sheet-host on"><div class="scrim" data-act="sheet" data-arg=""></div>${sheetBody()}</div>`;
  }
  function seltools() {
    if (!S.sel) return '';
    const acts = [['copy', '复制'], ['translate', '翻译'], ['spark', '讲解'], ['note', '笔记'], ['bookmark', '书签'], ['highlight', '高亮']];
    return `<div class="seltools" style="top:300px">${acts.map(a => `<button data-act="selact" data-arg="${a[1]}">${ic(a[0], 'sm')}${a[1]}</button>`).join('')}</div>`;
  }

  /* ---------------- 屏幕合成 ---------------- */
  function screenBody() {
    switch (S.route) {
      case 'home': return home();
      case 'library': return library();
      case 'discover': return discover();
      case 'me': return me();
      case 'search': return search();
      case 'podcast': return podcast(S.arg || 'hwmym');
      case 'episode': return episode(S.arg || 'hwmym:0');
      case 'inbox': return inbox();
      case 'queue': return queue();
      case 'history': return history();
      case 'favorites': return favorites();
      case 'bookmarks': return bookmarks();
      case 'notes': return notes();
      case 'vocab': return vocab();
      case 'downloads': return downloads();
      case 'local': return local();
      case 'stats': return stats();
      case 'radio': return radioPage();
      case 'station': return stationPage(S.arg);
      case 'modes': return modes();
      case 'settings': return settings();
      default: return home();
    }
  }
  function renderPhone() {
    const isNav = ['home', 'library', 'radio', 'discover', 'me'].includes(S.route);
    const live = isLive();
    const sh = live ? curStation() : curEp().show;
    const size = S.device === 'small' ? { w: 360, h: 640 } : { w: 390, h: 844 };
    return `<div class="screen${S.device === 'small' ? ' small' : ''}${S.scrolled ? ' scrolled' : ''}${S.detent === 0 && !S.homeEmpty ? ' has-mini' : ''}" data-theme="${S.theme}"
      style="--sw:${size.w}px;--sh:${size.h}px;--accent:${accentOf(S)};--c1:${sh.c1}">
      ${statusbar()}
      <div class="body">${screenBody()}</div>
      ${isNav ? `<div class="bottom">${S.detent === 0 && !S.homeEmpty ? minibar() : ''}${bottomNav()}</div>`
        : (S.detent === 0 && !S.homeEmpty ? `<div class="bottom nonav">${minibar()}</div>` : '')}
      ${live ? playerLive() : playerCover()}${live ? readerLive() : reader()}
      ${seltools()}${sheetHost()}
      ${S.toast ? `<div class="toast"><span>${S.toast}</span></div>` : ''}
      <div class="gesture"></div>
    </div>`;
  }

  /* ---------------- 横屏 / 平板 ---------------- */
  function renderLand() {
    const { show: sh, ep } = curEp();
    const p = S.playing.t / ep.dur, ci = sentIdx();
    return `<div class="screen land" data-theme="${S.theme}" style="--accent:${accentOf(S)};--c1:${sh.c1};--c2:${sh.c2}">
      <div class="land-left"><div class="pv-glow"></div>
        <div class="ll-top">${cover(sh, 104, { r: 20 })}<div class="lt"><b>${ep.title}</b><span>${sh.name}</span></div>
          <button class="ib sm" data-act="sheet" data-arg="more">${ic('more')}</button></div>
        <div class="pv-seek"><div class="seek-hit" data-seek><div class="seek-track"><div class="buf" style="width:${p * 100 + 12}%"></div>
          <div class="fill" data-live="fill" style="width:${p * 100}%"></div><span class="knob" data-live="knob" style="left:${p * 100}%"></span></div></div>
          <div class="seek-times"><span class="num" data-live="cur">${fmt(S.playing.t)}</span><span class="num">−${fmt(ep.dur - S.playing.t)}</span></div></div>
        <div class="pv-ctl"><button class="ctl" data-act="toast" data-arg="上一集">${ic('prev')}</button>
          <button class="ctl skip" data-act="skip" data-arg="-15"><svg class="ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><path d="M12 2.8a9.2 9.2 0 0 0-6.5 2.7"/></svg><span class="num">15</span></button>
          <button class="ctl main" data-act="toggle">${ic(S.playing.playing ? 'pause' : 'play')}</button>
          <button class="ctl skip" data-act="skip" data-arg="30"><svg class="ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><path d="M12 21.2a9.2 9.2 0 0 0 6.5-2.7"/></svg><span class="num">30</span></button>
          <button class="ctl" data-act="toast" data-arg="下一集">${ic('next')}</button></div>
        <div class="ll-sec"><button class="ib" data-act="sheet" data-arg="speed">${ic('speed')}</button><button class="ib" data-act="sheet" data-arg="sleep">${ic('sleep')}</button>
          <button class="ib" data-act="sheet" data-arg="chapter">${ic('chapter')}</button><button class="ib" data-act="sheet" data-arg="queue">${ic('queue')}</button>
          <button class="ib" data-act="sheet" data-arg="trans">${ic('translate')}</button></div>
      </div>
      <div class="land-right"><div class="rd-top"><div class="rd-t">文字稿</div>
          <button class="ib" data-act="sheet" data-arg="find">${ic('search')}</button><button class="ib" data-act="sheet" data-arg="type">${ic('aa')}</button></div>
        <div class="rd-scroll" id="rdScroll">${D.TRANSCRIPT.map((s, i) => `<div class="sent ${i === ci ? 'cur' : (i < ci ? 'past' : 'fut')}" data-act="sent" data-arg="${i}"><span class="ts num">${fmt(s.t)}</span>
          <p class="en">${words(s.en, i)}</p><p class="zh">${s.zh}</p></div>`).join('')}</div></div>
      ${sheetHost()}<div class="gesture"></div></div>`;
  }
  function renderTablet() {
    const { show: sh, ep } = curEp();
    const p = S.playing.t / ep.dur, ci = sentIdx();
    return `<div class="screen tablet" data-theme="${S.theme}" style="--accent:${accentOf(S)};--c1:${sh.c1};--c2:${sh.c2}">
      <div class="tab-rail"><div class="tr-logo">${ic('wave')}</div>
        ${[['home', '首页', 'home'], ['library', '播客', 'lib'], ['radio', '电台', 'radio'], ['discover', '发现', 'compass'], ['me', '我的', 'user']].map(n => `<button class="${n[0] === 'library' ? 'on' : ''}" data-act="nav" data-arg="${n[0]}">${ic(n[2])}${n[1]}</button>`).join('')}
        <span class="sp"></span><button data-act="nav" data-arg="settings">${ic('settings')}设置</button></div>
      <div class="tab-mid"><div class="tm-top"><h2>播客</h2><div class="field">${ic('search')}<input placeholder="在我的播客中搜索"></div></div>
        <div class="tm-scroll">${D.SHOWS.map(s => `<button class="row" data-act="openPod" data-arg="${s.id}">${cover(s, 52, { r: 13, unread: s.unread })}<span class="grow"><span class="t">${s.name}</span><span class="m">${s.host} · ${s.freq}</span></span></button>`).join('')}</div></div>
      <div class="tab-right"><div class="tr-top">${cover(sh, 56, { r: 14 })}<div class="tt"><b>${ep.title}</b><span>${sh.name}</span></div>
          <button class="ib" data-act="sheet" data-arg="speed">${ic('speed')}</button><button class="ib" data-act="sheet" data-arg="more">${ic('more')}</button></div>
        <div class="rd-scroll">${D.TRANSCRIPT.map((s, i) => `<div class="sent ${i === ci ? 'cur' : (i < ci ? 'past' : 'fut')}" data-act="sent" data-arg="${i}"><span class="ts num">${fmt(s.t)}</span>
          <p class="en">${words(s.en, i)}</p><p class="zh">${s.zh}</p></div>`).join('')}</div>
        <div class="rd-bar"><div class="rb-line"><i data-live="fill2" style="width:${p * 100}%"></i></div>
          <span class="rb-time num" data-live="cur2">${fmt(S.playing.t)}</span>
          <button class="ctl" data-act="skip" data-arg="-15">${ic('rotate')}</button><button class="ctl main" data-act="toggle">${ic('pause')}</button>
          <button class="ctl" data-act="skip" data-arg="30">${ic('rotate')}</button><span class="sp"></span>
          <button class="ib sm" data-act="sheet" data-arg="chapter">${ic('chapter')}</button><button class="ib sm" data-act="sheet" data-arg="queue">${ic('queue')}</button></div></div>
      ${sheetHost()}</div>`;
  }
  const render = () => (S.kind === 'land' ? renderLand() : S.kind === 'tablet' ? renderTablet() : renderPhone());

  /* ---------------- 静态总览 ---------------- */
  const FRAMES = [
    { id: 'home', cap: '首页', sub: '继续收听 · 新单集 · 队列 · 数据', st: {} },
    { id: 'home-empty', cap: '首页 · 首次启动', sub: '只有一张引导卡', st: { homeEmpty: true } },
    { id: 'library', cap: '播客', sub: '网格 2 列 + 筛选', st: { route: 'library' } },
    { id: 'library-list', cap: '播客 · 列表视图', sub: '56dp 封面 + 元信息', st: { route: 'library', libView: 'list' } },
    { id: 'discover', cap: '发现', sub: '搜索 + 分类 + 排行榜 + 合集', st: { route: 'discover' } },
    { id: 'me', cap: '我的', sub: '数据 + 资料 + 工具 + 设置', st: { route: 'me' } },
    { id: 'search', cap: '搜索', sub: '统一入口 + 作用域切换', st: { route: 'search', q: 'stairwell' } },
    { id: 'podcast', cap: '节目详情', sub: '封面 + 订阅 + 单集卡', st: { route: 'podcast', arg: 'hwmym' } },
    { id: 'episode', cap: '单集详情', sub: '章节 + 文字稿预览 + 说明', st: { route: 'episode', arg: 'hwmym:0' } },
    { id: 'inbox', cap: '收件箱', sub: '按日期分组', st: { route: 'inbox' } },
    { id: 'queue', cap: '队列', sub: '正在播放固定 + 可拖拽', st: { route: 'queue' } },
    { id: 'notes', cap: '笔记', sub: '引用 + 批注 + 来源', st: { route: 'notes' } },
    { id: 'vocab', cap: '生词本', sub: '词 + 释义 + 出现次数', st: { route: 'vocab' } },
    { id: 'stats', cap: '统计与回顾', sub: '数字 + 条形 + 年度卡片', st: { route: 'stats' } },
    { id: 'settings', cap: '设置', sub: '一级列表一屏放完', st: { route: 'settings' } },
    { id: 'settings-play', cap: '设置 · 播放', sub: '二级子页', st: { route: 'settings', setPane: 'play' } },
    { id: 'settings-text', cap: '设置 · 文字稿与字幕', sub: '阅读体验的开关都在这', st: { route: 'settings', setPane: 'text' } },
    { id: 'modes', cap: '收听模式', sub: '四张大卡单选', st: { route: 'modes' } },
    { id: 'radio', cap: '电台（一级）', sub: '正在直播 + 我的电台', st: { route: 'radio' } },
    { id: 'station', cap: '电台详情', sub: '台标 + 简介 + 今天节目单', st: { route: 'station', arg: 'kexp' } },
    { id: 'live-player', cap: '直播播放页', sub: '无进度条 · 节目进度 + 下一档', st: { route: 'radio', radio: 'bbc', detent: 1 } },
    { id: 'live-sched', cap: '直播节目单（档位 2）', sub: '上推播放页 = 今天的节目单', st: { route: 'radio', radio: 'npr', detent: 2 } },
    { id: 'live-mini', cap: '直播迷你条', sub: '台标 + 直播标记，无进度线', st: { route: 'radio', radio: 'kexp', detent: 0 } },
    { id: 'mini', cap: '迷你播放条', sub: '浮在底栏之上', st: { route: 'library', detent: 0 } },
    { id: 'player', cap: '播放页（档位 1）', sub: '封面 + 进度 + 主控 + 副控', st: { route: 'home', detent: 1 } },
    { id: 'reader', cap: '阅读页（档位 2）', sub: '句级排版 + 双语 + 当前句', st: { route: 'home', detent: 2 } },
    { id: 'reader-sel', cap: '阅读页 · 选中工具条', sub: '长按句子出现', st: { route: 'home', detent: 2, sel: 3 } },
    { id: 'wordcard', cap: '词卡', sub: '释义 + 本集例句 + 动作', st: { route: 'home', detent: 2, sheet: 'word', word: { w: 'stairwell', i: 5 } } },
    { id: 'ai', cap: 'AI 讲解', sub: '译文 + 重点词 + 追问', st: { route: 'home', detent: 2, sheet: 'ai', word: { w: 'polished', i: 10 } } },
    { id: 'chapter', cap: '章节面板', sub: '从播放页副控进入', st: { route: 'home', detent: 1, sheet: 'chapter' } },
    { id: 'speed', cap: '倍速面板', sub: '八档一键选', st: { route: 'home', detent: 1, sheet: 'speed' } },
    { id: 'type', cap: '排版面板', sub: '字号 / 字体 / 行距', st: { route: 'home', detent: 2, sheet: 'type' } },
    { id: 'add', cap: '添加订阅', sub: 'RSS / 内置源 / OPML', st: { route: 'library', sheet: 'add' } },
    { id: 'land', cap: '横屏', sub: '左控制 · 右文字稿', st: { kind: 'land' }, size: [844, 390], scale: 0.5 },
    { id: 'tablet', cap: '平板 / 折叠展开', sub: '导航 rail · 列表 · 播放与文字稿', st: { kind: 'tablet' }, size: [1024, 700], scale: 0.42 },
    { id: 'dark-home', cap: '首页 · 深色', sub: '同一套 token', st: { theme: 'dark' } },
    { id: 'dark-reader', cap: '阅读页 · 深色', sub: '文字稿对比度优先', st: { theme: 'dark', detent: 2 } },
    { id: 'small-home', cap: '360×640 小屏', sub: '封面收缩、副控只留图标', st: { device: 'small' }, size: [360, 640], scale: 0.6 },
  ];

  /* ---------------- 交互 ---------------- */
  const phoneEl = () => document.getElementById('phone');
  const BACK = { podcast: 'library', episode: 'podcast', search: 'home', inbox: 'me', queue: 'me', history: 'me', favorites: 'me', bookmarks: 'me', notes: 'me', vocab: 'me', downloads: 'me', local: 'me', stats: 'me', station: 'radio', modes: 'me', settings: 'me' };
  let lastScroll = {};
  let lastSent = -1;
  /* 动效引擎只关心这几个状态键的「前后差」，其余状态变化一律不触发动效 */
  const MOTION_KEYS = ['route', 'arg', 'setPane', 'detent', 'sheet', 'toast', 'homeEmpty',
    'libView', 'libChip', 'discChip', 'scope', 'radioChip', 'rtab', 'zh', 'setSearch'];
  const motionSnap = () => { const o = {}; MOTION_KEYS.forEach(k => { o[k] = S[k]; }); return o; };
  let motionPrev = null;
  function paint(keepScroll) {
    const el = phoneEl();
    if (!el) return;
    /* 动效：重建前量位置 / 克隆退场层 */
    const M = window.MYT_MOTION;
    const nextSnap = motionSnap();
    const plan = M ? M.before(el, motionPrev, nextSnap) : null;
    motionPrev = nextSnap;

    const sc = el.querySelector('.scroll');
    const top = sc ? sc.scrollTop : 0;
    const rd = el.querySelector('#rdScroll');
    const rdTop = rd ? rd.scrollTop : 0;
    el.innerHTML = render();
    const nsc = el.querySelector('.scroll');
    if (nsc && keepScroll && lastScroll[S.route] != null) nsc.scrollTop = lastScroll[S.route];
    const nrd = el.querySelector('#rdScroll');
    if (nrd && keepScroll) nrd.scrollTop = rdTop;
    if (nsc) nsc.addEventListener('scroll', onScroll, { passive: true });
    const scr = el.querySelector('.screen');
    if (scr && top > 20) scr.classList.add('scrolled');

    /* 动效：重建后挂进场动画 / FLIP */
    if (M) M.after(el, plan);

    const ci = sentIdx();
    if (ci !== lastSent) { lastSent = ci; scrollToSent(); }
  }
  function onScroll(e) {
    const scr = phoneEl().querySelector('.screen');
    if (!scr) return;
    scr.classList.toggle('scrolled', e.target.scrollTop > 20);
    lastScroll[S.route] = e.target.scrollTop;
  }
  function toast(msg) {
    S.toast = msg;
    paint(true);
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { S.toast = null; paint(true); }, 1800);
  }
  function act(name, arg, ev) {
    switch (name) {
      case 'nav': {
        const [r, a] = String(arg).split('/');
        S.route = r; S.arg = a || null; S.setPane = r === 'settings' && a ? a : null; S.scrolled = false; S.detent = 0; S.sheet = null; S.sel = null;
        if (r === 'search') S.q = '';
        paint(); break;
      }
      case 'back': {
        if (S.route === 'settings' && S.setPane) { S.setPane = null; paint(); break; }
        const to = BACK[S.route] || 'home';
        if (to === 'podcast') S.arg = curEp().show.id;
        S.route = to; S.arg = to === 'podcast' ? S.arg : null; S.scrolled = false; paint(); break;
      }
      case 'openPod': S.route = 'podcast'; S.arg = arg; S.detent = 0; S.scrolled = false; paint(); break;
      case 'openEp': S.route = 'episode'; S.arg = arg; S.detent = 0; S.scrolled = false; paint(); break;
      case 'play': S.radio = null; S.playing.key = arg; S.playing.t = 0; S.playing.playing = true; S.detent = 1; S.sheet = null; paint(); break;
      case 'read': S.radio = null; S.playing.key = arg; S.detent = 2; S.rtab = 'text'; S.sheet = null; paint(); scrollToSent(); break;
      case 'readAt': { const i = Number(arg); S.radio = null; S.playing.t = D.TRANSCRIPT[i].t; S.detent = 2; S.rtab = 'text'; S.sheet = null; S.sel = null; paint(); scrollToSent(); break; }
      case 'playStation': {
        const id = arg;
        if (S.radio === id) { S.playing.playing = !S.playing.playing; paint(true); break; }
        S.radio = id; S.playing.playing = true; S.detent = 1; S.sheet = null; S.sel = null; paint(); break;
      }
      case 'openStation': S.route = 'station'; S.arg = arg; S.detent = 0; S.scrolled = false; S.sheet = null; paint(); break;
      case 'livePrev': case 'liveNext': {
        const i = D.STATIONS.findIndex(s => s.id === S.radio);
        const n = (i + (name === 'liveNext' ? 1 : -1) + D.STATIONS.length) % D.STATIONS.length;
        S.radio = D.STATIONS[n].id; S.playing.playing = true; paint(true);
        toast(D.STATIONS[n].name); break;
      }
      case 'radiofav': { const s = station(arg); s.fav = !s.fav; paint(true); toast(s.fav ? '已收藏 ' + s.name : '已取消收藏'); break; }
      case 'radiochip': S.radioChip = arg; paint(true); break;
      case 'liveSheet': {
        const a = arg;
        if (a === 'sched') { S.sheet = 'sched'; paint(true); break; }
        if (a === 'favs') { S.sheet = 'favs'; paint(true); break; }
        if (a === 'fav') { const s = curStation(); if (s) { s.fav = !s.fav; toast(s.fav ? '已收藏 ' + s.name : '已取消收藏'); } S.sheet = null; paint(true); break; }
        if (a === 'sleep') { S.sheet = 'sleep'; paint(true); break; }
        S.sheet = null; toast(a === 'share' ? '已复制电台链接' : a === 'vol' ? '音量 80%' : a === 'info' ? '电台信息' : a); paint(true); break;
      }
      case 'detent': S.detent = Number(arg); S.sheet = null; S.sel = null; paint(); if (S.detent === 2 && !isLive()) scrollToSent(); break;
      case 'toggle': S.playing.playing = !S.playing.playing; paint(true); break;
      case 'skip': if (isLive()) { toast('直播不能快进或回退'); break; } S.playing.t = Math.max(0, Math.min(curEp().ep.dur, S.playing.t + Number(arg))); paint(true); break;
      case 'seek': if (isLive()) { toast('直播不能跳转'); break; } S.playing.t = Number(arg); S.sheet = null; paint(true); scrollToSent(); break;
      case 'sheet': S.sheet = arg || null; if (arg === 'star') { S.playing.fav = !S.playing.fav; S.sheet = null; } paint(true); break;
      case 'word': { const [w, i] = String(arg).split('|'); S.word = { w, i: Number(i) }; S.sheet = 'word'; paint(true); break; }
      case 'sent': {
        const i = Number(arg);
        if (S.zh === 'tap') { S.playing.t = D.TRANSCRIPT[i].t; paint(true); break; }
        S.playing.t = D.TRANSCRIPT[i].t; S.playing.playing = true; paint(true); scrollToSent(); break;
      }
      case 'rtab': S.rtab = arg; paint(true); break;
      case 'zh': S.zh = arg; S.sheet = null; paint(true); break;
      case 'speed': S.playing.speed = Number(arg); S.sheet = null; toast('播放速度 ' + arg + '×'); break;
      case 'sleep': S.playing.sleep = arg === '关闭' ? null : arg; S.sheet = null; toast('睡眠定时：' + arg); break;
      case 'libview': S.libView = arg; paint(true); break;
      case 'libchip': S.libChip = arg; paint(true); break;
      case 'discchip': S.discChip = arg; paint(true); break;
      case 'scope': S.scope = arg; paint(true); break;
      case 'setq': S.q = arg; paint(true); break;
      case 'setpane': S.setPane = arg; paint(); break;
      case 'mode': D.MODES.forEach(m => { m.on = m.id === arg; }); paint(true); break;
      case 'dequeue': S.queue.splice(Number(arg), 1); paint(true); break;
      case 'sw': ev && ev.target.classList.toggle('on'); break;
      case 'selact': toast(arg); S.sel = null; break;
      case 'toast': toast(arg); break;
      default: break;
    }
  }
  function scrollToSent() {
    requestAnimationFrame(() => {
      const el = phoneEl().querySelector('#rdScroll');
      const cur = el && el.querySelector('.sent.cur');
      if (!el || !cur) return;
      el.scrollTop = Math.max(0, cur.offsetTop - el.clientHeight * 0.34);
    });
  }

  /* 进度条拖拽 */
  function bindSeek(root) {
    const hit = root.querySelector('[data-seek]');
    if (!hit) return;
    const track = hit.querySelector('.seek-track');
    const bub = root.querySelector('.seek-bubble');
    const set = (clientX, dragging) => {
      const r = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      S.playing.t = ratio * curEp().ep.dur;
      if (dragging) {
        hit.classList.add('drag');
        if (bub) { bub.classList.add('on'); bub.style.left = (ratio * 100) + '%'; }
        live();
      }
    };
    hit.addEventListener('pointerdown', e => {
      hit.setPointerCapture(e.pointerId);
      set(e.clientX, true);
      const move = ev => set(ev.clientX, true);
      const up = () => {
        hit.classList.remove('drag');
        if (bub) bub.classList.remove('on');
        hit.removeEventListener('pointermove', move);
        hit.removeEventListener('pointerup', up);
        paint(true);
      };
      hit.addEventListener('pointermove', move);
      hit.addEventListener('pointerup', up);
      e.stopPropagation();
    });
  }

  /* 播放器拖拽升降档 */
  function bindDrag(root) {
    root.querySelectorAll('[data-drag]').forEach(zone => {
      zone.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        const pv = zone.closest('.pv');
        if (!pv) return;
        const from = S.detent;
        let y0 = e.clientY, dy = 0, moved = false;
        pv.classList.add('dragging');
        zone.setPointerCapture(e.pointerId);
        const move = ev => {
          dy = ev.clientY - y0;
          if (Math.abs(dy) > 6) moved = true;
          pv.style.transform = `translateY(${Math.max(-40, dy)}px)`;
        };
        const up = () => {
          zone.removeEventListener('pointermove', move);
          zone.removeEventListener('pointerup', up);
          pv.classList.remove('dragging');
          pv.style.transform = '';
          if (!moved) return;
          if (dy > 110) S.detent = from === 2 ? 1 : 0;
          else if (dy < -110) S.detent = from === 1 ? 2 : 1;
          paint(true);
          if (S.detent === 2 && !isLive()) scrollToSent();
        };
        zone.addEventListener('pointermove', move);
        zone.addEventListener('pointerup', up);
      });
    });
  }

  /* 长按句子出选中工具条 */
  function bindLongPress(root) {
    let timer = null;
    root.querySelectorAll('.sent').forEach(sent => {
      sent.addEventListener('pointerdown', () => {
        timer = setTimeout(() => {
          S.sel = Number(sent.dataset.arg);
          const rect = sent.getBoundingClientRect();
          const host = phoneEl().getBoundingClientRect();
          paint(true);
          const bar = phoneEl().querySelector('.seltools');
          if (bar) bar.style.top = Math.max(60, rect.top - host.top - 56) + 'px';
        }, 480);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => sent.addEventListener(t, () => clearTimeout(timer)));
    });
  }

  function live() {
    const el = phoneEl();
    if (!el || isLive()) return;
    const ep = curEp().ep;
    const p = S.playing.t / ep.dur;
    const ci = sentIdx();
    const set = (sel, prop, val) => el.querySelectorAll(sel).forEach(n => { n.style[prop] = val; });
    set('[data-live="fill"],[data-live="fill2"],[data-live="mini"]', 'width', p * 100 + '%');
    set('[data-live="knob"]', 'left', p * 100 + '%');
    el.querySelectorAll('[data-live="cur"],[data-live="cur2"],[data-live="btime"]').forEach(n => { n.textContent = fmt(S.playing.t); });
    const bt = el.querySelector('[data-live="btext"]');
    if (bt) bt.textContent = D.TRANSCRIPT[ci].zh;
    el.querySelectorAll('.sent').forEach((n, i) => {
      n.className = 'sent ' + (i === ci ? 'cur' : (i < ci ? (i === ci - 1 ? 'near past' : 'past') : (i === ci + 1 ? 'near fut' : 'fut'))) + (S.zh === 'off' ? ' hide-zh' : (S.zh === 'tap' ? ' tap-zh' : ''));
    });
  }

  function init() {
    const phone = phoneEl();
    if (!phone) return;
    phone.addEventListener('click', e => {
      const t = e.target.closest('[data-act]');
      if (!t) return;
      e.stopPropagation();
      act(t.dataset.act, t.dataset.arg, e);
    });
    phone.addEventListener('input', e => {
      const k = e.target.dataset && e.target.dataset.in;
      if (!k) return;
      const pos = e.target.selectionStart;
      if (k === 'q') S.q = e.target.value;
      if (k === 'dq') S.q = e.target.value;
      if (k === 'setq') S.setQ = e.target.value;
      paint(true);
      const again = phone.querySelector(`[data-in="${k}"]`);
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (err) {} }
    });
    const rebind = () => { bindSeek(phone); bindDrag(phone); bindLongPress(phone); };
    const _paint = paint;
    paint = function (k) { _paint(k); rebind(); };
    paint();

    setInterval(() => {
      if (!S.playing.playing || isLive()) return;
      S.playing.t = Math.min(curEp().ep.dur, S.playing.t + S.playing.speed);
      if (S.playing.t >= curEp().ep.dur) S.playing.playing = false;
      live();
    }, 1000);

    /* 总览 */
    const frames = document.getElementById('frames');
    if (frames) {
      const base = clone(S);
      frames.innerHTML = FRAMES.map(f => {
        Object.assign(S, clone(base), f.st);
        if (f.st.playing) S.playing = Object.assign({}, base.playing, f.st.playing);
        const html = render();
        Object.assign(S, clone(base));
        const size = f.size || [390, 844];
        const scale = f.scale || 0.56;
        return `<div class="frame-slot"><div class="frame-box" data-frame="${f.id}" style="width:${Math.round(size[0] * scale)}px;height:${Math.round(size[1] * scale)}px">
          <div style="width:${size[0]}px;height:${size[1]}px;transform:scale(${scale});transform-origin:top left">${html}</div></div>
          <div class="frame-cap"><b>${f.cap}</b><span>${f.sub || ''}</span></div></div>`;
      }).join('');
      Object.assign(S, clone(base));
      frames.addEventListener('click', e => {
        const box = e.target.closest('[data-frame]');
        if (!box) return;
        const f = FRAMES.find(x => x.id === box.dataset.frame);
        if (!f) return;
        Object.assign(S, clone(base), f.st);
        if (f.st.playing) S.playing = Object.assign({}, base.playing, f.st.playing);
        S.kind = 'phone';
        paint();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    /* 演示板工具 */
    const seg = (id, key, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        fn(b.dataset[key]);
        paint();
      });
    };
    seg('deviceSeg', 'device', v => { S.device = v; });
    seg('themeSeg', 'theme', v => { S.theme = v; });
    seg('motionSeg', 'motion', v => { if (window.MYT_MOTION) window.MYT_MOTION.setOff(v === 'off'); });
    const jump = document.getElementById('jumpGallery');
    if (jump) jump.onclick = () => document.getElementById('gallery').scrollIntoView({ behavior: 'smooth' });

    /* URL 参数：?only=phone&state={...} 用于截图自检 */
    const qs = new URLSearchParams(location.search);
    if (qs.get('theme')) S.theme = qs.get('theme');
    if (qs.get('device')) S.device = qs.get('device');
    if (qs.get('state')) { try { Object.assign(S, JSON.parse(qs.get('state'))); } catch (e) {} }
    if (qs.get('only') === 'phone') document.body.classList.add('only');
    if (qs.get('frames') === '0') { const g = document.getElementById('gallery'); if (g) g.remove(); }
    paint();
    if (S.detent === 2) scrollToSent();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
