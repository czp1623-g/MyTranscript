// 动效自检：内置静态服务器 + Edge headless + CDP。
// 断言的是「动效真的播了」，不是「没报错」：
//   · 触发一次状态变化，在若干时间点采样，计算样式必须真的在变；
//   · 退场克隆层必须在动画结束后被清掉（不能残留）；
//   · FLIP 必须真的从旧位置出发（首帧 transform 非 none）；
//   · 动效关闭时（?motion=0）必须完全不动。
//
// 用法：
//   node motion-check.mjs                      # 全部用例
//   node motion-check.mjs --only=push          # 只跑名字含 push 的
//   node motion-check.mjs --shots D:/tmp/rd    # 额外存中间帧截图
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (name, dflt) => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : dflt; };
const ONLY = argOf('--only', '');
const SHOTS = argOf('--shots', '');
const SERVE_PORT = 8793, CDP_PORT = 9343;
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
const profileDir = path.join(os.tmpdir(), 'myt-motion-profile-' + process.pid + '-' + Date.now());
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

  /* 在页面里装一个采样器：点一下目标元素，然后在若干时间点读指定元素的计算样式。
     返回 { samples: [...], layers: [...], flips: [...] } */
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
    /* 进场类必须在采样期读：等 700ms 后动画早结束、类可能已被后续 paint 覆盖。
       选择器要同时匹配 m-in（无尾连字符）和 m-in-push（有），所以用 [class*="m-in"] */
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

  /* 共享元素门禁：只断言 flips > 0 是不够的 —— 实测「迷你条 → 播放页」会触发 6 次 FLIP，
     其中 5 次是页面里位置一个像素都没变的封面（同名 key 跨实例误配）。
     所以这里断言的是「动了谁」：只允许 cover:* 与 navpill，且每次状态变化最多 1 次。 */
  const flipGate = (name, r, max = 1) => {
    const n = r.stats.flips - r.flipsBefore;
    check(name + ': FLIP 只动共享元素', r.keys.every(k => k === 'navpill' || /^cover:/.test(k)) && n === r.keys.length,
      'keys=' + JSON.stringify(r.keys) + ' delta=' + n);
    check(name + ': FLIP 次数 ≤ ' + max, n <= max, 'delta=' + n);
  };

  /* ---------- 1. 路由 push：首页 → 单集详情 ---------- */
  await goto('only=phone');
  let r = await probe('[data-act="openEp"]', '.body', [0, 60, 160, 320, 600]);
  if (probeOr('push', r)) {
    check('push: 触发了进场动画', r.samples.some(s => s.anim && s.anim !== 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('push: 过程中位移/透明度在变化', new Set(r.samples.map(s => s.op + '|' + s.tf)).size > 1, JSON.stringify(r.samples.map(s => [s.t, s.op, s.tf])));
    check('push: 退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    flipGate('push', r);
  }

  /* ---------- 2. 路由 pop：详情 → 返回 ---------- */
  r = await probe('[data-act="back"]', '.body', [0, 60, 160, 320, 600]);
  if (probeOr('pop', r)) {
    check('pop: 触发了进场动画', r.samples.some(s => s.anim && s.anim !== 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('pop: 退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    flipGate('pop', r);
  }

  /* ---------- 3. 底栏 tab：首页 → 播客（必须从一级页出发） ----------
     规格：底栏切换**内容直接换**，只留底栏选中胶囊 200ms 的滑动。
     断言的是「真的没播」而不是「没报错」：页面本体零动画、零逐项进场、零退场克隆层、FLIP 只剩胶囊一次。 */
  await goto('only=phone');
  r = await probe('.nav button[data-arg="library"]', '.body', [0, 60, 200, 600]);
  if (probeOr('tab', r)) {
    check('tab: 页面本体零动画', r.samples.every(s => !s.anim || s.anim === 'none'), JSON.stringify(r.samples.map(s => s.anim)));
    check('tab: 页面本体无淡入无位移', new Set(r.samples.map(s => s.op + '|' + s.tf)).size === 1, JSON.stringify(r.samples.map(s => [s.t, s.op, s.tf])));
    check('tab: 无列表逐项进场', !r.inClasses.some(c => /m-stagger/.test(c)), JSON.stringify(r.inClasses));
    check('tab: 无旧页退场克隆层', r.layersAfter === 0, 'layers=' + r.layersAfter);
    check('tab: FLIP 只剩底栏胶囊一次', r.stats.flips - r.flipsBefore === 1 && r.keys.length === 1 && r.keys[0] === 'navpill',
      'keys=' + JSON.stringify(r.keys) + ' stats=' + JSON.stringify(r.stats));
  }

  /* ---------- 4. 底栏指示条 FLIP：播客 → 电台（唯一保留的动效） ---------- */
  r = await probe('.nav button[data-arg="radio"]', '.nav button.on .pill', [0, 40, 120, 300, 600]);
  if (probeOr('navpill', r)) {
    const last = r.samples[r.samples.length - 1];
    check('navpill: 选中胶囊位置真的变了', r.samples[0].left !== last.left, JSON.stringify(r.samples.map(s => [s.t, s.left, s.top])));
    check('navpill: FLIP 计数增加', r.stats.flips > r.flipsBefore && r.keys[0] === 'navpill', 'keys=' + JSON.stringify(r.keys));
  }
  /* 胶囊滑动必须短：200ms 减速。读的是 Web Animations 的真实 timing，不是看代码。 */
  const pill = await evaluate(`(() => {
    const P = document.querySelector('.phone');
    const btn = P.querySelector('.nav button[data-arg="discover"]');
    if (!btn) return { error: 'nav discover not found' };
    btn.click();
    const el = P.querySelector('.nav button.on .pill');
    const an = el && el.getAnimations ? el.getAnimations() : [];
    return { n: an.length, dur: an.map(a => a.effect && a.effect.getTiming().duration) };
  })()`);
  check('navpill: 滑动时长 = 200ms', !!pill && pill.n === 1 && pill.dur[0] === 200, JSON.stringify(pill));

  /* ---------- 5. 播放器档位 0 → 1 ---------- */
  await goto('only=phone');
  r = await probe('.minibar', '.pv.pv-cover', [0, 40, 140, 300, 600]);
  if (probeOr('detent01', r)) {
    check('detent01: 播放页从下方滑入', r.samples[0].top > r.samples[r.samples.length - 1].top + 100, JSON.stringify(r.samples.map(s => [s.t, s.top])));
    check('detent01: 迷你条退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    flipGate('detent01', r);
    check('detent01: 迷你条封面 → 播放页封面确实共享', r.keys.length === 1 && /^cover:/.test(r.keys[0] || ''), 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 6. 档位 1 → 0：播放页向下滑出 ---------- */
  r = await probe('.pv-cover .pv-grab [data-act="detent"][data-arg="0"]', '.pv.pv-cover', [0, 40, 140, 300, 600]);
  if (probeOr('detent10', r)) {
    check('detent10: 播放页向下滑出', r.samples[0].top < r.samples[r.samples.length - 1].top - 100, JSON.stringify(r.samples.map(s => [s.t, s.top])));
    flipGate('detent10', r);
  }

  /* ---------- 7. 档位 0 → 2：直接进阅读页 ---------- */
  await goto('only=phone');
  r = await probe('[data-act="read"]', '.pv.pv-read', [0, 40, 140, 300, 600]);
  if (probeOr('detent02', r)) {
    check('detent02: 阅读页从下方滑入', r.samples[0].top > r.samples[r.samples.length - 1].top + 100, JSON.stringify(r.samples.map(s => [s.t, s.top])));
    flipGate('detent02', r);
  }

  /* ---------- 8. Sheet 打开 ---------- */
  await goto('only=phone&state=' + encodeURIComponent(JSON.stringify({ detent: 1 })));
  r = await probe('.pv-sec [data-act="sheet"][data-arg="speed"]', '.sheet', [0, 40, 120, 260, 600]);
  if (probeOr('sheet-open', r)) {
    check('sheet-open: Sheet 从下方滑入', r.samples[0].top > r.samples[r.samples.length - 1].top + 50, JSON.stringify(r.samples.map(s => [s.t, s.top])));
    check('sheet-open: 进场类已挂载', r.inClasses.some(c => /m-in/.test(c)), JSON.stringify(r.inClasses));
    /* 打开 Sheet 什么都没动：修复前这里会触发 12 次跨实例误配的 FLIP。 */
    check('sheet-open: 零 FLIP', r.stats.flips - r.flipsBefore === 0 && r.keys.length === 0, 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 9. Sheet 关闭（退场克隆层） ---------- */
  r = await probe('.sheet-host .scrim', '.m-layer.m-sheet', [0, 40, 120, 260, 600]);
  if (probeOr('sheet-close', r)) {
    check('sheet-close: 退场层出现过', r.samples.some(s => !s.gone), JSON.stringify(r.samples.map(s => s.gone ? 'gone' : [s.t, s.top])));
    check('sheet-close: 退场层已清理', r.layersAfter === 0, 'layers=' + r.layersAfter);
    check('sheet-close: 零 FLIP', r.stats.flips - r.flipsBefore === 0 && r.keys.length === 0, 'keys=' + JSON.stringify(r.keys));
  }

  /* ---------- 10. 动效关闭时完全不动 ---------- */
  await goto('only=phone&motion=0');
  r = await probe('[data-act="openEp"]', '.body', [0, 60, 160, 320, 600]);
  if (probeOr('motion-off', r)) {
    check('motion-off: 关闭后不产生任何动画', new Set(r.samples.map(s => s.op + '|' + s.tf)).size === 1, JSON.stringify(r.samples.map(s => [s.t, s.op, s.tf])));
    check('motion-off: html 带 m-off', await evaluate(`document.documentElement.classList.contains('m-off')`), '');
    check('motion-off: 无残留克隆层', r.layersAfter === 0, 'layers=' + r.layersAfter);
  }

  /* ---------- 10. 静态总览不播动画 ---------- */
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
