// 动效自检：内置静态服务器 + Edge headless + CDP。
// 断言的是「动效真的播了」，不是「没报错」：
//   · 触发一次状态变化，在若干时间点采样，计算样式必须真的在变；
//   · 退场克隆层必须在动画结束后被清掉（不能残留）；
//   · FLIP 必须真的从旧位置出发，且只动共享元素（封面 / 底栏选中块）；
//   · 动效关闭时（?motion=0）必须完全不动；
//   · 右侧静态总览零动画。
//
// 用法：
//   node motion-check.mjs                      # 全部用例
//   node motion-check.mjs --only=push          # 只跑名字含 push 的
//   node motion-check.mjs --shots D:/tmp/ct    # 额外存中间帧截图
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (name, dflt) => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : dflt; };
const ONLY = argOf('--only', '');
const SERVE_PORT = 8796, CDP_PORT = 9346;
const root = path.resolve(import.meta.dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(String(req.url || '').split('?')[0]);
  const abs = path.join(root, rel === '/' ? '/index.html' : rel);
  if (!abs.startsWith(root)) { res.writeHead(403).end(); return; }
  fs.readFile(abs, (err, buf) => {
    if (err) { res.writeHead(404).end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/json', 'cache-control': 'no-store' }).end(buf);
  });
});
await new Promise(r => server.listen(SERVE_PORT, '127.0.0.1', r));

const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
if (!edge) { console.error('找不到 Edge'); process.exit(1); }
const profileDir = path.join(os.tmpdir(), 'myt-covertint-motion-' + process.pid + '-' + Date.now());
/* 清理要容错：Edge 子进程可能还没完全退出，锁住目录时 rmSync 会抛 EBUSY。
   清理失败不影响结论（profile 在系统临时目录），不能让它盖掉测试结果。 */
const quietRm = () => { try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 留给系统回收 */ } };
let child = null, ws;
const results = [];
let failed = 0;

