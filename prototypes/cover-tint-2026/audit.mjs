// 设计语言审计：把每条路由**可见**的计算样式收成计数表，用「值的分布」找一次性样式。
// 用法：
//   node audit.mjs                # 全部路由，打印 + 写 D:/tmp/ct/audit.json
//   node audit.mjs --route wall   # 只跑一条（调试用）
// 产出：
//   sizes / weights / tracking / radii / shadows / durations 的值→出现次数
//   contrast：真实合成背景后的对比度不达标清单（WCAG AA：<18.66px 要 4.5，大字号 3）
//   raw：不经 var(--token) 的固定颜色（runtime 染色是数据驱动的，单独列）
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const ONLY = argOf('--route', '');
const MAX_BAD = Number(argOf('--max-bad', '0'));
const W = 390, H = 844, DPR = 2;
const SERVE_PORT = 8797, CDP_PORT = 9347;
const root = path.resolve(import.meta.dirname);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

const ROUTES = [
  ['wall', 'only=phone&route=wall'],
  ['wall-tiny', 'only=phone&route=wall&cols=8'],
  ['radio', 'only=phone&route=radio'],
  ['wall-new', 'only=phone&route=wall&seg=shows&wseg=new'],
  ['wall-continue', 'only=phone&route=wall&sheet2=continue'],
  ['library', 'only=phone&route=library'],
  ['discover', 'only=phone&route=discover'],
  ['search', 'only=phone&route=search'],
  ['me', 'only=phone&route=me'],
  ['settings', 'only=phone&route=settings'],
  ['set-play', 'only=phone&pane=play'],
  ['set-reader', 'only=phone&pane=reader'],
  ['show', 'only=phone&route=show&arg=hwmym'],
  ['episode', 'only=phone&route=episode&arg=hwmym'],
  ['station', 'only=phone&route=station&arg=kexp'],
  ['lyrics', 'only=phone&route=lyrics'],
  ['queue', 'only=phone&route=queue'],
  ['downloads', 'only=phone&route=downloads'],
  ['local', 'only=phone&route=local'],
  ['stats', 'only=phone&route=stats'],
  ['video', 'only=phone&route=video'],
  ['plugin', 'only=phone&route=plugin'],
  ['chart', 'only=phone&chart=1'],
  ['line', 'only=phone&line=1'],
  ['sheet2', 'only=phone&sheet2=download'],
  ['notes', 'only=phone&route=notes'],
  ['favorites', 'only=phone&route=favorites'],
  ['inbox', 'only=phone&route=inbox'],
].filter(([id]) => !ONLY || id === ONLY);

/* 页面内：只统计 .phone 里「真的看得见」的元素，避免把演示板外壳算进来 */
const PROBE = `(() => {
  const root = document.querySelector('.phone');
  if (!root) return null;
  const vis = (n) => {
    if (n.closest('[hidden]')) return false;
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    const r = n.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < root.clientHeight;
  };
  const bump = (m, k) => { if (k) m[k] = (m[k] || 0) + 1; };
  const out = { sizes: {}, weights: {}, tracking: {}, radii: {}, shadows: {}, durations: {}, fonts: {}, fg: {}, bg: {}, textSizes: {}, contrast: [], bad: 0, texts: 0, els: 0 };
  const parse = (c) => {
    const m = String(c).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(/[,/\\s]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  const bgOf = (n) => {
    const chain = [];
    for (let p = n; p && p !== document.documentElement; p = p.parentElement) chain.push(parse(getComputedStyle(p).backgroundColor));
    let c = { r: 11, g: 11, b: 15, a: 1 };
    for (let i = chain.length - 1; i >= 0; i--) if (chain[i]) c = over(chain[i], c);
    return c;
  };
  for (const n of root.querySelectorAll('*')) {
    if (!vis(n)) continue;
    out.els++;
    const cs = getComputedStyle(n);
    bump(out.sizes, cs.fontSize);
    bump(out.weights, cs.fontWeight);
    bump(out.tracking, cs.letterSpacing === 'normal' ? '' : cs.letterSpacing);
    bump(out.fonts, cs.fontFamily.split(',')[0].replace(/["']/g, '').trim());
    bump(out.radii, cs.borderRadius);
    if (cs.boxShadow && cs.boxShadow !== 'none') {
      /* 只留形状：颜色会随封面变，数值才是设计语言 */
      bump(out.shadows, cs.boxShadow.replace(/rgba?\\([^)]+\\)/g, 'C').replace(/-?[0-9.]+px/g, (v) => v));
    }
    if (cs.transitionDuration && cs.transitionDuration !== '0s') bump(out.durations, cs.transitionDuration);
    const fg = parse(cs.color); if (fg) bump(out.fg, cs.color);
    const bg = parse(cs.backgroundColor); if (bg && bg.a > 0.02) bump(out.bg, cs.backgroundColor);
    /* 只看自己带文字的节点，子元素另算 */
    const own = [...n.childNodes].filter((c) => c.nodeType === 3 && c.textContent.trim().length > 1).map((c) => c.textContent.trim()).join('');
    if (!own) continue;
    out.texts++;
    bump(out.textSizes, cs.fontSize);
    const bgc = bgOf(n);
    const fgc = over(fg || { r: 255, g: 255, b: 255, a: 1 }, bgc);
    const size = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 700;
    const large = size >= 18.66 || (bold && size >= 14.66);
    const need = large ? 3 : 4.5;
    const cr = ratio(fgc, bgc);
    if (cr < need) { out.bad++; out.contrast.push({ t: own.slice(0, 22), size, w: cs.fontWeight, cr: Math.round(cr * 100) / 100, need, color: cs.color, bg: 'rgb(' + Math.round(bgc.r) + ',' + Math.round(bgc.g) + ',' + Math.round(bgc.b) + ')' }); }
  }
  out.contrast.sort((a, b) => a.cr - b.cr);
  out.contrast = out.contrast.slice(0, 8);
  return out;
})()`;

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(String(req.url || '').split('?')[0]);
  const abs = path.join(root, rel === '/' ? '/index.html' : rel);
  if (!abs.startsWith(root)) { res.writeHead(403).end(); return; }
  fs.readFile(abs, (err, buf) => {
    if (err) { res.writeHead(404).end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(buf);
  });
});
await new Promise((r) => server.listen(SERVE_PORT, '127.0.0.1', r));

