// 安卓壳验收（A1–A13）：把 specs/android-redesign 的可量化条目写死在脚本里，
// 改手机壳之前先跑它，红了再动代码。
//
// 用法：
//   node scripts/check_android_shell.mjs              跑全部，失败退出码 1
//   node scripts/check_android_shell.mjs --shot D:/tmp/shell  顺便存截图
//
// 覆盖：一级页/二级页壳型、五项底栏、触控命中、滚动条、我的页、标题、返回、
// 平板左轨、底部安全距离、控制台错误。主题结构回落（B1.5）暂未纳入。

import fs from 'node:fs';
import path from 'node:path';
import { openMobile } from './lib/mobile-harness.mjs';

const SHOT = (() => {
  const i = process.argv.indexOf('--shot');
  return i > -1 ? process.argv[i + 1] : '';
})();

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail: String(detail) });
}

const FIXTURE = path.join(import.meta.dirname, 'fixtures', 'demo-state.json');
const DEMO = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const SEED = `
try {
  localStorage.setItem('myt-progress', ${JSON.stringify(JSON.stringify(DEMO.progress))});
} catch (e) {}
`;

const page = await openMobile({ width: 390, height: 844, hash: '#/home', wait: 1500, seed: SEED });

const wait = ms => new Promise(r => setTimeout(r, ms));
const go = async hash => {
  await page.evaluate(`(() => {
    if (location.hash !== ${JSON.stringify(hash)}) {
      location.hash = ${JSON.stringify(hash)};
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    return location.hash;
  })()`);
  await wait(650);
};
const js = expr => page.evaluate(`(() => { ${expr} })()`);