try {
  quietRm();
  child = spawn(edge, ['--headless=new', `--user-data-dir=${profileDir}`, '--disable-sync', '--no-service-autorun',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--disable-features=msEdgeIdentity,msEdgeSync,msSingleSignOnService,msImplicitSignin,Translate',
    `--remote-debugging-port=${CDP_PORT}`, '--disable-gpu', '--window-size=390,844',
    '--force-device-scale-factor=2', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      page = list.find(t => t.type === 'page') || null;
    } catch { /* 端口还没起 */ }
    if (!page) await sleep(150);
  }
  if (!page) throw new Error('Edge 调试端口没起来');

  ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Runtime.exceptionThrown') errors.push('EXC ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('CONSOLE ' + msg.params.args.map(a => a.value || a.description).join(' '));
  });
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  const goto = async (q) => {
    await send('Page.navigate', { url: `http://127.0.0.1:${SERVE_PORT}/index.html?${q}` });
    await sleep(700);
  };
  const st = (o) => 'state=' + encodeURIComponent(JSON.stringify(o));

  /* 在页面里装一个采样器：点一下目标元素，然后在若干时间点读指定元素的计算样式。 */
  const probe = (clickSel, watchSel, times) => evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const btn = P.querySelector(${JSON.stringify(clickSel)});
    if (!btn) return { error: 'click target not found: ' + ${JSON.stringify(clickSel)} };
    const raf = () => new Promise(r => requestAnimationFrame(() => r()));
    const read = () => {
      const n = P.querySelector(${JSON.stringify(watchSel)});
      if (!n) return null;
      const cs = getComputedStyle(n);
      const r = n.getBoundingClientRect();
      return { op: +cs.opacity, tf: cs.transform, anim: cs.animationName, left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const samples = [];
    const flipsBefore = window.MYT_MOTION.stats().flips;
    btn.click();
    const t0 = performance.now();
    for (const t of ${JSON.stringify(times)}) {
      while (performance.now() - t0 < t) await raf();
      samples.push(Object.assign({ t: Math.round(performance.now() - t0) }, read() || { gone: true }));
    }
    /* 进场类必须在采样期读：等 700ms 后动画早结束、类可能已被后续 paint 覆盖。 */
    const inNow = [...P.querySelectorAll('[class*="m-in"],[class*="m-out"],[class*="m-stagger"],[class*="m-pop"]')].map(n => n.className).slice(0, 8);
    await new Promise(r => setTimeout(r, 700));
    return {
      samples,
      inClasses: inNow,
      layersAfter: P.querySelectorAll('.m-layer').length,
      keys: window.MYT_MOTION.lastKeys(),
      flipsBefore,
      stats: window.MYT_MOTION.stats(),
    };
  })()`);

  const check = (name, cond, detail) => {
    if (ONLY && !name.includes(ONLY)) return;
    const ok = !!cond;
    if (!ok) failed++;
    results.push({ name, ok, detail });
    console.log((ok ? '  ok   ' : '  FAIL ') + name + (detail ? '  ' + detail : ''));
  };
  /* 探针本身失败（选择器没抓到）要单独报出来，不能静默当成「动效没播」 */
  const probeOr = (name, r) => {
    if (r && r.error) { check(name + ': 探针可用', false, r.error); return false; }
    check(name + ': 探针可用', !!(r && r.samples), '');
    return !!(r && r.samples);
  };

  /* 共享元素门禁：只断言 flips > 0 是不够的 —— 同名 key 跨实例误配会让一堆「位置一个像素都没变」
     的封面也挂上飞行动画。所以这里断言的是「动了谁」：只允许 cover:* 与 tabpill。 */
  const flipGate = (name, r, max = 1) => {
    const n = r.stats.flips - r.flipsBefore;
    check(name + ': FLIP 只动共享元素', r.keys.every(k => k === 'tabpill' || /^cover:/.test(k)) && n === r.keys.length,
      'keys=' + JSON.stringify(r.keys) + ' delta=' + n);
    check(name + ': FLIP 次数 ≤ ' + max, n <= max, 'delta=' + n);
  };

  /* ---------- 1. 路由 push：节目页 → 播客播放页（文字稿/封面） ---------- */
  await goto('only=phone&route=show&arg=hwmym');
  let r = await probe('[data-pod-play]', '.body', [0, 60, 160, 320, 600]);
  if (probeOr('push', r)) {
    check('push: 触发了进场动画', r.samples.some(s => s.anim && s.anim !== 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('push: 过程中位移/透明度在变化', new Set(r.samples.map(s => s.op + '|' + s.tf)).size > 1, JSON.stringify(r.samples.map(s => [s.t, s.op, s.tf])));
    check('push: 退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    flipGate('push', r);
    check('push: 迷你胶囊封面 → 文字稿头部封面确实共享', r.keys.length === 1 && /^cover:/.test(r.keys[0] || ''), 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 2. 路由 pop：播放封面 → 节目页 ---------- */
  r = await probe('[data-mtpc-close]', '.body', [0, 60, 160, 320, 600]);
  if (probeOr('pop', r)) {
    check('pop: 触发了进场动画', r.samples.some(s => s.anim && s.anim !== 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('pop: 退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    flipGate('pop', r);
  }

  /* ---------- 3. 底栏 tab：播客 → 电台（必须从一级页出发） ----------
     规格：底栏切换**内容直接换**，只留底栏选中块 200ms 的滑动。
     断言的是「真的没播」而不是「没报错」。 */
  await goto('only=phone&route=wall&dock=tabs');
  r = await probe('#mobileNav button[data-route="radio"]', '.body', [0, 60, 200, 600]);
  if (probeOr('tab', r)) {
    check('tab: 页面本体零动画', r.samples.every(s => !s.anim || s.anim === 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('tab: 页面本体无淡入无位移', new Set(r.samples.map(s => s.op + '|' + s.tf)).size === 1, JSON.stringify(r.samples.map(s => [s.t, s.op, s.tf])));
    check('tab: 无列表逐项进场', !r.inClasses.some(c => /m-stagger/.test(c)), JSON.stringify(r.inClasses));
    check('tab: 无旧页退场克隆层', r.layersAfter === 0, 'layers=' + r.layersAfter);
    check('tab: FLIP 只剩底栏选中块一次', r.stats.flips - r.flipsBefore === 1 && r.keys.length === 1 && r.keys[0] === 'tabpill',
      'keys=' + JSON.stringify(r.keys) + ' stats=' + JSON.stringify(r.stats));
  }

  /* ---------- 4. 底栏选中块 FLIP：电台 → 搜索（唯一保留的动效） ---------- */
  r = await probe('#mobileNav button[data-route="search"]', '#mobileNav button.active > span', [0, 40, 120, 300, 600]);
  if (probeOr('tabpill', r)) {
    const last = r.samples[r.samples.length - 1];
    check('tabpill: 选中块位置真的变了', r.samples[0].left !== last.left, JSON.stringify(r.samples.map(s => [s.t, s.left, s.top])));
    check('tabpill: FLIP 计数增加', r.stats.flips > r.flipsBefore && r.keys[0] === 'tabpill', 'keys=' + JSON.stringify(r.keys));
  }
  /* 动的是「深色选中块」，不是图标：三个图标的 left 在整段滑动里必须原地不动。
     这条是 2026-12-07 的 G1 回归——那之前 data-flip 挂在图标上，切标签时图标整颗滑过去。 */
  const iconXs = await evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const xs = () => Array.from(P.querySelectorAll('#mobileNav button[data-route] svg')).map(s => Math.round(s.getBoundingClientRect().left));
    const before = xs();
    const btn = P.querySelector('#mobileNav button[data-route="radio"]');
    if (!btn) return { error: 'radio tab missing' };
    btn.click();
    const track = [];
    for (let i = 0; i < 5; i++) { track.push(xs()); await wait(40); }
    return { before, track };
  })()`);
  check('tabpill: 三个图标原地不动', !!iconXs && !iconXs.error && iconXs.track.every(t => t.join() === iconXs.before.join()),
    JSON.stringify(iconXs));
  /* 选中块滑动必须短：200ms 减速。读的是 Web Animations 的真实 timing，不是看代码。 */
  const pill = await evaluate(`(() => {
    const P = document.querySelector('.phone');
    const btn = P.querySelector('#mobileNav button[data-route="wall"]');
    if (!btn) return { error: 'nav wall button not found' };
    btn.click();
    const el = P.querySelector('#mobileNav button.active > span');
    const an = el && el.getAnimations ? el.getAnimations() : [];
    return { n: an.length, dur: an.map(a => a.effect && a.effect.getTiming().duration) };
  })()`);
  check('tabpill: 滑动时长 = 200ms', !!pill && pill.n === 1 && pill.dur[0] === 200, JSON.stringify(pill));

  /* ---------- 5. 底栏展开：标签栏从下方进场 ---------- */
  await goto('only=phone&route=wall&dock=compact');
  r = await probe('footer.dock button[data-act="dock"]', '#mobileNav', [0, 40, 120, 260, 600]);
  if (probeOr('dock-open', r)) {
    check('dock-open: 标签栏有进场动画', r.samples.some(s => s.anim && s.anim !== 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('dock-open: 零 FLIP', r.stats.flips - r.flipsBefore === 0 && r.keys.length === 0, 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 6. 底栏收起：退场克隆层（展开态下再点一次当前标签 = 收起） ---------- */
  r = await probe('#mobileNav button.active', '.m-layer.m-tabbar', [0, 40, 120, 260, 600]);
  if (probeOr('dock-close', r)) {
    check('dock-close: 退场层出现过', r.samples.some(s => !s.gone), JSON.stringify(r.samples.map(s => s.gone ? 'gone' : [s.t, s.top])));
    check('dock-close: 退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    check('dock-close: 零 FLIP', r.stats.flips - r.flipsBefore === 0 && r.keys.length === 0, 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 6.5 底栏二级菜单必须「看得出来在进场」（G5） ----------
     用户两次说「还是没有出现动画」，所以这里不读代码、读时间线：
     面板必须是 0.26s、期间出现 0<opacity<0.9 的中间帧、首帧比末帧低（从底栏抬起）。 */
  await goto('only=phone&route=wall');
  const dm = await evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const key = P.querySelector('[data-dockkey="library"]');
    if (!key) return { error: 'dock key missing' };
    key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: 39, clientY: 797 }));
    await wait(505);
    const el = () => P.querySelector('.dockmenu');
    const frames = [];
    for (let i = 0; i < 9; i++) {
      const m = el();
      if (!m) { frames.push(null); }
      else {
        const cs = getComputedStyle(m);
        frames.push([i * 30, +(+cs.opacity).toFixed(2), Math.round(m.getBoundingClientRect().top), m.getAnimations().map(a => Math.round(a.currentTime || 0))[0] || 0]);
      }
      await wait(30);
    }
    return { frames, dur: el() ? getComputedStyle(el()).animationDuration : null };
  })()`);
  check('menu-enter: 面板动画 260ms', !!dm && dm.dur === '0.26s', dm && dm.dur);
  check('menu-enter: 有半透明中间帧', !!dm && dm.frames.some(f => f && f[1] > 0 && f[1] < 0.9), JSON.stringify(dm && dm.frames));
  check('menu-enter: 从底栏抬起（首帧更低）', !!dm && dm.frames[1] && dm.frames[dm.frames.length - 1] && dm.frames[1][2] > dm.frames[dm.frames.length - 1][2],
    JSON.stringify(dm && dm.frames.map(f => f && f[2])));

  /* ---------- 6.6 返回要回到「来的地方」，形态不许被重置（G6/G7） ---------- */
  await goto('only=phone&route=me&dock=tabs');
  const setFlow = await evaluate(`(() => {
    const P = document.querySelector('.phone');
    const sc = () => P.querySelector('.screen');
    const click = el => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    click(sc().querySelector('[data-route="settings"]'));
    const went = sc().dataset.route;
    click(sc().querySelector('[data-act="back"]'));
    return { went, back: sc().dataset.route };
  })()`);
  check('flow-settings: 从我的进设置，返回回我的', !!setFlow && setFlow.went === 'settings' && setFlow.back === 'me', JSON.stringify(setFlow));

  await goto('only=phone&route=wall&dock=tabs&dockmenu=library');
  const gridFlow = await evaluate(`(() => {
    const P = document.querySelector('.phone');
    const sc = () => P.querySelector('.screen');
    const first = () => { const b = sc().querySelector('.body').firstElementChild; return b ? b.className : null; };
    const click = el => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const out = {};
    click(P.querySelector('[data-dockmenu-act="libgrid"]'));
    out.grid = first();
    click(sc().querySelector('.mp-pcell'));
    out.show = sc().dataset.route;
    click(sc().querySelector('[data-act="back"]'));
    out.gridBack = first();
    click(P.querySelector('#mobileNav button[data-route="wall"]'));
    out.tabAgain = first();
    return out;
  })()`);
  check('flow-grid: 节目页返回仍是网格', !!gridFlow && gridFlow.show === 'show' && /mlib-search/.test(gridFlow.gridBack || ''), JSON.stringify(gridFlow));
  check('flow-grid: 点底栏不重置回封面墙', !!gridFlow && /mlib-search/.test(gridFlow.tabAgain || ''), JSON.stringify(gridFlow));

  /* G8/G9：播客栏是 tab 根 —— 标题是纯文本（没有 ‹ 假返回、没有 ▾ 装饰箭头），
     回封面墙只走长按左钮菜单的「封面墙」一行，这条路必须真能走通。 */
  await goto('only=phone&route=wall&dock=tabs&dockmenu=library');
  const gridTitle = await evaluate(`(() => {
    const P = document.querySelector('.phone');
    const sc = () => P.querySelector('.screen');
    const t = () => sc().querySelector('.hdr-title');
    P.querySelector('[data-dockmenu-act="libgrid"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const inGrid = !!sc().querySelector('.mp-pcell');
    t() && t().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return { inGrid, tag: t() ? t().tagName : null, act: !!(t() && t().getAttribute('data-act')),
      svg: !!(t() && t().querySelector('svg')), stillGrid: !!sc().querySelector('.mp-pcell') };
  })()`);
  check('flow-grid: 标题没有 ‹ 也没有装饰箭头', !!gridTitle && gridTitle.inGrid && gridTitle.stillGrid &&
    !gridTitle.act && !gridTitle.svg && gridTitle.tag === 'H1', JSON.stringify(gridTitle));

  const wallBack = await evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const sc = () => P.querySelector('.screen');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const click = el => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    click(P.querySelector('[data-dockmenu-act="libgrid"]'));
    const grid = !!sc().querySelector('.mp-pcell');
    const key = P.querySelector('[data-dockkey="library"]');
    key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: 39, clientY: 797 }));
    await wait(505);
    const menu = !!P.querySelector('.dockmenu');
    click(P.querySelector('[data-dockmenu-act="wall"]'));
    await wait(60);
    return { grid, menu, wall: !!sc().querySelector('.wall'), menuLeft: !!P.querySelector('.dockmenu') };
  })()`);
  check('flow-grid: 长按菜单「封面墙」能从网格回墙', !!wallBack && wallBack.grid && wallBack.menu && wallBack.wall && !wallBack.menuLeft, JSON.stringify(wallBack));

  /* ---------- 7. 顶部分段切换（内容换页，不换路由） ---------- */
  await goto('only=phone&route=wall&seg=shows');
  r = await probe('.mp-chip[data-act="seg"][data-arg="eps"]', '.mp-rows', [0, 40, 120, 300, 600]);
  if (probeOr('seg', r)) {
    check('seg: 触发了淡入', r.samples.some(s => s.anim && s.anim !== 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('seg: 零 FLIP', r.stats.flips - r.flipsBefore === 0 && r.keys.length === 0, 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 8. Toast 出现与自动消失 ---------- */
  /* 触发源用底栏「搜索」长按菜单的「清空最近搜索」：它是界面上真实存在、一定会 toast 的行
     （原来点的 [data-act="toast"] 是演示板上的占位按钮，早就不在 .phone 里）。 */
  await goto('only=phone&route=wall&dockmenu=search');
  const toast = await evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const btn = P.querySelector('[data-dockmenu-act="searchclear"]');
    if (!btn) return { error: 'toast trigger not found' };
    btn.click();
    await new Promise(r => setTimeout(r, 120));
    const shown = P.querySelectorAll('.toast').length;
    await new Promise(r => setTimeout(r, 2100));
    return { shown, left: P.querySelectorAll('.toast').length, layers: P.querySelectorAll('.m-layer').length };
  })()`);
  check('toast: 出现后自动消失且无残留', !!toast && toast.shown === 1 && toast.left === 0 && toast.layers === 0, JSON.stringify(toast));

  /* ---------- 9. 封面墙平移不触发动效引擎（它是原地改值） ---------- */
  await goto('only=phone');
  const wallPan = await evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const w = P.querySelector('.wall');
    if (!w) return { error: 'wall not found' };
    const before = window.MYT_MOTION.stats();
    const cells = w.querySelector('.wall-cells');
    const first = cells.firstElementChild ? cells.firstElementChild.getAttribute('data-arg') : null;
    w.dispatchEvent(new WheelEvent('wheel', { deltaX: 240, deltaY: 180, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 60));
    const after = window.MYT_MOTION.stats();
    return { layers: after.layers - before.layers, flips: after.flips - before.flips, stillWall: !!P.querySelector('.wall'), first };
  })()`);
  check('wall: 平移不产生退场层与 FLIP', !!wallPan && wallPan.stillWall && wallPan.layers === 0 && wallPan.flips === 0, JSON.stringify(wallPan));

  /* ---------- 10. 动效关闭时完全不动 ---------- */
  await goto('only=phone&motion=0&route=show&arg=hwmym');
  r = await probe('[data-pod-play]', '.body', [0, 60, 160, 320, 600]);
  if (probeOr('motion-off', r)) {
    check('motion-off: 关闭后不产生任何动画', new Set(r.samples.map(s => s.op + '|' + s.tf)).size === 1, JSON.stringify(r.samples.map(s => [s.t, s.op, s.tf])));
    check('motion-off: html 带 m-off', await evaluate(`document.documentElement.classList.contains('m-off')`), '');
    check('motion-off: 无残留克隆层', r.layersAfter === 0, 'layers=' + r.layersAfter);
  }

  /* ---------- 11. 静态总览不播动画 ---------- */
  await goto('frames=1');
  const frameAnim = await evaluate(`(() => {
    const bad = [];
    document.querySelectorAll('.frame-box *').forEach(n => {
      const cs = getComputedStyle(n);
      if (cs.animationName && cs.animationName !== 'none') bad.push(n.className + ' -> ' + cs.animationName);
    });
    return bad.length;
  })()`);
  check('frames: 静态总览零动画', frameAnim === 0, 'animated=' + frameAnim);

  /* ---------- 12. 系统「减少动效」下，菜单出现仍必须是渐变而不是瞬现 ---------- */
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await goto('only=phone&route=wall');
  const dmReduce = await evaluate(`(async () => {
    const P = document.querySelector('.phone');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const key = P.querySelector('[data-dockkey="library"]');
    if (!key) return { error: 'dock key missing' };
    key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: 39, clientY: 797 }));
    await wait(505);
    const m = P.querySelector('.dockmenu');
    if (!m) return { error: 'menu missing' };
    const dur = getComputedStyle(m).animationDuration;
    const track = [];
    for (let i = 0; i < 5; i++) { track.push(+(+getComputedStyle(m).opacity).toFixed(2)); await wait(30); }
    return { dur, track };
  })()`);
  check('menu-enter: 减少动效下仍有 120ms 淡入', !!dmReduce && dmReduce.dur === '0.12s' && dmReduce.track.some(o => o > 0 && o < 1),
    JSON.stringify(dmReduce));
  await send('Emulation.setEmulatedMedia', { features: [] });

  check('console: 无报错', errors.length === 0, errors.join(' | '));

  console.log('\n' + (failed ? `FAILED ${failed}/${results.length}` : `ALL PASS ${results.length}`));
} finally {
  try { ws && ws.close(); } catch {}
  if (child) { try { child.kill(); } catch {} }
  const closed = new Promise(r => server.close(r));
  server.closeAllConnections?.();
  await closed;
  quietRm();
}
process.exit(failed ? 1 : 0);
