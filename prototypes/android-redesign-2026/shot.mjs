// 原型自检截图：内置静态服务器 + Edge headless + CDP。
// 用法：
//   node shot.mjs --q "only=phone&state={\"route\":\"home\"}" D:/tmp/rd/home.png
//   node shot.mjs --q "frames=0" D:/tmp/rd/board.png --width 1400 --height 1000 --full
//   node shot.mjs --q "only=phone&state={\"detent\":2}" D:/tmp/rd/reader.png --theme dark
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const OUT = args.find(a => /\.png$/i.test(a)) || 'D:/tmp/rd/shot.png';
const argOf = (name, dflt) => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : dflt; };
const W = Number(argOf('--width', 390));
const H = Number(argOf('--height', 844));
const DPR = Number(argOf('--dpr', 2));
const Q = argOf('--q', '');
const WAIT = Number(argOf('--wait', 900));
const FULL = args.includes('--full');
const SERVE_PORT = 8791, CDP_PORT = 9341;
const root = path.resolve(import.meta.dirname);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(String(req.url || '').split('?')[0]);
  const abs = path.join(root, rel === '/' ? '/index.html' : rel);
  if (!abs.startsWith(root)) { res.writeHead(403).end(); return; }
  fs.readFile(abs, (err, buf) => {
    if (err) { res.writeHead(404).end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(buf);
  });
});
await new Promise(r => server.listen(SERVE_PORT, '127.0.0.1', r));

const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
if (!edge) { console.error('找不到 Edge'); process.exit(1); }
const profileDir = path.join(os.tmpdir(), 'myt-redesign-profile-' + process.pid);
/* 清理容错：Edge 子进程可能还没退出，锁住目录时 rmSync 抛 EBUSY；不能让它盖掉截图结果 */
const quietRm = () => { try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} };
let child = null;
let ws;
try {
  quietRm();
  child = spawn(edge, ['--headless=new', `--user-data-dir=${profileDir}`, '--disable-sync', '--no-service-autorun',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--disable-features=msEdgeIdentity,msEdgeSync,msSingleSignOnService,msImplicitSignin,Translate',
    `--remote-debugging-port=${CDP_PORT}`, '--disable-gpu', `--window-size=${W},${H}`,
    `--force-device-scale-factor=${DPR}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });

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
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: W < 700 });
  await send('Page.navigate', { url: `http://127.0.0.1:${SERVE_PORT}/index.html${Q ? '?' + Q : ''}` });
  await sleep(WAIT);

  const info = await evaluate(`(() => {
    const scr = document.querySelector('.phone .screen');
    const de = document.documentElement;
    const overflow = [...document.querySelectorAll('.phone .scroll, .phone .rd-scroll')].map(n => n.scrollWidth - n.clientWidth).filter(x => x > 1);
    const small = [...document.querySelectorAll('.phone button, .phone a, .phone input, .phone select')].filter(n => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32); });
    /* 零滚动条自检：overflow 为 auto/scroll 的元素（含根文档）一个都不许画出滚动条。
       sbRule = 计算样式里 scrollbar-width 不是 none 的元素数（引擎无关，最可靠）；
       sbGutter = 真的被滚动条吃掉的空间（经典滚动条环境才有值，overlay 环境恒 0）。
       sbScroll = 仍可滚动的容器数，用来确保「隐藏的是视觉，不是滚动能力」。 */
    const rule = [];
    let scrollable = 0;
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (!/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) continue;
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) scrollable++;
      if (cs.scrollbarWidth !== 'none') rule.push(el.tagName.toLowerCase() + '.' + String(el.className || '').trim().split(/\\s+/)[0]);
      const gw = el.offsetWidth - el.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
      const gh = el.offsetHeight - el.clientHeight - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
      if (gw > 0.5 || gh > 0.5) rule.push('GUTTER:' + el.tagName.toLowerCase());
    }
    return { frames: document.querySelectorAll('.frame-slot').length, overflow, small: small.length, smallSample: small.slice(0, 6).map(n => (n.className || n.tagName) + ' ' + Math.round(n.getBoundingClientRect().width) + 'x' + Math.round(n.getBoundingClientRect().height)), w: scr ? scr.offsetWidth : 0, h: scr ? scr.offsetHeight : 0, theme: de.dataset.theme || '', sbRule: rule.length ? rule : 0, sbRoot: getComputedStyle(de).scrollbarWidth !== 'none' ? 1 : 0, sbScroll: scrollable, rootOverflowX: de.scrollWidth - de.clientWidth };
  })()`);
  console.log('info', JSON.stringify(info));
  const EVAL = argOf('--eval', '');
  if (EVAL) console.log('eval', JSON.stringify(await evaluate(EVAL)));

  let shot;
  if (FULL) {
    const m = await send('Page.getLayoutMetrics');
    const size = m.result.cssContentSize || m.result.contentSize;
    shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } });
  } else {
    shot = await send('Page.captureScreenshot', { format: 'png' });
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('ok', OUT, errors.length ? '\nERRORS:\n' + errors.join('\n') : '(无控制台报错)');
} finally {
  try { ws && ws.close(); } catch {}
  if (child) { try { child.kill(); } catch {} }
  const closed = new Promise(r => server.close(r));
  server.closeAllConnections?.();
  await closed;
  quietRm();
}