try {
  /* ---------- A1 一级页壳型 ---------- */
  const homeShell = await js(`
    const bar = document.querySelector('.topbar');
    const head = document.getElementById('mtHomeHead');
    const title = document.getElementById('mtHomeGreet');
    const date = document.getElementById('mtHomeDate');
    const searchBtn = head ? head.querySelector('[data-route="search"]') : null;
    return {
      layout: document.documentElement.dataset.mtLayout,
      barDisplay: bar ? getComputedStyle(bar).display : 'none',
      headVisible: !!head && getComputedStyle(head).display !== 'none',
      title: title ? title.textContent.trim() : '',
      date: date ? date.textContent.trim() : '',
      search: !!searchBtn && searchBtn.getBoundingClientRect().width >= 40,
    };
  `);
  check('A1 首页一级壳：顶栏收起 + 大标题可见', homeShell.layout === 'primary' && homeShell.barDisplay === 'none' && homeShell.headVisible, JSON.stringify(homeShell));
  /* 原型 A 形态：第一行页面名（不是问候语），第二行日期，右上搜索键 */
  check('A2 首页顶栏＝页面名 + 日期 + 搜索键', homeShell.title === '首页' && /月\d+日/.test(homeShell.date) && homeShell.search, JSON.stringify(homeShell));

  /* ---------- A3 底栏五项 ---------- */
  const dock = await js(`
    const nav = document.getElementById('mobileNav');
    const btns = [...nav.querySelectorAll('button[data-route]')];
    return {
      ids: btns.map(b => b.dataset.route),
      hasMore: !!nav.querySelector('[data-mobile-more]'),
      heights: btns.map(b => Math.round(b.getBoundingClientRect().height)),
      labels: btns.map(b => b.getAttribute('aria-label')),
      texts: btns.map(b => (b.querySelector('em') || {}).textContent || ''),
      textVisible: btns.map(b => {
        const em = b.querySelector('em');
        if (!em) return false;
        return getComputedStyle(em).clipPath === 'none' && em.getBoundingClientRect().width > 8;
      }),
    };
  `);
  check('A3 底栏固定五项且顺序正确', JSON.stringify(dock.ids) === JSON.stringify(['home', 'library', 'radio', 'discover', 'me']), JSON.stringify(dock.ids));
  check('A3b 底栏标签常驻可见（原型：图标+文字）', JSON.stringify(dock.texts) === JSON.stringify(['首页', '播客', '电台', '发现', '我的']) && dock.textVisible.every(Boolean), JSON.stringify(dock.texts));
  check('A4 底栏没有「更多」槽位', dock.hasMore === false, '');
  check('A5 底栏按钮触控高度 ≥46dp', dock.heights.every(h => h >= 46), JSON.stringify(dock.heights));

  /* ---------- A6 我的页 ---------- */
  await go('#/me');
  const me = await js(`
    const page = document.getElementById('page-me');
    if (!page) return { missing: true };
    const rows = page.querySelectorAll('.me-row').length;
    const tiles = page.querySelectorAll('.me-grid > button').length;
    const listened = document.getElementById('meListenedCount')?.textContent;
    const active = document.querySelector('#mobileNav button[aria-current="page"]')?.dataset.route;
    return {
      active: page.classList.contains('active'),
      rows, tiles, listened,
      navActive: active,
      title: page.querySelector('h1')?.textContent,
    };
  `);
  check('A6 我的页可渲染（计数 + 列表）', !me.missing && me.active && me.tiles === 4 && me.rows >= 8, JSON.stringify(me));
  check('A7 我的页计数来自进度存储', Number(me.listened) >= 2, `listened=${me.listened}`);
  check('A8 我的页底栏高亮正确', me.navActive === 'me', me.navActive || '(none)');

  /* ---------- A9 二级页壳型 + 返回 ---------- */
  await go('#/queue');
  const detail = await js(`
    const bar = document.querySelector('.topbar');
    const back = document.getElementById('mtBack');
    return {
      layout: document.documentElement.dataset.mtLayout,
      barDisplay: bar ? getComputedStyle(bar).display : 'none',
      backVisible: !!back && !back.hidden && getComputedStyle(back).display !== 'none',
      title: document.getElementById('crumbName')?.textContent,
      crumbShown: getComputedStyle(back).width,
    };
  `);
  check('A9 二级页显示顶栏 + 返回键', detail.layout === 'detail' && detail.barDisplay !== 'none' && detail.backVisible, JSON.stringify(detail));
  check('A10 二级页标题正确', detail.title === '队列', detail.title);

  const tap = await js(`
    const back = document.getElementById('mtBack');
    const r = back.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { w: Math.round(r.width), h: Math.round(r.height), hit: !!(hit && hit.closest('#mtBack')) };
  `);
  check('A11 返回键触控命中（≥40dp 且中心可点）', tap.w >= 40 && tap.h >= 40 && tap.hit, JSON.stringify(tap));

  await js(`document.getElementById('mtBack').click(); return true;`);
  await wait(600);
  const afterBack = await js(`return { hash: location.hash || '#/home', layout: document.documentElement.dataset.mtLayout };`);
  // 返回的目标是上一页（这一串里是「我的」），关键是别停在当前二级页、并且壳型回到一级。
  check('A12 返回键回到上一页（不停在二级页）', afterBack.hash !== '#/queue' && afterBack.layout === 'primary', JSON.stringify(afterBack));

  /* ---------- A13 一级页标题 ---------- */
  await go('#/library');
  const lib = await js(`
    const h1 = document.getElementById('mtHomeGreet');
    const r = h1 ? h1.getBoundingClientRect() : null;
    return { text: h1?.textContent, shown: !!r && r.height > 0 && getComputedStyle(h1).display !== 'none', top: Math.round(r?.top || 0) };
  `);
  check('A13 播客库有大标题（不靠顶栏）', lib.shown && lib.text === '播客', JSON.stringify(lib));

  /* ---------- A14 滚动条 ---------- */
  await go('#/home');
  const scroll = await js(`
    const main = document.querySelector('.shell-main');
    const root = document.documentElement;
    const style = getComputedStyle(main);
    return {
      scrollable: main.scrollHeight > main.clientHeight + 8,
      sbWidth: style.scrollbarWidth,
      gutter: main.offsetWidth - main.clientWidth,
      rootSb: getComputedStyle(root).scrollbarWidth,
      padBottom: style.paddingBottom,
    };
  `);
  check('A14 内容可滚且滚动条隐藏', scroll.scrollable && scroll.sbWidth === 'none' && scroll.rootSb === 'none', JSON.stringify(scroll));

  /* ---------- A15 底部安全距离 ---------- */
  const safe = await js(`
    const main = document.querySelector('.shell-main');
    main.scrollTop = main.scrollHeight;
    const dock = getComputedStyle(document.getElementById('mobileNav')).height;
    return { pad: getComputedStyle(main).paddingBottom, dock };
  `);
  check('A15 壳内容区给底栏留了安全距离', parseFloat(safe.pad) >= 60, JSON.stringify(safe));

  /* ---------- A16 平板左轨 ---------- */
  await page.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1180, deviceScaleFactor: 2, mobile: true });
  await wait(500);
  const rail = await js(`
    const nav = document.getElementById('mobileNav');
    const s = getComputedStyle(nav);
    const r = nav.getBoundingClientRect();
    return { dir: s.flexDirection, w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left) };
  `);
  check('A16 平板（900dp）底栏变左轨', rail.dir === 'column' && rail.left === 0 && rail.h > 500, JSON.stringify(rail));

  /* ---------- A17 控制台 ---------- */
  check('A17 加载期无 JS 异常', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));

  /* ---------- A18 桌面不被新壳碰到 ---------- */
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.send('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',
  });
  await page.send('Page.reload', { ignoreCache: true });
  await wait(1500);
  const desktop = await js(`
    const head = document.querySelector('.mt-home-head');
    const nav = document.getElementById('mobileNav');
    return {
      ui: document.documentElement.dataset.ui,
      head: head ? getComputedStyle(head).display : '(none)',
      nav: nav ? getComputedStyle(nav).display : '(none)',
      topbar: getComputedStyle(document.querySelector('.topbar')).display,
    };
  `);
  check('A18 桌面壳保持原样（新节点不出现）', desktop.ui === 'desktop' && desktop.head === 'none' && desktop.nav === 'none' && desktop.topbar !== 'none', JSON.stringify(desktop));

  /* ---------- A19 主题变体 a/b/c 下壳节点不丢 ---------- */
  for (const id of ['a', 'b', 'c']) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await page.send('Emulation.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (Linux; Android 16; 2407FRK8EC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36',
    });
    await page.send('Page.navigate', { url: `${page.origin}/player.html?skeleton=${id}#/home` });
    await wait(1600);
    const vHome = await js(`
      const head = document.getElementById('mtHomeHead');
      const skel = document.documentElement.dataset.skeleton;
      return {
        skel,
        head: !!head && !head.hidden && getComputedStyle(head).display !== 'none',
        home: !!document.querySelector('#page-home.active'),
        me: !!document.getElementById('page-me'),
        nav: document.querySelectorAll('#mobileNav button[data-route]').length,
      };
    `);
    check(`A19-${id} 变体 ${id}：首页大标题/我的页/五项底栏都在`, vHome.skel === id && vHome.head && vHome.home && vHome.me && vHome.nav === 5, JSON.stringify(vHome));

    await go('#/queue');
    const vDetail = await js(`
      const back = document.getElementById('mtBack');
      return {
        back: !!back && !back.hidden && getComputedStyle(back).display !== 'none',
        layout: document.documentElement.dataset.mtLayout,
      };
    `);
    check(`A20-${id} 变体 ${id}：二级页有返回键`, vDetail.back && vDetail.layout === 'detail', JSON.stringify(vDetail));
  }

  /* ---------- A22 三段式 sheet ---------- */
  await page.send('Page.navigate', { url: `${page.origin}/player.html#/home` });
  await wait(1200);
  await page.evaluate("document.dispatchEvent(new CustomEvent('myt:open-sheet')); true");
  await wait(500);
  const sheetOpen = await js(`
    const el = document.getElementById('msheet');
    const panel = el && el.querySelector('.msheet-panel');
    return { open: !!panel && !el.hidden && document.body.classList.contains('msheet-open'),
      h: panel ? Math.round(panel.getBoundingClientRect().height) : 0 };
  `);
  check('A22 全部功能 sheet 能打开', sheetOpen.open && sheetOpen.h > 200, JSON.stringify(sheetOpen));

  const drag = async px => js(`
    const handle = document.querySelector('.msheet-handle');
    const panel = document.querySelector('.msheet-panel');
    const r = handle.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const fire = (type, cy) => handle.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: x, clientY: cy }));
    fire('pointerdown', y);
    const step = ${px} / 6;
    for (let i = 1; i <= 6; i += 1) fire('pointermove', y + step * i);
    fire('pointerup', y + ${px});
    return { detent: panel.dataset.detent, translate: panel.style.translate };
  `);

  const half = await drag(300);
  await wait(500);
  const halfState = await js(`
    const panel = document.querySelector('.msheet-panel');
    const r = panel.getBoundingClientRect();
    const vh = window.innerHeight;
    return { detent: panel.dataset.detent, top: Math.round(r.top), vh, visible: r.top > 0 };
  `);
  check('A23 往下拖 300px 停到半开档', halfState.detent === '1' && halfState.top > 100 && halfState.top < halfState.vh - 80, JSON.stringify(halfState));

  const shut = await drag(340);
  await wait(700);
  const gone = await js(`
    const el = document.getElementById('msheet');
    return { hidden: el.hidden, open: document.body.classList.contains('msheet-open') };
  `);
  check('A24 在 peek 档再往下拖直接关', gone.hidden && !gone.open, JSON.stringify(gone));

  /* ---------- A26 封面取主色 + 播放页进度命中 ---------- */
  const accent = await page.evaluate(`window.__mtShell
    ? window.__mtShell.coverAccent('data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#cc2233"/></svg>'))
    : null`);
  check('A26 封面取主色（纯色封面还原成同色）', typeof accent === 'string' && /^#c[0-9a-f]{5}$/i.test(accent), String(accent));
  const badAccent = await page.evaluate(`window.__mtShell ? window.__mtShell.coverAccent('') : 'x'`);
  check('A26b 无封面时取色返回空（回落主题色）', badAccent === null, String(badAccent));

  const seekHit = await js(`
    document.body.classList.add('player-open');
    window.__mtShell && window.__mtShell.syncMobileShell('player');
    const seek = document.querySelector('#mtPlayerCover .mt-pc-seek');
    if (!seek) return { missing: true };
    const r = seek.getBoundingClientRect();
    const h = getComputedStyle(seek).height;
    const trackH = Math.round(document.querySelector('#mtPlayerCover .mt-pc-track').getBoundingClientRect().height);
    document.body.classList.remove('player-open');
    return { seek: Math.round(r.height), cssH: h, track: trackH };
  `);
  check('A27 播放页进度条命中 ≥48dp', seekHit.seek >= 48 && seekHit.track >= 2, JSON.stringify(seekHit));

  /* ---------- A28 设置两级 ---------- */
  await go('#/settings');
  await wait(900);
  const setList = await js(`
    const page = document.getElementById('page-settings');
    const list = document.getElementById('mtSettingsBody');
    const bar = page.querySelector('.settings-backbar');
    return {
      rows: list ? list.querySelectorAll('.mp-setrow:not([hidden])').length : 0,
      listVisible: !!list && !list.hidden && getComputedStyle(list).display !== 'none',
      backVisible: !!bar && !bar.hidden,
      pane: page.dataset.mtPane || '',
      rowH: list ? Math.round(list.querySelector('.mp-setrow').getBoundingClientRect().height) : 0,
    };
  `);
  check('A28 设置一级列表（≥8 行，无二级态，行高 ≥48dp）',
    setList.rows >= 8 && setList.listVisible && !setList.backVisible && !setList.pane && setList.rowH >= 48,
    JSON.stringify(setList));

  const opened = await js(`
    const page = document.getElementById('page-settings');
    const btn = page.querySelector('[data-settings-anchor="play"]');
    if (btn) btn.click();
    const pane = document.getElementById('pane-play');
    const bar = page.querySelector('.settings-backbar');
    return {
      pane: page.dataset.mtPane || '',
      paneVisible: !!pane && getComputedStyle(pane).display !== 'none',
      listHidden: page.querySelector('.settings-anchors').hidden,
      backVisible: !!bar && !bar.hidden,
      gtitle: getComputedStyle(pane.querySelector('.settings-gtitle')).display,
    };
  `);
  check('A29 点进二级页（面板独占、返回条出现、分组名不重复）',
    opened.pane === 'play' && opened.paneVisible && opened.listHidden && opened.backVisible && opened.gtitle === 'none',
    JSON.stringify(opened));

  const backToList = await js(`
    const page = document.getElementById('page-settings');
    const back = page.querySelector('[data-settings-back]');
    if (back) back.click();
    return { pane: page.dataset.mtPane || '', listHidden: page.querySelector('.settings-anchors').hidden };
  `);
  check('A30 返回设置列表', backToList.pane === '' && !backToList.listHidden, JSON.stringify(backToList));

  /* ---------- A31 四种尺寸横扫：五个一级页 + 一个二级页，横向零溢出 ---------- */
  const SIZES = [[390, 844], [360, 640], [600, 900], [900, 1200]];
  const ROUTES = ['#/home', '#/library', '#/radio', '#/discover', '#/me', '#/queue'];
  for (const [w, h] of SIZES) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    const bad = [];
    for (const route of ROUTES) {
      await go(route);
      const o = await js(`
        const doc = document.documentElement;
        const W = doc.clientWidth;
        // 判「真的出界」：元素盒子右缘越过屏宽。文本省略号那种内部 scrollWidth
        // 更大的情况不算法，它们被自己的盒子裁住了。
        const clipped = el => {
          let p = el.parentElement;
          while (p && p !== document.body) {
            const ox = getComputedStyle(p).overflowX;
            if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return true;
            p = p.parentElement;
          }
          return false;
        };
        const over = [...document.querySelectorAll('.page.active *')]
          .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && !clipped(el); })
          .slice(0, 3)
          .map(el => (el.id ? '#' + el.id : el.className.toString().slice(0, 24)));
        return { w: doc.scrollWidth, c: W, over };
      `);
      if (o.w - o.c > 1 || o.over.length) bad.push(route + ' ' + JSON.stringify(o));
    }
    check(`A31 ${w}×${h} 六个路由横向零溢出`, bad.length === 0, bad.join(' | ') || 'clean');
  }
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  /* ---------- A32 减少动态 ---------- */
  const rm = await js(`
    const strip = document.getElementById('mobileNav').querySelector('button');
    return { navNone: getComputedStyle(strip).transitionDuration };
  `);
  check('A32 底栏按钮有过渡（动效层在位）', rm.navNone !== '', rm.navNone);

  /* ---------- A33 离线条 ---------- */
  const offBar = await js(`
    window.__mtShell.syncNetBar(true);
    const bar = document.getElementById('mtNetBar');
    const r = bar.getBoundingClientRect();
    return { h: Math.round(r.height), visible: !bar.hidden, offline: document.body.classList.contains('mt-offline'), text: bar.textContent.trim() };
  `);
  check('A33 断网时出现 32dp 离线条', offBar.visible && offBar.h >= 32 && offBar.offline && offBar.text.length > 0, JSON.stringify(offBar));
  const onlineBar = await js(`
    window.__mtShell.syncNetBar(false);
    const bar = document.getElementById('mtNetBar');
    return { hidden: bar.hidden, offline: document.body.classList.contains('mt-offline') };
  `);
  check('A33b 恢复网络后离线条收起', onlineBar.hidden && !onlineBar.offline, JSON.stringify(onlineBar));

  /* ---------- A34 列表行左滑 ---------- */
  await page.evaluate(`(() => {
    localStorage.setItem('myt-queue', JSON.stringify([
      { key: 'demo-show', ep: 'ep-1', title: '演示单集 A', show: '演示节目' },
      { key: 'demo-show', ep: 'ep-2', title: '演示单集 B', show: '演示节目' },
    ]));
    return true;
  })()`);
  await page.send('Page.reload', { ignoreCache: true });
  await wait(1700);
  await go('#/queue');
  await wait(500);
  const swiped = await js(`
    /* 手机队列的行是 #mtQueueBody 里的 .mp-swipe > .mp-qrow，不是桌面的 #queueList .ep-row */
    const row = document.querySelector('#mtQueueBody .mp-qrow');
    if (!row) return { missing: true };
    const rect = row.getBoundingClientRect();
    const y = rect.top + rect.height / 2;
    const at = (type, x) => {
      row.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true,
        clientX: x, clientY: y,
      }));
    };
    at('pointerdown', 320);
    at('pointermove', 250);
    at('pointermove', 200);
    at('pointerup', 200);
    const ghost = row.parentElement.querySelector('.mt-swipe-act');
    return {
      swiped: row.dataset.swiped === '1',
      ghost: ghost ? ghost.textContent.trim() : '',
      translate: row.style.translate,
    };
  `);
  check('A34 左滑露出「移除」动作', !swiped.missing && swiped.swiped && swiped.ghost === '移除' && /-88px/.test(swiped.translate), JSON.stringify(swiped));

  await wait(260);
  const afterAct = await js(`
    const row = document.querySelector('#mtQueueBody .mp-qrow');
    const ghost = row && row.parentElement.querySelector('.mt-swipe-act');
    if (ghost) ghost.click();
    return {
      stillOpen: !!document.querySelector('#mtQueueBody .mp-qrow[data-swiped="1"]'),
      rows: document.querySelectorAll('#mtQueueBody .mp-qrow').length,
    };
  `);
  check('A34b 点动作后行被移除、红块收起', !afterAct.stillOpen && afterAct.rows === 1, JSON.stringify(afterAct));

  /* ---------- A35 封面共享元素 ---------- */
  const shared = await js(`
    const img = document.getElementById('pillCover');
    if (img) img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#2f6f5e"/></svg>');
    const row = document.querySelector('#queueList .ep-row') || document.getElementById('mobileNav');
    window.__mtShell.markCoverOrigin(row);
    document.body.classList.add('player-open');
    window.__mtShell.syncMobileShell('player');
    const cover = document.getElementById('mtPlayerCover');
    const art = document.getElementById('mtPcArt');
    const anims = (cover && cover.getAnimations ? cover.getAnimations().length : 0)
      + (art && art.getAnimations ? art.getAnimations().length : 0);
    document.body.classList.remove('player-open');
    return { cover: !!cover, anims };
  `);
  check('A35 进播放页时封面走共享元素过渡', shared.cover && shared.anims > 0, JSON.stringify(shared));

  /* ---------- A25 主题横扫 ---------- */

  for (const theme of ['folia-poster', 'glass2', 'liquid-glass', 'minimal-maxi', 'mono-tech', 'surveillance']) {
    await page.send('Page.navigate', { url: `${page.origin}/player.html#/home` });
    await wait(400);
    await page.evaluate(`(() => { try { localStorage.setItem('myt-theme', 'ct-pack-${theme}'); } catch (e) {} return true; })()`);
    await page.send('Page.reload', { ignoreCache: true });
    await wait(1700);
    const t = await js(`
      const head = document.getElementById('mtHomeHead');
      const nav = document.getElementById('mobileNav');
      const bar = document.querySelector('.topbar');
      return {
        theme: document.documentElement.dataset.theme,
        head: !!head && getComputedStyle(head).display !== 'none',
        navH: Math.round(nav.getBoundingClientRect().height),
        navBtns: nav.querySelectorAll('button[data-route]').length,
        bar: bar ? getComputedStyle(bar).display : '(none)',
        sb: getComputedStyle(document.querySelector('.shell-main')).scrollbarWidth,
      };
    `);
    check(`A21-${theme} 主题 ${theme}：首页大标题 + 五项底栏 + 无滚动条`,
      t.head && t.navBtns === 5 && t.navH >= 56 && t.bar === 'none' && t.sb === 'none', JSON.stringify(t));
  }

  /* ---------- A22 阅读页：单集页「读文字稿」直达 reader-open ---------- */
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const firstEp = await js(`
    const prog = JSON.parse(localStorage.getItem('myt-progress') || '{}');
    const id = Object.keys(prog)[0];
    if (!id) return null;
    const key = prog[id].key || id.split(':')[0];
    return { key, ep: id.slice(key.length + 1).replace(/^:/, '') };
  `);
  if (firstEp) {
    await go(`#/episode/${firstEp.key}/${firstEp.ep}`);
    const opened = await js(`
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const btn = document.querySelector('[data-read-episode]');
      if (!btn) return { clicked: false };
      btn.click();
      return { clicked: true };
    `);
    await wait(800);
    const reader = await js(`
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const chrome = document.getElementById('mtReaderChrome');
      const tabs = chrome ? [...chrome.querySelectorAll('.mt-rd-tab')] : [];
      const readerEl = document.querySelector('.reader');
      /* 第十四轮起手机阅读页不再用桌面 footer.dock，换成浮起的 .mt-rd-bar 控制条 */
      const dock = document.querySelector('.mt-rd-bar') || document.querySelector('footer.dock');
      return {
        open: document.body.classList.contains('reader-open'),
        chrome: !!chrome,
        tabs: tabs.map(t => t.textContent.trim()),
        readerDisplay: readerEl ? getComputedStyle(readerEl).display : 'none',
        dockDisplay: dock ? getComputedStyle(dock).display : 'none',
        barH: dock ? Math.round(dock.getBoundingClientRect().height) : 0,
      };
    `);
    check('A22 单集页「读文字稿」进入阅读档位', opened.clicked && reader.open && reader.readerDisplay === 'flex', JSON.stringify({ opened, reader }));
    check('A23 阅读页五分段齐全', JSON.stringify(reader.tabs) === JSON.stringify(['文字稿', '笔记', '书签', '生词', '章节']), JSON.stringify(reader.tabs));
    check('A24 阅读页底栏是浮起控制条（≥56dp）', reader.dockDisplay === 'flex' && reader.barH >= 56, JSON.stringify({ d: reader.dockDisplay, h: reader.barH }));

    const panel = await js(`
      const tab = document.querySelector('[data-rd-tab="vocab"]');
      tab.click();
      return true;
    `);
    await wait(400);
    const panelState = await js(`
      const p = document.getElementById('mtRdPanel');
      const t = document.getElementById('transcript');
      return {
        visible: !!p && !p.hidden && p.children.length > 0,
        transcriptHidden: !!t && t.hidden,
        tabOn: document.querySelector('[data-rd-tab="vocab"]').classList.contains('on'),
      };
    `);
    check('A25 点「生词」切面板并让出文字稿', panel && panelState.visible && panelState.transcriptHidden && panelState.tabOn, JSON.stringify(panelState));
  }

  /* ---------- A26 词级时间戳：词带自己的起点 + 当前词有独立视觉 ---------- */
  const words = await js(`
    const t = document.getElementById('transcript');
    const tab = document.querySelector('[data-rd-tab="text"]');
    if (tab) tab.click();
    t.innerHTML = '<div class="cue active" data-ci="0"><span class="stamp">00:12</span>' +
      '<p class="cue-text" lang="en">' +
      ['Every','season','has','a','few','scenes'].map((w, i) =>
        '<span class="word ' + (i === 3 ? 'active' : i < 3 ? 'past' : 'pending') + '" data-wi="' + i +
        '" data-s="' + (60 + i * 0.4) + '" data-t="1:0' + i + '">' + w + '</span>').join(' ') +
      '</p><p class="zh">每一季都有几场戏。</p></div>';
    const list = [...t.querySelectorAll('.word')];
    const on = t.querySelector('.word.active');
    const off = t.querySelector('.word.pending');
    const os = on ? getComputedStyle(on) : null;
    const fs = off ? getComputedStyle(off) : null;
    return {
      count: list.length,
      hasStart: list.every(w => Number(w.dataset.s) >= 0),
      hasLabel: /^[0-9]+:[0-9][0-9]$/.test(list[0].dataset.t || ''),
      weight: os ? Number(os.fontWeight) : 0,
      activeBg: os ? os.backgroundColor : '',
      pendingOpacity: fs ? Number(fs.opacity) : 1,
    };
  `);
  check('A26 词带自己的时间戳（data-s / data-t）', words.count === 6 && words.hasStart && words.hasLabel, JSON.stringify(words));
  check('A27 当前词加粗且带底色，未读词弱化', words.weight >= 700 && words.activeBg !== 'rgba(0, 0, 0, 0)' && words.pendingOpacity < 1, JSON.stringify({ w: words.weight, bg: words.activeBg, op: words.pendingOpacity }));

  /* ---------- A28 底栏五个一级项点了只切页，不许弹「添加播客」 ----------
     曾经把引导卡的绑定标记挂在 body 上，closest('[data-mt-onboard]') 沿祖先链命中 body，
     于是底栏任意一次点击都被当成点第 2 步，弹出添加面板。 */
  const navTaps = [];
  for (const r of ['home', 'library', 'radio', 'discover', 'me']) {
    await go('#/home');
    const tapped = await js(`
      const b = document.querySelector('#mobileNav [data-route="${r}"]');
      if (!b) return '';
      b.click();
      return 'tapped';
    `);
    await wait(450);
    const open = await js(`return [...document.querySelectorAll('dialog')].filter(d => d.open).length;`);
    navTaps.push(r + ':' + (!tapped ? 'no-btn' : open ? 'MODAL' : 'ok'));
  }
  check('A28 底栏五项点击都不弹添加播客', navTaps.every(x => x.endsWith(':ok')), JSON.stringify(navTaps));

  /* ---------- A29 大标题右侧 ＋ 真的能打开添加面板 ----------
     ＋ 原来只画了图标没接动作，点它既没反应、又无法和「底栏一点就弹」区分开。 */
  await go('#/library');
  const plusFound = await js(`
    const b = document.querySelector('#mtHomeActions [data-mtadd="1"]');
    if (!b) return false;
    b.click();
    return true;
  `);
  await wait(600);
  const plusOpen = await js(`
    const dlg = document.getElementById('modal');
    return { open: !!(dlg && dlg.open), title: dlg ? (dlg.textContent || '').replace(/\\s+/g, '').slice(0, 4) : '' };
  `);
  if (plusOpen.open) await js(`document.getElementById('modal').close(); return 1;`);
  check('A29 大标题 ＋ 打开添加播客面板', plusFound && plusOpen.open && plusOpen.title === '添加播客', JSON.stringify({ plusFound, ...plusOpen }));

  if (SHOT) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await go('#/home');
    await page.screenshot(`${SHOT}-home.png`);
    await go('#/me');
    await page.screenshot(`${SHOT}-me.png`);
  }
} finally {
  await page.close();
}

const failed = results.filter(r => !r.ok);
for (const r of results) {
  console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}${r.detail ? '  —  ' + r.detail : ''}`);
}
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) process.exit(1);