const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
if (!edge) { console.error('找不到 Edge'); process.exit(1); }
const profileDir = path.join(os.tmpdir(), 'myt-covertint-audit-' + process.pid);
let child, ws;
try {
  child = spawn(edge, ['--headless=new', `--user-data-dir=${profileDir}`, '--disable-sync', '--no-first-run',
    '--disable-background-networking', '--disable-component-update', '--disable-features=msEdgeIdentity,msEdgeSync,msSingleSignOnService,msImplicitSignin,Translate',
    `--remote-debugging-port=${CDP_PORT}`, '--disable-gpu', `--window-size=${W},${H}`, `--force-device-scale-factor=${DPR}`,
    '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json(); page = list.find((t) => t.type === 'page') || null; } catch {}
    if (!page) await sleep(150);
  }
  if (!page) throw new Error('Edge 调试端口没起来');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: true });

  const merged = { routes: {}, agg: { sizes: {}, textSizes: {}, weights: {}, tracking: {}, radii: {}, shadows: {}, durations: {}, fonts: {}, fg: {}, bg: {} } };
  for (const [id, q] of ROUTES) {
    await send('Page.navigate', { url: `http://127.0.0.1:${SERVE_PORT}/index.html?${q}&_t=${Date.now()}` });
    await sleep(750);
    const r = await evaluate(PROBE);
    if (!r) { console.log(id.padEnd(12), 'NO PROBE'); continue; }
    merged.routes[id] = { els: r.els, texts: r.texts, bad: r.bad, contrast: r.contrast };
    for (const k of Object.keys(merged.agg)) for (const [v, c] of Object.entries(r[k])) merged.agg[k][v] = (merged.agg[k][v] || 0) + c;
    console.log(id.padEnd(12), 'els=' + r.els, 'texts=' + r.texts, 'contrast<AA=' + r.bad);
  }
  fs.mkdirSync('D:/tmp/ct', { recursive: true });
  fs.writeFileSync('D:/tmp/ct/audit.json', JSON.stringify(merged, null, 1));
  const totalTexts = Object.values(merged.routes).reduce((s, r) => s + r.texts, 0);
  const totalBad = Object.values(merged.routes).reduce((s, r) => s + r.bad, 0);
  console.log('\nCONTRAST ' + (totalBad <= MAX_BAD ? 'PASS' : 'FAIL') + ' ' + totalBad + '/' + totalTexts + ' below AA (max-bad=' + MAX_BAD + ')');
  if (totalBad > MAX_BAD) process.exitCode = 1;
  const sortObj = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  for (const k of ['sizes', 'textSizes', 'weights', 'tracking', 'radii', 'durations', 'fonts']) {
    console.log('\n== ' + k + ' ==');
    for (const [v, c] of sortObj(merged.agg[k])) console.log(String(v).padEnd(28), c);
  }
  console.log('\n== shadows (top 12) ==');
  for (const [v, c] of sortObj(merged.agg.shadows).slice(0, 12)) console.log(String(v).slice(0, 70).padEnd(72), c);
  console.log('\n== fixed colors (fg, top 15) ==');
  for (const [v, c] of sortObj(merged.agg.fg).slice(0, 15)) console.log(v.padEnd(30), c);
} finally {
  try { ws?.close(); } catch {}
  try { child?.kill(); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  server.close();
}


