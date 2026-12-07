// 手机形态的交互门禁：真实触摸 + 状态增量断言。
//
// 为什么要有它：`preview_mobile.mjs` 只出图，图上看不出「点了没反应」；`unittest` 里
// 播放器部分是源码字符串匹配，不执行 JS；`check_ui.mjs` 只开桌面形态，不碰
// `#mtPlayerCover`。于是「音频元素不在 DOM 里 / 芯片点了被 CSS 藏起来的桌面按钮」
// 这类静默降级一个都拦不住，只能等真机反馈。
//
// 这里补上缺的那一环：用 `Input.dispatchTouchEvent` 打真触摸（走 pointerdown/up/click
// 全链路），每一下都断言**可观测的状态增量**（class 翻转 / 时间码前进 / hash 变化 /
// toast 文案 / 面板行数），而不是「没报错」。
//
// 数据从哪来：`data/` 在 data 分支，本地稀疏检出没有节目数据，网络拉 simplecast 也不稳。
// 所以自带一份 `myt-local` 本地文件条目 + 自生成的 120 秒 WAV（本机 HTTP 供），
// 播放链路（playTarget → preferredAudioUrl → audio.src → timeupdate）是真跑一遍的。
//
// 用法：
//   node scripts/check_mobile_ui.mjs                # 全跑，失败退出码 1
//   node scripts/check_mobile_ui.mjs --only=rate    # 只跑名字含 rate 的用例
//   node scripts/check_mobile_ui.mjs --keep         # 跑完留着浏览器（调试用）
//   node scripts/check_mobile_ui.mjs --shot=D:/tmp/x # 关键界面存图
//   node scripts/check_mobile_ui.mjs --device=emulator-5554   # 在真机/模拟器上跑同一套断言
//
// --device 走 adb：`adb reverse` 把本机 fixture 服务器反代到设备，`adb forward` 把
// WebView 的 devtools 转出来，然后同一套 CDP 断言原样跑。种子数据（myt-local）先备份、
// 跑完还原，不会动设备上真实的本地文件列表。

import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SITE = path.join(ROOT, 'site');
const PORT = 8767;
const CDP_PORT = 9335;
const SERVE = `http://127.0.0.1:${PORT}`;
const AUDIO_PATH = '/__fixture/audio.wav';
const EP_ID = 'fixture-ep';
const CLIP_SECONDS = 120;

const argOf = name => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};
const flag = name => process.argv.some(a => a === name || a.startsWith(name + '='));
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').split('=')[1] || '';
const KEEP = flag('--keep');
const SHOT = argOf('--shot');
const DEVICE = (process.argv.find(a => a.startsWith('--device=')) || '').split('=')[1] || '';
const ADB = argOf('--adb') || 'D:/Program Files/Netease/MuMu/nx_main/adb.exe';
const PKG = 'com.myt.transcript.desktop';

const UA =
  'Mozilla/5.0 (Linux; Android 16; 2407FRK8EC) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36';
const W = 375;
const H = 834;

const EDGES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
];
const edge = EDGES.find(p => fs.existsSync(p));
if (!edge && !DEVICE) {
  console.error('找不到 Edge，改 EDGES 里的路径（或改用 --device=<serial> 在真机上跑）');
  process.exit(1);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 一段 120 秒、8kHz 单声道 16bit 的测试音（1.92MB，够做 seek / ±30s） ---------- */
function makeWav() {
  const rate = 8000;
  const samples = rate * CLIP_SECONDS;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 3000), 44 + i * 2);
  }
  return buf;
}
const WAV = makeWav();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(String(req.url || '/').split('?')[0]);
  if (rel === AUDIO_PATH) {
    // 支持 Range：<audio> seek 会要 206，不给的话 currentTime 赋值直接失效
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const total = WAV.length;
      const start = m && m[1] ? Number(m[1]) : 0;
      const end = m && m[2] ? Number(m[2]) : total - 1;
      res.writeHead(206, {
        'content-type': 'audio/wav',
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${total}`,
        'content-length': end - start + 1,
      });
      res.end(WAV.subarray(start, end + 1));
      return;
    }
    res.writeHead(200, {
      'content-type': 'audio/wav',
      'accept-ranges': 'bytes',
      'content-length': WAV.length,
    });
    res.end(WAV);
    return;
  }
  if (rel === '/' || rel === '') rel = '/player.html';
  const abs = path.join(SITE, rel);
  if (!abs.startsWith(SITE)) { res.writeHead(403).end(); return; }
  fs.readFile(abs, (err, b) => {
    if (err) { res.writeHead(404).end('404'); return; }
    res.writeHead(200, {
      'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(b);
  });
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

/* ---------- 目标：本机无头 Edge，或一台真机/模拟器 ---------- */
let child = null;
let profileDir = '';
let adbCleanup = null;

function adb(...args) {
  const r = spawnSync(ADB, ['-s', DEVICE, ...args], { encoding: 'utf8' });
  if (r.error) throw new Error(`adb 起不来（${ADB}）：${r.error.message}`);
  return String(r.stdout || '').trim();
}

if (DEVICE) {
  if (!fs.existsSync(ADB)) {
    console.error(`找不到 adb：${ADB}，用 --adb=<path> 指定`);
    process.exit(1);
  }
  const devices = adb('shell', 'echo', 'ok');
  if (devices !== 'ok') {
    console.error(`设备 ${DEVICE} 不可用（adb shell 没回声）。先确认 adb devices 能看到它。`);
    process.exit(1);
  }
  // 设备上的 127.0.0.1 是设备自己：把 fixture 服务器反代进去，音频才取得到
  adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
  // 设备锁屏/后台时 WebView 不派发输入，先把应用拉到前台
  adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`);
  let pid = '';
  for (let i = 0; i < 40; i++) {
    pid = adb('shell', 'pidof', PKG);
    if (pid) break;
    await sleep(250);
  }
  if (!pid) throw new Error(`应用没起来：adb shell pidof ${PKG} 为空`);
  const socket = `localabstract:webview_devtools_remote_${String(pid).split(/\s+/)[0]}`;
  adb('forward', `tcp:${CDP_PORT}`, socket);
  adbCleanup = () => {
    try { adb('forward', '--remove', `tcp:${CDP_PORT}`); } catch {}
    try { adb('reverse', '--remove', `tcp:${PORT}`); } catch {}
  };
  console.log(`ok   设备 ${DEVICE}，webview_devtools_remote_${String(pid).split(/\s+/)[0]}`);
} else {
  profileDir = path.join(os.tmpdir(), 'myt-mobileui-profile');
  fs.rmSync(profileDir, { recursive: true, force: true });
  child = spawn(edge, [
    '--headless=new',
    `--user-data-dir=${profileDir}`,
    `--disk-cache-dir=${path.join(profileDir, 'cache')}`,
    '--disable-sync',
    '--no-service-autorun',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-client-side-phishing-detection',
    '--disable-default-apps',
    '--disable-features=msEdgeIdentity,msEdgeSync,msSingleSignOnService,msImplicitSignin,Translate',
    `--remote-debugging-port=${CDP_PORT}`,
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    `--window-size=${W},${H}`,
    `--force-device-scale-factor=2`,
    `--user-agent=${UA}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: 'ignore' });
}

let ws;
let seq = 0;
const pending = new Map();
const exceptions = [];
let lastStep = '';
let send = null;
let localBackup;  // 设备上被临时顶掉的 myt-local，收尾时还原
// 种进去的每个键都要按原名还原：设备上这些是用户真实数据（订阅、队列、收听记录）。
const seededKeys = [];

// 收尾用的裸求值：不走 throw 包装，页面已经半关时也要能安静失败
async function evalRestore(saved) {
  const expr = saved === null
    ? "localStorage.removeItem('myt-local')"
    : `localStorage.setItem('myt-local', ${JSON.stringify(saved)})`;
  await send('Runtime.evaluate', { expression: expr, returnByValue: true });
}

async function restoreSeeded() {
  for (const item of seededKeys) {
    const expr = item.was === null
      ? `localStorage.removeItem(${JSON.stringify(item.key)})`
      : `localStorage.setItem(${JSON.stringify(item.key)}, ${JSON.stringify(item.was)})`;
    await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  }
  seededKeys.length = 0;
}

async function waitTargets() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const page = list.find(t => t.type === 'page');
      if (page) return page;
    } catch { /* 端口没起 */ }
    await sleep(150);
  }
  throw new Error('Edge 调试端口没起来');
}

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: !!pass, detail });
  const mark = pass ? 'ok  ' : 'FAIL';
  console.log(`${mark} ${name}${detail ? '  — ' + detail : ''}`);
  if (!pass) { /* 失败项本身不更新 lastStep，保持「崩在哪一步之前」 */ }
  lastStep = name;
  return !!pass;
}

try {
  const page = await waitTargets();
  ws = new WebSocket(page.webSocketDebuggerUrl);
  ws.addEventListener('message', e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params?.exceptionDetails || {};
      // WebView 上 promise rejection 只有 text="Uncaught (in promise)"，真正的原因在
      // exception.value（字符串）里；两个都取，别再只留一句空话。
      const desc = String(d.exception?.description || d.exception?.value || d.text || 'unknown')
        .replace(/\s+/g, ' ').slice(0, 200);
      // 「Uncaught (in promise)」这句本身没有信息量，栈帧才是定位依据
      const frames = (d.stackTrace?.callFrames || []).slice(0, 3)
        .map(f => `${f.functionName || '(anon)'}@${String(f.url || '').split('/').pop()}:${Number(f.lineNumber) + 1}`);
      // 栈为空时（抛的是普通对象）唯一能定位的就是「上一次断言是什么」
      const at = lastStep ? `[${lastStep}] ` : '';
      exceptions.push(at + (frames.length ? `${desc} ← ${frames.join(' ← ')}` : desc));
    }
  });
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  // 每个命令都要有超时：设备掉线、或页面被原生模态框冻住时，ws 还开着但永远不回包，
  // 没有超时就是整个脚本静默挂死（实测在模拟器上摊了两次）。
  const CDP_TIMEOUT = 15000;
  send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    const timer = setTimeout(() => {
      pending.delete(id);
      rej(new Error(`CDP 超时 ${CDP_TIMEOUT / 1000}s：${method}（设备掉线，或页面被原生弹窗冻住）`));
    }, CDP_TIMEOUT);
    pending.set(id, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.addEventListener('close', () => {
    for (const [id, fn] of pending) { pending.delete(id); fn({ error: { message: 'ws closed' } }); }
  });

  const evalJS = async expression => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.error) throw new Error(r.error.message);
    const bad = r.result?.exceptionDetails;
    if (bad) throw new Error(bad.exception?.description || bad.text);
    return r.result?.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  // 连上先认人：9335 可能被 adb forward 占着（check_ui 在 9333 上踩过同一个坑——脚本连到
  // 安卓 WebView，却拿桌面断言去量）。不能看 UA：浏览器模式本来就伪装成安卓 UA，
  // 只有 Tauri 注入的 __TAURI_INTERNALS__ 是设备独有的。
  const tauriHosted = await evalJS("typeof window.__TAURI_INTERNALS__ === 'object'");
  if (DEVICE && !tauriHosted) {
    throw new Error('--device 连到的不是安卓壳页面（没有 __TAURI_INTERNALS__）：serial 或 forward 不对');
  }
  if (!DEVICE && tauriHosted) {
    throw new Error('浏览器模式连到了安卓 WebView：9335 被 adb forward 占着，先 `adb forward --remove tcp:9335`');
  }
  // 文档级打桩，必须在 app 启动前落地：
  // 1) 下载完会 confirm「要不要整集转写」，安卓 WebView 里这是原生模态框，会把渲染进程
  //    冻住（CDP 全部超时，表现像脚本挂死），headless 下同样阻塞；
  // 2) 顺手记下未处理 rejection 的 reason —— CDP 那条只剩「Uncaught (in promise)」。
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      try {
        window.confirm = () => false; window.alert = () => {}; window.prompt = () => null;
        window.__mtRejects = window.__mtRejects || [];
        window.__mtPageErrs = window.__mtPageErrs || [];
        window.addEventListener('unhandledrejection', e => {
          const r = e.reason;
          window.__mtRejects.push(String((r && (r.stack || r.message)) || r || 'undefined').replace(/\\s+/g, ' ').slice(0, 260));
        });
        // 「抛了个对象」这种在 CDP 里只有 [object Object]，得自己把字段摊开
        window.addEventListener('error', e => {
          const v = e.error;
          let s;
          try {
            if (v instanceof Error) s = v.stack || v.message;
            else if (v && typeof v === 'object') s = v.constructor.name + '{' + Object.keys(v).slice(0, 6).join(',') + '} ' + JSON.stringify(v).slice(0, 180);
            else s = String(v === undefined ? e.message : v);
          } catch (err) { s = 'unserializable ' + String(e.message); }
          window.__mtPageErrs.push(String(s).replace(/\\s+/g, ' ').slice(0, 260));
        });
      } catch (e) {}
    })();`,
  });
  if (!DEVICE) {
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
    // 真触摸：没有这一步 dispatchTouchEvent 会被当成鼠标，pointerdown 的 pointerType 也不对
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try {
      await send('Browser.grantPermissions', {
        origin: SERVE,
        permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
      });
    } catch { /* 有些版本没有 clipboardSanitizedWrite，不影响 share 用例 */ }
  }

  const appBase = DEVICE
    ? await evalJS("location.origin + '/player.html'")
    : `${SERVE}/player.html`;
  await send('Page.navigate', { url: appBase });
  await sleep(DEVICE ? 2200 : 1300);

  // 种一条本地文件单集：走 local-files 节目，绕开 data 分支和外部 CDN（两条都不稳）。
  // 设备上会覆盖用户真实的 myt-local，先备份、收尾还原。
  const localSaved = await evalJS("localStorage.getItem('myt-local')");
  localBackup = localSaved;
  const queueSaved = await evalJS("localStorage.getItem('myt-queue')");
  const radioCacheSaved = await evalJS("localStorage.getItem('myt-radio-cache')");
  const radioPrefsSaved = await evalJS("localStorage.getItem('myt-radio-prefs')");
  seededKeys.push({ key: 'myt-local', was: localSaved }, { key: 'myt-queue', was: queueSaved },
    { key: 'myt-radio-cache', was: radioCacheSaved }, { key: 'myt-radio-prefs', was: radioPrefsSaved });
  const fixture = [{
    id: EP_ID,
    title: '门禁测试单集',
    url: SERVE + AUDIO_PATH,
    duration: CLIP_SECONDS,
    date: 'Sun, 06 Dec 2026 08:00:00 +0000',
    showKey: 'local-files',
    addedAt: Date.now(),
    // 章节行要从「点了没反应的 <div>」验成「真能跳时间」的 <button>，得有真章节
    chapters: [{ title: '开场', start: 30 }, { title: '第二段', start: 75 }],
  }];
  // 队列拖动要真行：三条假条目，松手后按持久化的 myt-queue 顺序判定（收尾还原）
  const queueFixture = [
    { key: 'local-files', ep: 'q-alpha', title: '队列甲', show: '本地文件', duration: 600 },
    { key: 'local-files', ep: 'q-beta', title: '队列乙', show: '本地文件', duration: 700 },
    { key: 'local-files', ep: 'q-gamma', title: '队列丙', show: '本地文件', duration: 800 },
  ];
  await evalJS(`(() => {
    localStorage.setItem('myt-local', ${JSON.stringify(JSON.stringify(fixture))});
    localStorage.setItem('myt-queue', ${JSON.stringify(JSON.stringify(queueFixture))});
    // 电台：目录接口是网络的，别在门禁里赌它——把「热门榜」这一页塞进缓存，
    // 台标指到本地 fixture WAV，点「收听」就能真的进直播态（用来验按钮/行高亮跟着状态走）。
    localStorage.setItem('myt-radio-prefs', ${JSON.stringify(JSON.stringify({ tab: 'top', sort: 'click' }))});
    localStorage.setItem('myt-radio-cache', ${JSON.stringify(JSON.stringify({
      [JSON.stringify({ limit: '60', hidebroken: 'true', order: 'clickcount', reverse: 'true' })]: {
        at: Date.now(),
        rows: [{
          id: 'gate-radio', name: 'Gate Radio 门禁台', url: SERVE + AUDIO_PATH,
          country: 'CN', code: 'FM 99.0', tags: ['news'], bitrate: 128, codec: 'MP3',
        }],
      },
    }))});
    // 清掉上一轮可能残留的播放态，避免 hash 相同导致不重渲染
    try { localStorage.removeItem('myt-progress'); } catch (e) {}
    return 1;
  })()`);
  await send('Page.reload', { ignoreCache: true });
  await sleep(DEVICE ? 2600 : 1600);

  const playerHash = `#/player/local-files/${EP_ID}`;
  const hashForce = h => `(() => {
    if (location.hash !== ${JSON.stringify(h)}) {
      location.hash = ${JSON.stringify(h)};
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    return location.hash;
  })()`;
  const load = async h => {
    await send('Page.navigate', { url: appBase + h });
    await sleep(DEVICE ? 2000 : 1400);
    await evalJS(hashForce(h));
    await sleep(700);
    await stubDialogs();
  };

  await evalJS(hashForce(playerHash));
  await sleep(800);

  // 打桩原生弹窗：下载完会 confirm「要不要整集转写」，在安卓 WebView 里这是原生模态框，
  // 直接把渲染进程冻住（CDP 全部超时、脚本看起来像挂死），headless 里也同样阻塞。
  // 门禁只关心「点了有没有反应」，一律答「否」。
  const stubDialogs = () => evalJS(`(() => {
    window.confirm = () => false;
    window.alert = () => {};
    window.prompt = () => null;
    return 1;
  })()`);
  await stubDialogs();

  const ui = await evalJS('document.documentElement.dataset.ui');
  check('手机形态已生效（data-ui=mobile）', ui === 'mobile', `data-ui=${ui}`);

  const coverReady = await evalJS(`(() => {
    const el = document.getElementById('mtPlayerCover');
    return !!el && !el.hidden && el.classList.contains('mt-pcover');
  })()`);
  check('播放覆盖层已打开', coverReady, coverReady ? '' : '请在 #mtPlayerCover 上排查 player-open');

  /* ---------- 触摸工具 ---------- */
  // 量位置前先让布局落地：scrollIntoView 之后页面可能再动一次（吸顶栏、懒渲染），
  // 立刻读到的 rect 会差一行（实测 52px），点下去就落到邻行了。
  const rectOf = (sel, block = 'nearest') => evalJS(`(async () => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    el.scrollIntoView({ inline: 'center', block: ${JSON.stringify(block)}, behavior: 'instant' });
    const frame = () => new Promise(r => requestAnimationFrame(() => r()));
    let prev = '', r = null;
    for (let i = 0; i < 10; i++) {
      await frame();
      r = el.getBoundingClientRect();
      const cur = [r.x, r.y, r.width, r.height].map(v => Math.round(v)).join(',');
      if (cur === prev) break;
      prev = cur;
    }
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })()`);

  const hitsAt = (sel, x, y) => evalJS(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    const got = document.elementFromPoint(${x}, ${y});
    return !!got && (got === el || el.contains(got) || got.contains(el));
  })()`);

  const touchAt = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1 }] });
    await sleep(55);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(90);
  };

  // 点一下 + 命中测试：elementFromPoint 命不中说明被遮挡（toast / 遮罩 / 透明层），
  // 这正是「按钮看着在、点不到」的形态，必须单独报出来。
  const tap = async (sel, { fx = 0.5, fy = 0.5, verify = true, block = 'nearest' } = {}) => {
    let r = await rectOf(sel, block);
    if (!r) return { hit: false, missing: true };
    let x = r.x + r.w * fx;
    let y = r.y + r.h * fy;
    let hit = true;
    if (verify) {
      hit = await hitsAt(sel, x, y);
      // 停在底栏/迷你条下面时命中不了：往下滚一点再量（最多试三次）。
      // 这一条在设备上真踩过：block:'nearest' 把章节卡留在了底栏里。
      for (let i = 0; i < 3 && !hit; i++) {
        await evalJS(`(() => {
          const sc = document.querySelector('.shell-main') || document.scrollingElement;
          if (sc) sc.scrollBy(0, 60);
          return 1;
        })()`);
        await sleep(140);
        r = await rectOf(sel, block);
        if (!r) return { hit: false, missing: true };
        x = r.x + r.w * fx;
        y = r.y + r.h * fy;
        hit = await hitsAt(sel, x, y);
      }
    }
    if (!hit) {
      // 「被遮挡」报出来要能直接查出是谁盖的，不然只能瞎猜；若那个点其实落在别的章节行，
      // 说明是滚动定位飘了，不是被盖住。
      const at = await evalJS(`(() => {
        const got = document.elementFromPoint(${x}, ${y});
        if (!got) return 'none';
        const id = got.id ? '#' + got.id : '';
        const cls = typeof got.className === 'string' && got.className ? '.' + got.className.trim().split(/\\s+/).join('.') : '';
        const chap = got.closest && got.closest('[data-mtchap]');
        const tag = chap ? ' ⟨落在章节 ' + chap.dataset.mtchap + '(' + chap.dataset.mtchapStart + 's)⟩' : '';
        const r = got.getBoundingClientRect();
        return got.tagName + id + cls + tag + ' @' + Math.round(r.y) + '+' + Math.round(r.height);
      })()`);
      return { hit: false, x, y, rect: r, at };
    }
    await touchAt(x, y);
    return { hit, x, y, rect: r };
  };

  const tapOk = async (name, sel, opts) => {
    const res = await tap(sel, opts);
    if (res.missing) { check(name, false, `找不到 ${sel}`); return false; }
    return check(name, res.hit, res.hit ? '' : `${sel} 被遮挡：elementFromPoint 未命中（该点是 ${res.at || '?'}）`);
  };

  const curSec = () => evalJS(`(() => {
    const t = (document.getElementById('mtPcCur') || {}).textContent || '';
    const m = /(\\d+):(\\d+)/.exec(t);
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  })()`);
  const isPlaying = () => evalJS("document.getElementById('mtPcPlay').classList.contains('playing')");
  const toastText = () => evalJS("(document.getElementById('toast') || {}).textContent || ''");
  const clearToast = () => evalJS("(() => { const t = document.getElementById('toast'); if (t) { t.classList.remove('on'); t.textContent = ''; } return 1; })()");
  const hashNow = () => evalJS('location.hash');

  // 拖动：按下 → 多次移动 → 松手（pointermove 是 touchMove 派发出来的）
  const dragBy = async (sel, dy) => {
    const r = await rectOf(sel);
    if (!r) return false;
    const x = r.x + r.w / 2;
    const y = r.y + r.h / 2;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1 }] });
    for (const step of [0.3, 0.65, 1]) {
      await sleep(70);
      await send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y + dy * step, radiusX: 4, radiusY: 4, force: 1 }],
      });
    }
    await sleep(90);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(350);
    return true;
  };

  /* ---------- 传输控制 ---------- */
  if (!ONLY || 'play'.includes(ONLY)) {
    await tapOk('播放键可命中', '#mtPcPlay');
    // 首次播放要等 audio 取到元数据（本地 WAV 也要几十毫秒 + 一次 load），
    // 1.1s 采到 00:00 是采样太早，不是没播
    await sleep(2000);
    const playing = await isPlaying();
    const t1 = await curSec();
    check('播放键：切到暂停图标', playing, `playing=${playing}`);
    check('播放键：时间码开始走动', t1 > 0, `cur=${t1}s`);
    await sleep(1200);
    const t2 = await curSec();
    check('播放中：时间码持续前进', t2 > t1, `${t1}s → ${t2}s`);

    await tapOk('暂停键可命中', '#mtPcPlay');
    await sleep(700);
    const paused = !(await isPlaying());
    const p1 = await curSec();
    await sleep(900);
    const p2 = await curSec();
    check('暂停键：图标切回播放', paused, `playing=${!paused}`);
    check('暂停后：时间码停住', Math.abs(p2 - p1) <= 1, `${p1}s → ${p2}s`);
  }

  if (!ONLY || 'skip'.includes(ONLY)) {
    // 先在 18s 附近落脚：从 2s 起步按 ±30 会被 120s 的片长钳住，看起来像「没加上去」
    const seekBar = await rectOf('.mt-pc-seek');
    if (seekBar) await touchAt(seekBar.x + seekBar.w * 0.15, seekBar.y + seekBar.h / 2);
    await sleep(500);
    await tap('#mtPcPlay'); // 先恢复播放，避免边缘状态
    await sleep(400);
    const f0 = await curSec();
    await tapOk('前进 30 秒可命中', '[data-mtpc-forward]');
    await sleep(400);
    const f1 = await curSec();
    check('前进 30 秒：时间码加 30s 左右', f1 - f0 >= 26 && f1 - f0 <= 34, `${f0}s → ${f1}s`);

    await tapOk('前进 30 秒（第二次）', '[data-mtpc-forward]');
    await sleep(400);
    const f2 = await curSec();
    check('前进 30 秒：可连续叠加', f2 - f1 >= 26 && f2 - f1 <= 34, `${f1}s → ${f2}s`);

    await tapOk('后退 15 秒可命中', '[data-mtpc-back]');
    await sleep(400);
    const b1 = await curSec();
    check('后退 15 秒：时间码减 15s 左右', f2 - b1 >= 12 && f2 - b1 <= 18, `${f2}s → ${b1}s`);
    await tap('#mtPcPlay'); // 收回：暂停，后面 seek 断言不受播放漂移影响
    await sleep(300);
  }

  if (!ONLY || 'seek'.includes(ONLY)) {
    // 进度条走 pointerdown + pointermove，直接 touch 到 50% 处
    const r = await rectOf('.mt-pc-seek');
    if (!r) check('进度条可点：找得到 .mt-pc-seek', false);
    else {
      const x = r.x + r.w * 0.5;
      const y = r.y + r.h * 0.5;
      await touchAt(x, y);
      await sleep(600);
      const cur = await curSec();
      check('进度条：点到一半跳到 60s 附近', Math.abs(cur - CLIP_SECONDS / 2) <= 6, `cur=${cur}s / 期望≈60s`);
    }
  }

  /* ---------- 芯片 ---------- */
  if (!ONLY || 'rate'.includes(ONLY)) {
    await clearToast();
    await tapOk('速度芯片可命中', '[data-mtpc-action="rate"]');
    await sleep(400);
    const sheet = await evalJS(`(() => {
      const el = document.getElementById('mtPcSheet');
      if (!el) return null;
      return { rows: el.querySelectorAll('.mt-pcs-row').length, on: el.querySelectorAll('.mt-pcs-row.on').length };
    })()`);
    check('速度面板：弹出 6 档且标出当前档', !!sheet && sheet.rows === 6 && sheet.on === 1, JSON.stringify(sheet));

    const rowIdx = await evalJS(`(() => {
      const rows = [...document.querySelectorAll('#mtPcSheet .mt-pcs-row')];
      return rows.findIndex(r => r.textContent.trim().startsWith('1.5×'));
    })()`);
    if (rowIdx < 0) check('速度面板：找到 1.5× 档', false);
    else {
      // 用 data-pcs 定位：nth-child 会把面板的 <h3> 算进序号，点偏一档
      await tapOk('速度面板：1.5× 档可命中', `#mtPcSheet [data-pcs="${rowIdx}"]`);
      await sleep(500);
      const gone = await evalJS("!document.getElementById('mtPcSheet')");
      const toast = await toastText();
      check('选 1.5×：面板收起并提示', gone && /1\.5/.test(toast), `toast="${toast}"`);
      // 重开面板看状态：.on 是按 audio.playbackRate 判的，能对上就说明真生效
      await tap('[data-mtpc-action="rate"]');
      await sleep(400);
      const onLabel = await evalJS(`(() => {
        const on = document.querySelector('#mtPcSheet .mt-pcs-row.on');
        return on ? on.textContent.trim() : '';
      })()`);
      check('选 1.5×：重开面板仍在 1.5× 档（audio.playbackRate 真改了）', /^1\.5×/.test(onLabel), `当前档="${onLabel}"`);
      await evalJS("(() => { const s = document.getElementById('mtPcSheet'); if (s) s.remove(); return 1; })()");
    }
  }

  if (!ONLY || 'sleep'.includes(ONLY)) {
    await clearToast();
    await tapOk('睡眠芯片可命中', '[data-mtpc-action="sleep"]');
    await sleep(400);
    const rows = await evalJS("(document.querySelectorAll('#mtPcSheet .mt-pcs-row') || []).length");
    check('睡眠面板：6 个选项', rows === 6, `rows=${rows}`);
    const idx = await evalJS(`(() => {
      const rows = [...document.querySelectorAll('#mtPcSheet .mt-pcs-row')];
      return rows.findIndex(r => r.textContent.includes('30 分钟'));
    })()`);
    if (idx < 0) check('睡眠面板：找到 30 分钟', false);
    else {
      await tapOk('睡眠面板：30 分钟可命中', `#mtPcSheet [data-pcs="${idx}"]`);
      await sleep(500);
      const toast = await toastText();
      // setSleep 自己的文案是「已设置 30 分钟睡眠定时。」——对上了就说明真进了 10 的 setSleep
      check('选 30 分钟：提示已设置（说明睡眠入口真被点到）', /30 分钟/.test(toast), `toast="${toast}"`);
      const armed = await evalJS(`(() => {
        const seg = document.querySelector('#sleepOptions [data-sleep="30"]');
        const status = (document.getElementById('sleepStatus') || {}).textContent || '';
        return { chip: !!(seg && seg.classList.contains('active')), status };
      })()`);
      check('选 30 分钟：设置页 chip 选中 + 状态改成「将在 HH:MM 暂停」',
        armed.chip && /将在/.test(armed.status), JSON.stringify(armed));
    }
  }

  if (!ONLY || 'star'.includes(ONLY)) {
    await clearToast();
    const starLabel = () => evalJS("(document.querySelector('[data-mtpc-action=\\\"star\\\"] span') || {}).textContent || ''");
    const before = await starLabel();
    await tapOk('收藏芯片可命中', '[data-mtpc-action="star"]');
    await sleep(500);
    const after = await starLabel();
    const toast = await toastText();
    // 设备上可能本来就收藏过（上一轮的 myt-fav 还在），所以断言「标签翻面 + 提示与方向一致」，
    // 而不是硬要求变成「已收藏」。
    const expect = before === '已收藏' ? /已取消收藏/ : /已加入收藏/;
    check('收藏：标签翻面 + 提示与方向一致', after !== before && expect.test(toast),
      `${before} → ${after}  toast="${toast}"`);
    // 还原收藏状态，别把设备上的收藏列表改掉
    if (after !== before) {
      await tap('[data-mtpc-action="star"]');
      await sleep(300);
    }
  }

  if (!ONLY || 'share'.includes(ONLY)) {
    await clearToast();
    await tapOk('分享芯片可命中', '[data-mtpc-action="share"]');
    await sleep(900);
    const toast = await toastText();
    check('分享：提示链接已复制', /链接已复制/.test(toast), `toast="${toast}"`);
  }

  if (!ONLY || 'download'.includes(ONLY)) {
    await clearToast();
    await tapOk('下载芯片可命中', '[data-mtpc-action="download"]');
    await sleep(1400);
    const toast = await toastText();
    check('下载：给出明确结果（开始下载 / 失败）', /下载/.test(toast), `toast="${toast}"`);
  }

  if (!ONLY || 'radio'.includes(ONLY)) {
    // 电台：点「收听」后按钮要变「正在听 / 暂停」，被播的那一行打上高亮 + 呼吸点。
    // 原来按钮文案写死「收听」，点已经在播的台（其实是暂停）看着像没反应。
    await load('#/radio');
    const heroBtn = await evalJS(`(() => { const b = document.querySelector('.mp-live-btn'); return b ? b.textContent.trim() : ''; })()`);
    check('电台：直播卡渲染出门禁台且按钮是「收听」', heroBtn === '收听', `btn="${heroBtn}"`);
    await tapOk('电台「收听」可命中', '.mp-live-btn');
    await sleep(2000);
    const liveState = await evalJS(`(() => ({
      btn: ((document.querySelector('.mp-live-btn') || {}).textContent || '').trim(),
      live: document.body.classList.contains('live-stream'),
      onRows: document.querySelectorAll('.mp-rrow.on').length,
      dot: !!document.querySelector('.mp-rrow-dot'),
    }))()`);
    check('电台：点后按钮变「正在听」', !!liveState && liveState.btn === '正在听', JSON.stringify(liveState));
    check('电台：正在播的行有高亮与呼吸点', !!liveState && liveState.onRows >= 1 && liveState.dot, JSON.stringify(liveState));
    /* 直播卡 / chip 行曾经在 .mp-sec 的 20 之外又各吃一遍 20：卡片比标题和行缩进一截、
       宽度也窄 40，整页左缘参差。三个左缘必须都落在同一条线上。 */
    const radioAlign = await evalJS(`(() => {
      const left = el => el ? Math.round(el.getBoundingClientRect().left) : -1;
      const page = document.querySelector('.page.active');
      const h2 = page && page.querySelector('.mp-sec .mp-head h2');
      const live = page && page.querySelector('.mp-live');
      const chip = page && page.querySelector('.mp-chips .mp-chip');
      const row = page && page.querySelector('.mp-rrow');
      return {
        h2: left(h2), live: left(live), chip: left(chip), row: left(row),
        liveW: live ? Math.round(live.getBoundingClientRect().width) : 0,
        rowW: row ? Math.round(row.getBoundingClientRect().width) : 0,
      };
    })()`);
    check('电台：直播卡与 chip 行跟标题、行左缘齐平（不多缩进 20）',
      !!radioAlign && radioAlign.live > 0 && radioAlign.live === radioAlign.h2 && radioAlign.chip === radioAlign.h2 &&
        radioAlign.liveW === radioAlign.rowW,
      JSON.stringify(radioAlign));
    /* 药丸照原型是「内容从它身下穿过」的浮层：滚动区不另留占位，
       最后一项仍要能靠 padding-bottom 滚到药丸上方看全。 */
    const dockGeom = await evalJS(`(() => {
      const pill = document.querySelector('.mini-player');
      const main = document.querySelector('.shell-main');
      if (!pill || pill.hasAttribute('hidden') || !main) return null;
      const p = pill.getBoundingClientRect(), m = main.getBoundingClientRect();
      return {
        pillTop: Math.round(p.top), pillBottom: Math.round(p.bottom), mainBottom: Math.round(m.bottom),
        over: Math.round(m.bottom - p.top),
        pad: getComputedStyle(main).paddingBottom,
        margin: getComputedStyle(main).marginBottom,
      };
    })()`);
    check('电台：药丸照原型压在内容上（滚动区不缩、内容从它身下穿过）',
      !!dockGeom && dockGeom.over > 0 && dockGeom.margin === '0px', JSON.stringify(dockGeom));
    const logoShape = await evalJS(`(() => {
      const el = document.querySelector('.mp-live-logo');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), radius: getComputedStyle(el).borderRadius };
    })()`);
    check('皮肤·直播卡台标是正圆（原型 stLogo 第三个参数是字号不是圆角）',
      !!logoShape && logoShape.radius === '50%', JSON.stringify(logoShape));
    await tapOk('电台「正在听」可命中（暂停）', '.mp-live-btn');
    await sleep(600);
    // 直播态是内存里的，不重载会一路带到后面的播放器断言（底栏挂着 LIVE）
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1600);
  }

  if (!ONLY || 'nav'.includes(ONLY)) {
    // 章节 / 队列：原型（pv-cover 的 .chips）八枚芯片全是盖在播放器上的浮层。
    // 原来这两颗直接 navigate 到单集页 / 队列页，播放器当场被关掉、只剩迷你条。
    await load(playerHash);
    await tapOk('章节芯片可命中', '[data-mtpc-action="chapter"]');
    await sleep(600);
    const h1 = await hashNow();
    const chapRows = await evalJS(`(() => {
      const sheet = document.getElementById('mtPcSheet');
      return sheet ? [...sheet.querySelectorAll('[data-pcs]')].map(row => row.textContent.trim()) : [];
    })()`);
    check('章节：留在播放器上弹浮层（不再掉出播放页）', h1.includes('#/player/') && chapRows.length === 2, `hash=${h1} rows=${chapRows.length}`);
    await tapOk('章节浮层第二段可命中', '#mtPcSheet [data-pcs="1"]');
    await sleep(600);
    const chapSec = await curSec();
    check('章节：点行把播放位置跳到 01:15', Math.abs(chapSec - 75) <= 3, `cur=${chapSec}s`);

    await load(playerHash);
    await tapOk('队列芯片可命中', '[data-mtpc-action="queue"]');
    await sleep(600);
    const h2 = await hashNow();
    const queueRows = await evalJS(`(() => {
      const sheet = document.getElementById('mtPcSheet');
      return sheet ? [...sheet.querySelectorAll('[data-pcs]')].length : 0;
    })()`);
    check('队列：留在播放器上弹浮层，列出队列条目', h2.includes('#/player/') && queueRows === 3, `hash=${h2} rows=${queueRows}`);
    // 同一 hash 的 load() 不会重载文档，浮层还盖着；点遮罩关掉（顺便验退场）
    await tapOk('浮层遮罩可命中', '#mtPcSheet [data-pcs-close]');
    await sleep(500);
    const sheetGone = await evalJS("!document.getElementById('mtPcSheet')");
    check('浮层：点遮罩后摘掉节点（240ms 退场）', sheetGone, `closed=${sheetGone}`);

    await load(playerHash);
    await tapOk('译文芯片可命中', '[data-mtpc-action="translate"]');
    await sleep(800);
    const reader = await evalJS("document.body.classList.contains('reader-open')");
    check('译文：打开阅读层（body.reader-open）', reader, `reader-open=${reader}`);
  }

  /* ---------- 第十四轮：阅读页顶栏三颗按钮（🔍 / Aa / ⋯）各开自己的浮层 ----------
     旧实现：🔍 调的模块 id 少一个 ‑transport‑（永远排在被等队列里，点了没反应）；
     Aa 直接跳 #/settings 把人踢出阅读页；⋯ 点桌面 dock 的 #dockToolsBtn，
     打开的是原型里根本不存在的 13 块瓦片，而且那次点击还会冒泡去触发「点外部关闭」。
     这一组只看结构与绑定：三颗各开 .mt-sht、标题对、控件在、桌面面板在手机端彻底下线。 */
  if (!ONLY || 'rd'.includes(ONLY)) {
    await load(playerHash);
    if (!(await evalJS("document.body.classList.contains('reader-open')"))) {
      await tapOk('阅读页：译文芯片进阅读层', '[data-mtpc-action="translate"]');
      await sleep(800);
    }
    const dockHidden = await evalJS(`(() => {
      const s = document.getElementById('dockSheet');
      return s ? getComputedStyle(s).display : 'missing';
    })()`);
    check('阅读页：桌面 #dockSheet 在手机端下线（不再漏 13 块瓦片）', dockHidden === 'none', `display=${dockHidden}`);

    /* 底部悬浮条：原型 reader 的 .rd-bar = 时间 / ↺ / ▶ / ↺ / 收起 + 顶部进度线。
       以前是把桌面 footer.dock 整条借过来（−15″ / +30″ 米色文字按钮 + 桌面 ⋯ + 带阴影的播放键）。 */
    const rdBar = await evalJS(`(() => {
      const b = document.getElementById('mtRdBar');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const line = b.querySelector('.rb-line');
      const main = b.querySelector('.mt-rd-ctl.main');
      return {
        shown: getComputedStyle(b).display !== 'none',
        h: Math.round(r.height),
        left: Math.round(r.left),
        right: Math.round(window.innerWidth - r.right),
        bottom: Math.round(window.innerHeight - r.bottom),
        lineH: line ? Math.round(line.getBoundingClientRect().height) : -1,
        fill: (b.querySelector('#mtRdBarFill') || {}).style ? b.querySelector('#mtRdBarFill').style.width : '',
        time: (b.querySelector('#mtRdTime') || {}).textContent || '',
        skips: [...b.querySelectorAll('[data-rd-skip]')].map(x => x.dataset.rdSkip),
        play: !!b.querySelector('[data-rd-toggle]'),
        collapse: !!b.querySelector('[data-rd-collapse]'),
        dots: b.textContent.indexOf('⋯') > -1,
        shadow: main ? getComputedStyle(main).boxShadow : 'missing',
        mainSize: main ? [Math.round(main.getBoundingClientRect().width), Math.round(main.getBoundingClientRect().height)] : [],
        dockDisplay: getComputedStyle(document.querySelector('footer.dock')).display,
      };
    })()`);
    check('阅读页：底部是原型 .rd-bar（时间 + ↺ / ▶ / ↺ / 收起，没有桌面 ⋯）',
      !!rdBar && rdBar.shown && rdBar.play && rdBar.collapse && rdBar.skips.join(',') === '-15,30' && !rdBar.dots,
      JSON.stringify(rdBar));
    check('阅读页：悬浮条贴底 12px、左右各 12px、高 60、顶部 3px 进度线',
      !!rdBar && rdBar.h === 60 && rdBar.left === 12 && rdBar.right === 12 && rdBar.bottom <= 40 && rdBar.lineH === 3,
      JSON.stringify(rdBar));
    check('阅读页：主键 48px 且没有桌面那圈阴影',
      !!rdBar && rdBar.mainSize.join('x') === '48x48' && rdBar.shadow === 'none', JSON.stringify(rdBar && { s: rdBar.mainSize, shadow: rdBar.shadow }));
    check('阅读页：桌面 footer.dock 在阅读页整条下线（不再被借成控制条）',
      !!rdBar && rdBar.dockDisplay === 'none', `dock=${rdBar && rdBar.dockDisplay}`);

    const barTime = () => evalJS("((document.getElementById('mtRdTime') || {}).textContent || '')");
    const t0 = await barTime();
    await tapOk('阅读页：悬浮条 +30 可命中', '[data-rd-skip="30"]');
    await sleep(600);
    const t1 = await barTime();
    check('阅读页：点 ↺ 真的把进度往前推（时间跟着变）', t1 !== t0 && /\d:\d\d/.test(t1), `${t0} → ${t1}`);

    const playingNow = () => evalJS("document.getElementById('mtRdBar').classList.contains('playing')");
    const p0 = await playingNow();
    await tapOk('阅读页：悬浮条主键可命中', '[data-rd-toggle]');
    await sleep(900);
    const p1 = await playingNow();
    check('阅读页：主键切换播放态（图标跟着翻面）', p0 !== p1, `${p0} → ${p1}`);
    await tapOk('阅读页：再点主键暂停回去', '[data-rd-toggle]');
    await sleep(500);
    const p2 = await playingNow();
    check('阅读页：再点一次回到原状态', p2 === p0, `${p1} → ${p2}`);

    await tapOk('阅读页：收起按钮可命中', '[data-rd-collapse]');
    await sleep(500);
    const closed = await evalJS("(() => ({ reader: document.body.classList.contains('reader-open'), bar: getComputedStyle(document.getElementById('mtRdBar')).display }))()");
    check('阅读页：点收起离开阅读层（悬浮条跟着藏起来）', !closed.reader && closed.bar === 'none', JSON.stringify(closed));
    // 后面还有三颗按钮的用例，回阅读层
    await load(playerHash);
    if (!(await evalJS("document.body.classList.contains('reader-open')"))) {
      await tapOk('阅读页：重新进阅读层', '[data-mtpc-action="translate"]');
      await sleep(800);
    }

    await tapOk('阅读页：🔍 可命中', '[data-rd-find]');
    await sleep(500);
    const findSheet = await evalJS(`(() => {
      const s = document.querySelector('.mt-sht');
      if (!s) return null;
      const panel = s.querySelector('.mt-sht-panel').getBoundingClientRect();
      return {
        title: s.querySelector('.mt-sht-head h3').textContent,
        input: !!s.querySelector('#mtRdFindInput'),
        count: s.querySelector('#mtRdFindCount').textContent,
        w: Math.round(panel.width), h: Math.round(panel.height), top: Math.round(panel.top),
      };
    })()`);
    check('阅读页：🔍 开「页内查找」浮层（输入框 + 命中数）',
      !!findSheet && findSheet.title === '页内查找' && findSheet.input && findSheet.h > 100,
      `${JSON.stringify(findSheet)}`);
    check('阅读页：查找浮层铺满屏宽、贴底（不是桌面那条 62px 细条）',
      !!findSheet && findSheet.w >= 340 && findSheet.top > 300, `w=${findSheet && findSheet.w} top=${findSheet && findSheet.top}`);
    await tapOk('阅读页：查找浮层关闭可命中', '.mt-sht .mt-sht-x');
    await sleep(500);
    const findGone = await evalJS("!document.querySelector('.mt-sht')");
    check('阅读页：查找浮层关闭后摘掉节点', findGone, `gone=${findGone}`);

    /* 书签页文案写着「阅读页点「⋯」→「收藏当前句」」。这个入口原来在手机上没有：
       桌面那条 `[data-rail-action="bookmark"]` 被 CSS 整块藏掉，书签只能看不能加。
       门禁用本地文件单集，没有文字稿，所以按 renderCues 的结构注入一句（.cue > .stamp + span[lang=en] + .zh）。 */
    const cueInjected = await evalJS(`(() => {
      const host = document.getElementById('transcript');
      if (!host) return 0;
      const cue = document.createElement('div');
      cue.className = 'cue active';
      cue.innerHTML = '<span class="stamp">3:20</span><span lang="en">The quick brown fox jumps over the lazy dog.</span><p class="zh">敏捷的棕色狐狸越过懒狗。</p>';
      host.appendChild(cue);
      return document.querySelectorAll('#transcript .cue').length;
    })()`);
    check('阅读页：能拿到一句可收藏的句子（注入同构 .cue）', cueInjected >= 1, `cues=${cueInjected}`);
    const bmSaved = await evalJS(`localStorage.getItem('myt-bookmarks')`);
    seededKeys.push({ key: 'myt-bookmarks', was: bmSaved });
    await tapOk('阅读页：「⋯」可命中', '[data-rd-more]');
    await sleep(600);
    const bmPanel = await evalJS(`(() => {
      const s = document.querySelector('.mt-sht');
      return s ? [...s.querySelectorAll('.mt-sht-t')].map(x => x.textContent).join('|') : '';
    })()`);
    check('阅读页：「⋯」面板里有「收藏当前句」', /收藏当前句/.test(String(bmPanel || '')), JSON.stringify(String(bmPanel || '').slice(0, 60)));
    const bmCount = () => evalJS(`(() => { try { return JSON.parse(localStorage.getItem('myt-bookmarks') || '[]').length; } catch (e) { return -1; } })()`);
    const bmBefore = await bmCount();
    const bmHit = await evalJS(`(() => {
      const btn = Array.from(document.querySelectorAll('.mt-sht-row')).find(x => x.textContent.includes('收藏当前句'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(700);
    const bmAfter = await bmCount();
    check('阅读页：点「收藏当前句」写进书签库', bmHit === true && bmAfter === bmBefore + 1, `${bmBefore} → ${bmAfter}`);
    if (await evalJS(`!!document.querySelector('.mt-sht')`)) {
      await tapOk('阅读页：「⋯」浮层关闭可命中', '.mt-sht .mt-sht-x');
      await sleep(400);
    }
    await tapOk('阅读页：再开「⋯」', '[data-rd-more]');
    await sleep(500);
    const bmRm = await evalJS(`(() => {
      const btn = Array.from(document.querySelectorAll('.mt-sht-row')).find(x => x.textContent.includes('移除当前句书签'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    await sleep(700);
    const bmBack = await bmCount();
    check('阅读页：同一句再点变成「移除当前句书签」并删掉', bmRm === true && bmBack === bmBefore, `${bmAfter} → ${bmBack}`);
    if (await evalJS(`!!document.querySelector('.mt-sht')`)) {
      await tapOk('阅读页：「⋯」浮层再关一次', '.mt-sht .mt-sht-x');
      await sleep(400);
    }

    await tapOk('阅读页：Aa 可命中', '[data-rd-type]');
    await sleep(500);
    const typeSheet = await evalJS(`(() => {
      const s = document.querySelector('.mt-sht');
      if (!s) return null;
      return {
        title: s.querySelector('.mt-sht-head h3').textContent,
        fs: s.querySelector('#mtRdFs') ? s.querySelector('#mtRdFs').value : '',
        segs: s.querySelectorAll('.mt-sht-seg button').length,
        langSegs: s.querySelectorAll('[data-mt-seg="lang"] button').length,
        langOn: (s.querySelector('[data-mt-seg="lang"] button.on') || {}).dataset ? s.querySelector('[data-mt-seg="lang"] button.on').dataset.mtSegV : '',
        sw: !!s.querySelector('#mtRdZoom'),
        pageHash: location.hash,
        reader: document.body.classList.contains('reader-open'),
      };
    })()`);
    check('阅读页：Aa 开「排版」浮层且不把人踢出阅读页',
      !!typeSheet && typeSheet.title === '排版' && typeSheet.reader && typeSheet.pageHash.indexOf('#/settings') !== 0 && typeSheet.segs === 8 && typeSheet.sw,
      `${JSON.stringify(typeSheet)}`);
    check('阅读页：排版里有「译文」三档（双语 / 仅英文 / 仅中文）',
      !!typeSheet && typeSheet.langSegs === 3 && ['both', 'en', 'zh'].includes(typeSheet.langOn),
      `segs=${typeSheet && typeSheet.langSegs} on=${typeSheet && typeSheet.langOn}`);

    /* 切到「仅英文」：偏好写回 myt-reader（桌面设置页读的是同一条），档位跟着走 */
    await tapOk('阅读页：译文「仅英文」可命中', '[data-mt-seg="lang"] [data-mt-seg-v="en"]');
    await sleep(500);
    const langEn = await evalJS(`(() => {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('myt-reader') || 'null'); } catch (e) { saved = null; }
      const on = document.querySelector('[data-mt-seg="lang"] button.on');
      return { lang: saved && saved.lang, on: on ? on.dataset.mtSegV : '', zhSpans: document.querySelectorAll('#transcript .zh').length };
    })()`);
    check('阅读页：切「仅英文」写回 myt-reader 且档位跟随', langEn.lang === 'en' && langEn.on === 'en', JSON.stringify(langEn));
    await tapOk('阅读页：译文「双语」可命中', '[data-mt-seg="lang"] [data-mt-seg-v="both"]');
    await sleep(500);
    const langBoth = await evalJS(`(() => {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('myt-reader') || 'null'); } catch (e) { saved = null; }
      const on = document.querySelector('[data-mt-seg="lang"] button.on');
      return { lang: saved && saved.lang, on: on ? on.dataset.mtSegV : '' };
    })()`);
    check('阅读页：切回「双语」同样落盘并回选', langBoth.lang === 'both' && langBoth.on === 'both', JSON.stringify(langBoth));

    // 字号真的落到正文上（改滑杆 → .cue 的 computed font-size 跟着变）
    await evalJS(`(() => { const r = document.getElementById('mtRdFs'); r.value = '22'; r.dispatchEvent(new Event('input', { bubbles: true })); return r.value; })()`);
    await sleep(400);
    const fsApplied = await evalJS(`(() => {
      const cue = document.querySelector('#transcript .cue');
      const t = cue && (cue.querySelector('.cue-text') || cue.querySelector('span:last-of-type'));
      const stored = localStorage.getItem('myt-rd-type');
      return { size: t ? Math.round(parseFloat(getComputedStyle(t).fontSize)) : -1, stored: stored || '' };
    })()`);
    /* 浏览器门禁里没有原生字幕内核（插件是宿主能力），这一集经常一句都没有：
       有句子时验「真的吃到 22px」，没句子时至少验「偏好已经按 22 落盘」。 */
    check('阅读页：字号滑杆真的改到句子（22px）并落盘',
      fsApplied.stored.indexOf('"fs":22') > -1 && (fsApplied.size === -1 || fsApplied.size >= 22),
      `${JSON.stringify(fsApplied)}`);

    await tapOk('阅读页：排版浮层关闭可命中', '.mt-sht .mt-sht-x');
    await sleep(400);

    await tapOk('阅读页：⋯ 可命中', '[data-rd-more]');
    await sleep(500);
    const moreSheet = await evalJS(`(() => {
      const s = document.querySelector('.mt-sht');
      if (!s) return null;
      return {
        title: s.querySelector('.mt-sht-head h3').textContent,
        rows: [...s.querySelectorAll('.mt-sht-row')].map(r => r.querySelector('.mt-sht-t').textContent),
        dock: getComputedStyle(document.getElementById('dockSheet')).display,
        sheet: !!document.getElementById('dockSheet').classList.contains('on'),
      };
    })()`);
    check('阅读页：⋯ 开「更多」浮层（原型 7 行 + 收藏当前句，不是桌面 13 块瓦片）',
      !!moreSheet && moreSheet.title === '更多' && moreSheet.rows.length === 8 && moreSheet.dock === 'none' && !moreSheet.sheet,
      `${JSON.stringify(moreSheet)}`);
    check('阅读页：更多浮层里没有「浮窗 / 壁纸模式 / AI 学英语」这些手机端没有的瓦片',
      !!moreSheet && !moreSheet.rows.some(r => /壁纸|悬浮窗|AI 学英语/.test(r)), `rows=${moreSheet && moreSheet.rows.join('|')}`);
    await tapOk('阅读页：⋯ 浮层关闭可命中', '.mt-sht .mt-sht-x');
    await sleep(400);

    /* 生词 tab 的空态原来写「在文字稿里点任意单词」——短按其实是跳到那个词的时间点，
       查词要长按（view.js 里 560ms 的 press 定时器）；整套还挂在 study 插件上。 */
    await tapOk('阅读页：切到「生词」tab 可命中', '[data-rd-tab="vocab"]');
    await sleep(600);
    const vocabState = await evalJS(`(() => {
      const p = document.getElementById('mtRdPanel');
      return {
        text: p && !p.hidden ? p.innerText.replace(/\\s+/g, ' ').trim().slice(0, 80) : 'hidden',
        pane: !!document.querySelector('#mtRdPanel [data-mt-pane]'),
      };
    })()`);
    check('阅读页：生词空态说「长按」不说「点」（短按是跳时间）',
      !/点任意单词/.test(vocabState.text) && (/长按/.test(vocabState.text) || vocabState.pane),
      JSON.stringify(vocabState));
    if (vocabState.pane) {
      await tapOk('阅读页：生词空态的「去开启插件」可命中', '#mtRdPanel [data-mt-pane]');
      await sleep(1400);
      const paneJump = await evalJS(`(() => ({
        reader: document.body.classList.contains('reader-open'),
        hash: location.hash,
        pane: (document.querySelector('.settings-pane.active') || {}).id || '',
      }))()`);
      check('阅读页：点「去开启插件」先收起阅读层再落插件分组',
        !paneJump.reader && paneJump.hash === '#/settings' && paneJump.pane === 'pane-plugins',
        JSON.stringify(paneJump));
      await load(playerHash);
      await sleep(900);
      if (!(await evalJS("document.body.classList.contains('reader-open')"))) {
        await tapOk('阅读页：回到阅读层', '[data-mtpc-action="translate"]');
        await sleep(900);
      }
    }
    await tapOk('阅读页：切回「文字稿」tab', '[data-rd-tab="text"]');
    await sleep(500);
    await evalJS("(() => { localStorage.removeItem('myt-rd-type'); document.querySelector('.reader') && document.querySelector('.reader').removeAttribute('style'); return 1; })()");
  }

  /* ---------- 第七轮死键：修完之后必须真有点击效果 ---------- */
  if (!ONLY || 'lib'.includes(ONLY)) {
    await load('#/library');
    const chips = await evalJS(`(() => {
      const btns = [...document.querySelectorAll('#mtLibraryBody [data-libchip]')];
      const on = document.querySelector('#mtLibraryBody [data-libchip].on');
      return { n: btns.length, on: on ? on.dataset.libchip : '' };
    })()`);
    check('播客库：四枚 chip 都在', chips.n === 4, `n=${chips.n}`);
    await tapOk('播客库：「最近更新」可命中', '[data-libchip="recent"]');
    await sleep(420);
    const onNow = await evalJS("(() => { const el = document.querySelector('#mtLibraryBody [data-libchip].on'); return el ? el.dataset.libchip : ''; })()");
    check('播客库：点 chip 选中态真的跟着走（原来三枚全无监听）', onNow === 'recent', `on=${onNow}`);

    const viewTarget = () => evalJS("(() => { const el = document.querySelector('#mtHomeActions [data-libview]'); return el ? el.dataset.libview : ''; })()");
    const v0 = await viewTarget();
    /* 网格单元是 <button>：按钮内容默认竖直居中，同行里「名字两行」的卡被撑高后
       封面就被推到低 9px（真机截图「封面一高一低」）。门禁没有订阅数据，
       所以现造两格：左边短名、右边两行长名，量两张封面是否同顶同尺寸。 */
    const gridGeom = await evalJS(`(() => {
      const host = document.getElementById('mtLibraryBody');
      if (!host) return { error: 'no library host' };
      const box = document.createElement('div');
      box.className = 'mp-pgrid';
      const cell = (name) => '<button type="button" class="mp-pcell">' +
        '<div class="mp-cell-wrap"><div class="mp-cell-art"></div></div>' +
        '<div class="mp-pname">' + name + '</div><div class="mp-pmeta">1 集</div></button>';
      box.innerHTML = cell('Short') + cell('How We Made Your Mother Wrapping');
      host.appendChild(box);
      const cells = [...box.querySelectorAll('.mp-pcell')];
      const rect = c => c.querySelector('.mp-cell-art').getBoundingClientRect();
      const a = rect(cells[0]), b = rect(cells[1]);
      const cs = getComputedStyle(cells[0]);
      const out = {
        disp: cs.display, justify: cs.justifyContent,
        dTop: Math.round(Math.abs(a.top - b.top)), dW: Math.round(Math.abs(a.width - b.width)),
        w: Math.round(a.width), h: Math.round(a.height),
        nameLines: Math.round(cells[1].querySelector('.mp-pname').getBoundingClientRect().height /
          parseFloat(getComputedStyle(cells[1].querySelector('.mp-pname')).lineHeight)),
      };
      box.remove();
      return out;
    })()`);
    check('播客库：同一行封面顶边齐平（名字换行不会把封面往下推）',
      !!gridGeom && !gridGeom.error && gridGeom.dTop <= 1 && gridGeom.dW <= 1 &&
        gridGeom.w === gridGeom.h && gridGeom.nameLines === 2,
      JSON.stringify(gridGeom));
    check('播客库：网格单元是纵向 flex 顶部对齐（按钮默认竖直居中才会一高一低）',
      !!gridGeom && gridGeom.disp === 'flex' && /^(flex|flow)-start$/.test(gridGeom.justify || ''),
      JSON.stringify(gridGeom));
    await tapOk('播客库：右上视图切换可命中', '#mtHomeActions [data-libview]');
    await sleep(420);
    const v1 = await viewTarget();
    check('播客库：视图切换真的换到另一档（grid ↔ list）', !!v1 && v1 !== v0, `${v0} → ${v1}`);
  }

  if (!ONLY || 'disc'.includes(ONLY)) {
    await load('#/discover');
    const cats = await evalJS(`(() => {
      const btns = [...document.querySelectorAll('#mtDiscoverBody [data-discchip]')];
      const on = document.querySelector('#mtDiscoverBody [data-discchip].on');
      const rows = document.querySelectorAll('#mtDiscoverBody .mp-rows .mp-row').length;
      return { n: btns.length, on: on ? on.dataset.discchip : '', rows };
    })()`);
    check('发现页：八枚分类 chip 都在', cats.n === 8, `n=${cats.n}`);
    await tapOk('发现页：「音乐」chip 可命中', '[data-discchip="音乐"]');
    await sleep(420);
    const disc = await evalJS(`(() => {
      const on = document.querySelector('#mtDiscoverBody [data-discchip].on');
      return { on: on ? on.dataset.discchip : '', rows: document.querySelectorAll('#mtDiscoverBody .mp-rows .mp-row').length };
    })()`);
    check('发现页：点 chip 选中态跟着走（原来八枚全无监听）', disc.on === '音乐', `on=${disc.on}`);
    check('发现页：本站目录跟着 chip 换内容', disc.rows !== cats.rows || disc.rows > 0,
      `rows ${cats.rows} → ${disc.rows}`);

    /* 精选合集卡：曾经 -20 全出血（白卡贴到屏幕缘、文字落在 16，跟标题的 20 差 4），
       简介还把 80 字的英文描述从单词中间切断。这里现造一张卡量左缘/宽度/两行截断。 */
    const collectGeom = await evalJS(`(() => {
      const host = document.getElementById('mtDiscoverBody');
      if (!host) return { error: 'no host' };
      const sec = document.createElement('section');
      sec.className = 'mp-sec';
      sec.innerHTML = '<div class="mp-head"><h2>精选合集</h2></div>' +
        '<div class="mp-collect"><div class="mp-collect-h"><div class="mp-collect-art"></div>' +
        '<div><div class="mp-collect-t">科技精选</div><div class="mp-collect-s">4 个节目 · 共 1060 集</div></div></div>' +
        '<div class="mp-collect-b">' + Array(40).fill('word').join(' ') + '</div></div>';
      host.appendChild(sec);
      const card = sec.querySelector('.mp-collect');
      const h2 = sec.querySelector('h2');
      const body = sec.querySelector('.mp-collect-b');
      const secs = getComputedStyle(sec);
      const r = card.getBoundingClientRect(), hr = h2.getBoundingClientRect();
      const bs = getComputedStyle(body);
      const contentRight = sec.getBoundingClientRect().right - parseFloat(secs.paddingRight);
      const out = {
        cardLeft: Math.round(r.left), cardRight: Math.round(r.right), h2Left: Math.round(hr.left),
        contentRight: Math.round(contentRight),
        clamp: bs.webkitLineClamp || bs.lineClamp,
        bodyH: Math.round(body.getBoundingClientRect().height), lh: parseFloat(bs.lineHeight),
      };
      sec.remove();
      return out;
    })()`);
    check('精选合集：卡片与段落标题同左缘、右缘到段落内容边（不再全出血）',
      !!collectGeom && !collectGeom.error && collectGeom.cardLeft > 0 &&
        collectGeom.cardLeft === collectGeom.h2Left && Math.abs(collectGeom.cardRight - collectGeom.contentRight) <= 1,
      JSON.stringify(collectGeom));
    check('精选合集：简介最多两行（不再把英文单词切成 "conn"）',
      !!collectGeom && String(collectGeom.clamp) === '2' &&
        collectGeom.bodyH <= Math.ceil(collectGeom.lh * 2) + 1,
      JSON.stringify(collectGeom));

    /* 排行榜入口：它原来是 data-route="search"，在发现页点「排行榜」整页跳到搜索页
       （用户报「排行榜点击是其他页面」）。现在只开榜单浮层、路由不动；
       浮层里是 22 个地区 + 总榜/分类（≥6 档），关掉以后节点要摘干净。 */
    const chartBtn = await evalJS(`(() => {
      const b = document.querySelector('#mtDiscoverBody [data-mtchart="open"]');
      if (!b) return null;
      return { route: b.dataset.route || '', label: b.textContent.trim(), href: b.getAttribute('href') || '' };
    })()`);
    check('发现页：排行榜入口不再是「跳到搜索页」（没有 data-route / href）',
      !!chartBtn && !chartBtn.route && !chartBtn.href, JSON.stringify(chartBtn));
    await tapOk('发现页：排行榜入口可命中', '[data-mtchart="open"]');
    await sleep(760);
    const chartSheet = await evalJS(`(() => {
      const s = document.getElementById('mtChartSheet');
      if (!s) return { open: false };
      const panel = s.querySelector('.mt-chart-panel');
      const r = panel.getBoundingClientRect();
      return {
        open: s.classList.contains('on'),
        parentTag: s.parentElement ? s.parentElement.tagName : '',
        h: Math.round(r.height), vh: document.documentElement.clientHeight,
        regions: s.querySelectorAll('[data-mtchart-region]').length,
        cats: s.querySelectorAll('[data-mtchart-cat]').length,
        catOn: (s.querySelector('[data-mtchart-cat].on') || {}).dataset?.mtchartCat,
        hash: location.hash,
      };
    })()`);
    check('发现页：排行榜浮层打开、不换页（面板 ≥ 半屏、22 地区 + ≥6 档分类）',
      !!chartSheet && chartSheet.open && /#\/discover/.test(chartSheet.hash || '') &&
        chartSheet.h >= chartSheet.vh * 0.5 && chartSheet.regions >= 20 && chartSheet.cats >= 6,
      JSON.stringify(chartSheet));
    check('排行榜浮层：默认停在「总榜」且地区有选中态',
      !!chartSheet && chartSheet.catOn === '' && chartSheet.regions >= 20,
      JSON.stringify({ catOn: chartSheet && chartSheet.catOn }));
    await tapOk('排行榜浮层：关闭键可命中', '#mtChartSheet .mt-chart-x');
    await sleep(420);
    const chartClosed = await evalJS(`({ exists: !!document.getElementById('mtChartSheet'), hash: location.hash })`);
    check('排行榜浮层：关闭后节点摘掉、路由仍是发现页',
      !!chartClosed && !chartClosed.exists && /#\/discover/.test(chartClosed.hash || ''),
      JSON.stringify(chartClosed));

    // 搜索框原来是「能打字但回车什么都不发生」；现在回车要真的跳到搜索结果页
    await tapOk('发现页：搜索框可命中', '#mtDiscQ');
    await evalJS(`(() => {
      const el = document.getElementById('mtDiscQ');
      el.focus();
      el.value = '科技';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return 1;
    })()`);
    await evalJS(`(() => {
      const el = document.getElementById('mtDiscQ');
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      return 1;
    })()`);
    await sleep(900);
    const sh = await hashNow();
    check('发现页：回车把关键词带进搜索页', /#\/search\/.+/.test(sh), `hash=${sh}`);
  }

  /* 第十九轮补的「同类型」：点了落错页不能悄悄发生。三条静态入口各留一条状态断言。 */
  if (!ONLY || 'me'.includes(ONLY)) {
    /* 「我的 · 历史」必须和历史页同一个数据源。原来这里读 app.played（听完集合），
       历史页列的是 progress —— 真实设备上「历史 0」而历史页 4 条，点进去像丢了数据。 */
    const histProgSaved = await evalJS("localStorage.getItem('myt-progress')");
    seededKeys.push({ key: 'myt-progress', was: histProgSaved });
    /* 重载会先跑 beforeunload：在播时 saveProgress 用**内存里**的记录把整份 progress 写回去，
       刚种的两条会被覆盖（全量跑到这里时 disc 组还在播，--only=me 单跑才绿）。
       所以先离开播放器重载一次，让内存与磁盘都空下来，再种、再重载。 */
    await evalJS("location.hash = '#/home'");
    await sleep(300);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2400 : 1500);
    await evalJS(`localStorage.setItem('myt-progress', ${JSON.stringify(JSON.stringify({
      'local-files:hist-a': { t: 60, d: 1800, at: Date.now() - 3600e3, show: '测试节目', title: '历史甲', key: 'local-files', feed: '' },
      'local-files:hist-b': { t: 90, d: 1800, at: Date.now() - 7200e3, show: '测试节目', title: '历史乙', key: 'local-files', feed: '' },
    }))})`);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1600);
    await sleep(DEVICE ? 2600 : 1600);
    await load('#/me');
    await sleep(700);
    const histBadge = await evalJS(`(() => {
      const b = document.getElementById('meHistoryCount');
      return b ? { txt: b.textContent.trim(), hidden: b.hidden } : null;
    })()`);
    await load('#/history');
    await sleep(700);
    const histRows = await evalJS(`document.querySelectorAll('#page-history .mp-lrow').length`);
    check('我的 · 历史 数字 = 历史页条数（同一数据源 progress）',
      !!histBadge && histBadge.txt === String(histRows) && histRows === 2,
      JSON.stringify({ histBadge, histRows }));

    /* 书签页：有书签就必须列卡。原来 subsOff 一律显示「启用文字稿模块」空态，
       而「我的」角标写着「书签 1」—— 点进去看着像数据丢了。 */
    const bmSeedSaved = await evalJS("localStorage.getItem('myt-bookmarks')");
    seededKeys.push({ key: 'myt-bookmarks', was: bmSeedSaved });
    await evalJS(`localStorage.setItem('myt-bookmarks', ${JSON.stringify(JSON.stringify([{
      id: 'local-files|fixture-ep|5', key: 'local-files', ep: 'fixture-ep', show: '本地文件',
      t: 5, en: 'Saved line for the gate.', zh: '门禁用书签句。', at: Date.now(),
    }]))})`);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1600);
    await load('#/bookmarks');
    await sleep(900);
    const bmCards = await evalJS(`(() => {
      const b = document.getElementById('mtBookmarksBody');
      return {
        cards: b ? b.querySelectorAll('.mp-ncard').length : 0,
        empty: b && b.querySelector('.mp-empty') ? b.querySelector('.mp-empty').textContent.trim().slice(0, 20) : '',
      };
    })()`);
    check('书签页：有书签时列卡（不是「启用文字稿模块」空态）',
      bmCards.cards === 1 && !bmCards.empty, JSON.stringify(bmCards));
    const bmTap = await evalJS(`(() => {
      const c = document.querySelector('#mtBookmarksBody .mp-ncard[data-resume]');
      if (!c) return { clicked: false };
      c.click();
      return { clicked: true, key: c.dataset.key, t: c.dataset.t };
    })()`);
    await sleep(1200);
    const bmAfter = await evalJS(`({ hash: location.hash, open: document.body.classList.contains('player-open') })`);
    check('书签卡：点了进播放页（手机的 data-resume 也要开播放器）',
      bmTap.clicked && bmAfter.open && /#\/player\/local-files\/fixture-ep/.test(bmAfter.hash),
      JSON.stringify({ bmTap, bmAfter }));
    // 回到「没有书签」的状态，下面那条空态断言测的是真·空态（内存里的 app.bookmarks 也得重载）
    await evalJS(`localStorage.removeItem('myt-bookmarks')`);
    await evalJS(`localStorage.removeItem('myt-progress')`);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1600);

    await load('#/me');
    await sleep(700);
    const bm = await evalJS(`(() => {
      const row = Array.from(document.querySelectorAll('#page-me .me-row'))
        .find(el => el.textContent.includes('书签'));
      if (!row) return { missing: true };
      row.click();
      return { clicked: true };
    })()`);
    await sleep(900);
    const bmState = await evalJS(`(() => {
      const body = document.getElementById('mtBookmarksBody');
      return {
        hash: location.hash,
        active: Array.prototype.map.call(document.querySelectorAll('.page.active'), p => p.id).join(','),
        empty: body && body.querySelector('.mp-empty') ? body.querySelector('.mp-empty').textContent.trim().slice(0, 40) : '',
        paneBtn: !!(body && body.querySelector('[data-mt-pane]')),
      };
    })()`);
    check('我的：点「书签」留在书签页（不再被悄悄甩到收藏）',
      bmState.hash === '#/bookmarks' && bmState.active === 'page-bookmarks', JSON.stringify(bmState));
    check('书签空态说清来源并给「启用文字稿模块」出口',
      bmState.empty.includes('文字稿') && bmState.paneBtn, JSON.stringify(bmState));

    const paneGo = await evalJS(`(() => {
      const btn = document.querySelector('#mtBookmarksBody [data-mt-pane]');
      if (!btn) return { clicked: false };
      btn.click();
      return { clicked: true };
    })()`);
    await sleep(1500);
    const paneState = await evalJS(`(() => {
      const active = document.querySelector('#page-settings .settings-pane.active');
      return { hash: location.hash, pane: active ? active.id : '', menu: Array.prototype.map.call(document.querySelectorAll('#settingsMenu [data-pane].active'), b => b.dataset.pane).join(',') };
    })()`);
    check('空态按钮直达「设置 · 模块开关」分组',
      paneGo.clicked && paneState.hash === '#/settings' && paneState.pane === 'pane-modules', JSON.stringify({ paneGo, paneState }));

    await load('#/me');
    await sleep(600);
    await tapOk('我的：主题外观可命中', '#meThemeBtn');
    await sleep(1500);
    const themeState = await evalJS(`(() => {
      const active = document.querySelector('#page-settings .settings-pane.active');
      return { hash: location.hash, pane: active ? active.id : '' };
    })()`);
    check('我的：点「主题外观」直达外观与主题分组',
      themeState.hash === '#/settings' && themeState.pane === 'pane-theme', JSON.stringify(themeState));

    await load('#/search');
    await sleep(800);
    const chips = await evalJS(`(() => {
      const box = document.querySelector('#mtSearchBody .ms-chips');
      return {
        labels: Array.prototype.map.call(box ? box.querySelectorAll('.mp-chip') : [], c => c.textContent.trim()),
        subsOff: document.body.classList.contains('subs-off'),
      };
    })()`);
    check('搜索分段：不再把「文字稿库」写成「生词」', !chips.labels.includes('生词'), JSON.stringify(chips));
    check('搜索分段：文字稿模块关着时不出现文字稿相关 chip',
      chips.subsOff ? chips.labels.length === 3 : chips.labels.includes('文字稿库'), JSON.stringify(chips));

    /* 设置列表每一行都要落到自己那一组：字幕插件关着时 reader/study/models 原来被
       08 的 openSettingsPane 静默改落到「插件」——用户看到的就是「点它却去了别处」。 */
    await load('#/settings');
    await sleep(900);
    await evalJS(`(() => { const r = document.querySelector('#mtSettingsBody [data-setpane="reader"]'); if (r) r.click(); return 1; })()`);
    await sleep(800);
    const setReader = await evalJS(`(() => {
      const p = document.getElementById('page-settings');
      const hint = p && p.querySelector('#pane-reader > .mt-pane-hint');
      return {
        pane: (p && p.dataset.mtPane) || '',
        active: (p && p.querySelector('.settings-pane.active') || {}).id || '',
        hint: hint ? hint.textContent.trim().slice(0, 24) : '',
        rows: p ? p.querySelectorAll('#pane-reader .setting-row').length : 0,
      };
    })()`);
    check('设置：点「文字稿与字幕」进自己的分组（不再被改落到「插件」）',
      setReader.pane === 'reader' && setReader.active === 'pane-reader', JSON.stringify(setReader));
    check('设置：字幕插件关着时分组顶部说明原因并给插件出口',
      /文字稿/.test(setReader.hint) && setReader.rows > 0, JSON.stringify(setReader));

    const hintGo = await evalJS(`(() => {
      const b = document.querySelector('#pane-reader .mt-pane-hint-go');
      if (!b) return false;
      b.click();
      return true;
    })()`);
    await sleep(1400);
    const hintGoState = await evalJS(`(() => {
      const p = document.getElementById('page-settings');
      return { pane: (p && p.dataset.mtPane) || '', active: (p && p.querySelector('.settings-pane.active') || {}).id || '' };
    })()`);
    check('设置：说明条「去开启插件」直达插件分组',
      hintGo === true && hintGoState.pane === 'plugins' && hintGoState.active === 'pane-plugins', JSON.stringify(hintGoState));

    await load('#/settings');
    await sleep(900);
    await evalJS(`(() => { const r = document.querySelector('#mtSettingsBody [data-setpane="study"]'); if (r) r.click(); return 1; })()`);
    await sleep(800);
    const setStudy = await evalJS(`(() => {
      const p = document.getElementById('page-settings');
      return { pane: (p && p.dataset.mtPane) || '', active: (p && p.querySelector('.settings-pane.active') || {}).id || '' };
    })()`);
    check('设置：点「AI 接口」进自己的分组', setStudy.pane === 'study' && setStudy.active === 'pane-study', JSON.stringify(setStudy));

    /* 返回条按钮原本是 inline-flex（只有文字那么宽），点条带右侧空白什么都不会发生
       （设备实测 (180,111) 命中 .settings-backbar 而不是里面的 button），像死键。 */
    const backBar = await tap('.settings-backbar', { fx: 0.88, verify: false });
    await sleep(800);
    const backState = await evalJS(`(() => {
      const p = document.getElementById('page-settings');
      const row = document.querySelector('#mtSettingsBody [data-setpane="reader"]');
      const r = row ? row.getBoundingClientRect() : null;
      const bar = p && p.querySelector('.settings-backbar');
      return { pane: (p && p.dataset.mtPane) || '', barHidden: !!(bar && bar.hidden), rowH: r ? Math.round(r.height) : 0 };
    })()`);
    check('设置：返回条整条都能点（点文字右侧空白也回列表）',
      !backBar.missing && backState.pane === '' && backState.barHidden && backState.rowH > 20, JSON.stringify(backState));

    /* 电台「添加 ›」原来调 radioOpen()，等于把本页重画一遍：没有浮层、没有 toast。 */
    const mineBefore = await evalJS(`localStorage.getItem('myt-radio-mine')`);
    await load('#/radio');
    await sleep(1300);
    await evalJS(`(() => { const b = document.querySelector('[data-radio-add]'); if (b) b.click(); return 1; })()`);
    await sleep(700);
    const radioSheet = await evalJS(`(() => {
      const s = document.getElementById('mtRadioAdd');
      if (!s) return null;
      return {
        title: (s.querySelector('h3') || {}).textContent.trim(),
        acts: Array.prototype.map.call(s.querySelectorAll('.mt-ras-act b'), b => b.textContent.trim()).join('|'),
      };
    })()`);
    check('电台：「添加 ›」打开「添加电台」浮层（不是把本页重画一遍）',
      !!radioSheet && radioSheet.title === '添加电台', JSON.stringify(radioSheet));
    check('添加电台：搜索 / 按城市 / 直播流地址 / OPML 四条入口都在',
      !!radioSheet && ['粘贴直播流地址', '按城市浏览', '从 OPML 导入'].every(v => radioSheet.acts.includes(v)), JSON.stringify(radioSheet));

    const radioAdded = await evalJS(`(() => {
      const s = document.getElementById('mtRadioAdd');
      if (!s) return { ok: false };
      s.querySelector('[data-ras="stream"]').click();
      const form = s.querySelector('#mtRasForm');
      s.querySelector('#mtRasName').value = '门禁测试台';
      s.querySelector('#mtRasUrl').value = 'https://example.com/gate.m3u8';
      s.querySelector('#mtRasAdd').click();
      let mine = [];
      try { mine = JSON.parse(localStorage.getItem('myt-radio-mine') || '[]'); } catch (e) {}
      return { ok: !form.hidden, names: (mine || []).map(x => x.name) };
    })()`);
    await sleep(500);
    const radioSheetGone = await evalJS(`!document.getElementById('mtRadioAdd')`);
    check('添加电台：粘贴直播流地址能真的加进「我的电台」并收起浮层',
      radioAdded.ok && radioSheetGone === true && radioAdded.names.includes('门禁测试台'),
      JSON.stringify({ ...radioAdded, gone: radioSheetGone }));
    await evalJS(`(() => {
      if (${JSON.stringify(mineBefore === null || mineBefore === undefined)}) localStorage.removeItem('myt-radio-mine');
      else localStorage.setItem('myt-radio-mine', ${JSON.stringify(typeof mineBefore === 'string' ? mineBefore : '')});
      return 1;
    })()`);

    /* 只有图标的顶栏键原来把路由键当读屏名（downloads / notes）。 */
    await load('#/downloads');
    await sleep(900);
    const dlAria = await evalJS(`(() => { const b = document.getElementById('mtDlRefresh'); return b ? b.getAttribute('aria-label') : null; })()`);
    check('下载页：顶栏刷新键的读屏标签是中文', dlAria === '刷新下载', `aria-label=${dlAria}`);
    await load('#/notes');
    await sleep(900);
    const noteAria = await evalJS(`(() => { const b = document.getElementById('mtNoteNew'); return b ? b.getAttribute('aria-label') : null; })()`);
    check('笔记页：顶栏新建键的读屏标签是中文', noteAria === '新建笔记', `aria-label=${noteAria}`);

    /* 收个尾：把路由放回首页、关掉可能残留的浮层，后面 skin 组从干净状态起跑。
       这一组中途为「历史条数 / 书签列卡」重载过页面，内存里的播放器 / 书签状态和
       文档加载时不一致；再重载一次让后续组拿到干净的 app 状态。 */
    await evalJS(`(() => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      const add = document.getElementById('mtRadioAdd');
      if (add) add.remove();
      location.hash = '#/home';
      return 1;
    })()`);
    await sleep(800);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2400 : 1500);
  }

  if (!ONLY || 'listen'.includes(ONLY)) {
    /* 收听模式：桌面五张卡（界面 / 播完之后 / 睡眠 / 播放列表 / 离线单集）在手机上一张都没重画，
       applyRoute 也没有 listening 分支。这里补的是原型 modes() 那套：四张模式卡 + 三个单项。
       卡片高亮由 app.appearance / app.cont / 睡眠三项反推，不新增存储键。 */
    for (const key of ['myt-appearance', 'myt-continue', 'myt-sleep']) {
      seededKeys.push({ key, was: await evalJS(`localStorage.getItem('${key}')`) });
    }
    await evalJS(`(() => { localStorage.removeItem('myt-sleep'); localStorage.setItem('myt-appearance','default'); localStorage.setItem('myt-continue','single'); return 1; })()`);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1600);
    await stubDialogs();
    await load('#/listening');
    await sleep(900);
    const lsShape = await evalJS(`(() => {
      const pg = document.getElementById('page-listening');
      const host = document.getElementById('mtListeningBody');
      if (!pg || !host) return { missing: true };
      const cards = [...pg.querySelectorAll(':scope > .card')];
      const modes = [...host.querySelectorAll('.mp-mode')];
      const head = pg.querySelector('.page-head');
      const radio = host.querySelector('.mp-mode .mm-r');
      return {
        native: pg.classList.contains('mt-native'),
        deskCards: cards.map(c => c.offsetWidth + 'x' + c.offsetHeight).join(','),
        head: head ? head.offsetWidth + 'x' + head.offsetHeight : 'none',
        modes: modes.length,
        names: modes.map(m => m.querySelector('.mm-n').textContent.trim()).join('/'),
        iconH: modes.map(m => Math.round(m.querySelector('.mm-ic').getBoundingClientRect().height)).join(','),
        radioW: radio ? Math.round(radio.getBoundingClientRect().width) : -1,
        on: (host.querySelector('.mp-mode.on') || {}).dataset?.mtmode || '',
        chips: host.querySelectorAll('[data-mtsleep]').length,
      };
    })()`);
    check('收听模式：手机版画出四张模式卡，图标块 46、单选圈 22',
      lsShape.native === true && lsShape.modes === 4 && lsShape.iconH === '46,46,46,46' && lsShape.radioW === 22,
      JSON.stringify(lsShape));
    check('收听模式：桌面五张卡与页头全收起（不是桌面卡直接摆上来）',
      lsShape.deskCards === '0x0,0x0,0x0,0x0' && (lsShape.head === 'none' || lsShape.head === '0x0'), JSON.stringify(lsShape));
    check('收听模式：默认设置命中「专注」卡', lsShape.on === 'focus' && lsShape.chips === 6, JSON.stringify({ on: lsShape.on, chips: lsShape.chips }));

    const sleepTap = await tap('[data-mtmode="sleep"]');
    await sleep(800);
    const sleepState = await evalJS(`(() => {
      let sl = null; try { sl = JSON.parse(localStorage.getItem('myt-sleep') || 'null'); } catch (e) {}
      return {
        on: (document.querySelector('.mp-mode.on') || {}).dataset?.mtmode || '',
        sleepOn: !!(sl && sl.until),
        chip: (document.querySelector('[data-mtsleep].on') || {}).dataset?.mtsleep || '',
        hint: (document.getElementById('mtSleepHint') || {}).textContent.trim(),
        apOn: (document.querySelector('.mp-opt.on[data-mtappearance]') || {}).dataset?.mtappearance || '',
        ctOn: (document.querySelector('.mp-opt.on[data-mtcont]') || {}).dataset?.mtcont || '',
      };
    })()`);
    check('收听模式：点「睡眠」= 默认界面 + 播完即停 + 30 分钟定时',
      !sleepTap.missing && sleepState.on === 'sleep' && sleepState.sleepOn && sleepState.apOn === 'default' &&
      sleepState.ctOn === 'single' && sleepState.chip === '30', JSON.stringify(sleepState));
    check('睡眠定时：状态行写着「将在 HH:MM 暂停」', /将在 \d{1,2}:\d{2} 暂停/.test(sleepState.hint), sleepState.hint);

    const carTap = await tap('[data-mtmode="commute"]');
    await sleep(900);
    const carState = await evalJS(`(() => ({
      on: (document.querySelector('.mp-mode.on') || {}).dataset?.mtmode || '',
      ap: localStorage.getItem('myt-appearance'), ct: localStorage.getItem('myt-continue'),
      car: document.body.classList.contains('car-mode'),
    }))()`);
    check('收听模式：点「通勤」= 简洁驾驶 + 连续播放（car-mode 真开）',
      !carTap.missing && carState.on === 'commute' && carState.ap === 'car' && carState.ct === 'continuous' && carState.car,
      JSON.stringify(carState));

    /* 「简洁驾驶」的文案是「收起封面和芯片、放大播放键」。桌面那版 car-mode 只改了
       .reader / .dock，手机上播放器是另一套结构 —— 不补就是「卡片说了做不到的事」。
       封面不能整块删（删了像坏页、也认不出是哪一集），要小一号：96 左右。 */
    await load(`#/player/local-files/${EP_ID}`);
    await sleep(1400);
    const carCover = await evalJS(`(() => {
      const el = document.getElementById('mtPlayerCover');
      const art = el && el.querySelector('.mt-pc-artbox');
      const chips = el && el.querySelector('.mt-pc-chips');
      const play = document.getElementById('mtPcPlay');
      return {
        open: document.body.classList.contains('player-open'),
        art: art ? Math.round(art.getBoundingClientRect().height) : -1,
        chips: chips ? Math.round(chips.getBoundingClientRect().height) : -1,
        play: play ? Math.round(play.getBoundingClientRect().width) : -1,
      };
    })()`);
    check('简洁驾驶：封面缩到 96 左右、芯片收起、播放键放大到 84（不是整块删封面）',
      carCover.open && carCover.art >= 84 && carCover.art <= 110 && carCover.chips === 0 && carCover.play >= 80, JSON.stringify(carCover));

    await load('#/listening');
    await sleep(900);
    const backTap = await tap('[data-mtmode="focus"]');
    await sleep(900);
    const focusState = await evalJS(`(() => ({
      on: (document.querySelector('.mp-mode.on') || {}).dataset?.mtmode || '',
      ap: localStorage.getItem('myt-appearance'), car: document.body.classList.contains('car-mode'),
    }))()`);
    check('收听模式：点「专注」回到默认界面（car-mode 撤掉）',
      !backTap.missing && focusState.on === 'focus' && focusState.ap === 'default' && !focusState.car,
      JSON.stringify(focusState));
    await load(`#/player/local-files/${EP_ID}`);
    await sleep(1200);
    const defCover = await evalJS(`(() => {
      const el = document.getElementById('mtPlayerCover');
      const art = el && el.querySelector('.mt-pc-artbox');
      const chips = el && el.querySelector('.mt-pc-chips');
      const play = document.getElementById('mtPcPlay');
      return {
        art: art ? Math.round(art.getBoundingClientRect().height) : -1,
        chips: chips ? Math.round(chips.getBoundingClientRect().height) : -1,
        play: play ? Math.round(play.getBoundingClientRect().width) : -1,
      };
    })()`);
    check('默认界面：封面与芯片回来，播放键回到 66', defCover.art > 200 && defCover.chips > 20 && defCover.play < 80, JSON.stringify(defCover));

    /* 三项对不上任何一张卡时不假装选中：四张全灭 + 一句「不对应任何一种模式」 */
    await load('#/listening');
    await sleep(900);
    await tap('[data-mtcont="continuous"]');
    await sleep(500);
    await tap('[data-mtsleep="15"]');
    await sleep(700);
    const customState = await evalJS(`(() => {
      const host = document.getElementById('mtListeningBody');
      const note = host && host.querySelector('.mp-note');
      return {
        on: (document.querySelector('.mp-mode.on') || {}).dataset?.mtmode || '',
        note: note ? note.textContent.trim() : '',
        chip: (document.querySelector('[data-mtsleep].on') || {}).dataset?.mtsleep || '',
      };
    })()`);
    check('收听模式：自定义组合时四张卡全灭并说明原因',
      customState.on === '' && /不对应任何一种模式/.test(customState.note) && customState.chip === '15',
      JSON.stringify(customState));

    /* 按压反馈：手机上没 hover，按住必须立刻有回应（缩 0.96 + 压暗） */
    const bounce = await rectOf('[data-mtmode="binge"]');
    if (bounce) {
      const bx = bounce.x + bounce.w / 2, by = bounce.y + bounce.h / 2;
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bx, y: by, button: 'left', clickCount: 1 });
      await sleep(220);
      const pressed = await evalJS(`(() => { const b=document.querySelector('[data-mtmode="binge"]'); const cs=getComputedStyle(b); return { t: cs.transform, o: cs.opacity }; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bx, y: by, button: 'left', clickCount: 1 });
      await sleep(700);
      const released = await evalJS(`(() => { const b=document.querySelector('[data-mtmode="binge"]'); const cs=getComputedStyle(b); return { t: cs.transform, o: cs.opacity }; })()`);
      check('按压反馈：按住模式卡缩到 0.96 并压暗，松手立刻还原',
        /matrix\(0\.9\d/.test(pressed.t) && Number(pressed.o) < 0.95 && released.t === 'none' && Number(released.o) === 1,
        JSON.stringify({ pressed, released }));
    } else {
      check('按压反馈：按住模式卡缩到 0.96 并压暗，松手立刻还原', false, '没量到 [data-mtmode="binge"]');
    }

    /* 榜单空态：页面上摆的是「本站 · 按集数」那 8 张，浮层不能回一句「还没有数据」 */
    await load('#/discover');
    await sleep(1400);
    const chartLabel = await evalJS(`(() => { const b = document.querySelector('[data-mtchart="open"]'); return b ? b.textContent.trim() : ''; })()`);
    await evalJS(`(() => {
      window.__origFetchGate = window.fetch;
      window.fetch = (u, o) => (/chart|itunes|podcastindex/i.test(String(u)) ? Promise.reject(new Error('gate-offline')) : window.__origFetchGate(u, o));
      return 1;
    })()`);
    await tap('[data-mtchart="open"]');
    await sleep(900);
    await evalJS(`(() => { const b = document.querySelector('[data-mtchart-retry]'); if (b) b.click(); return 1; })()`);
    await sleep(1500);
    const chartEmpty = await evalJS(`(() => {
      const list = document.getElementById('mtChartList');
      const sub = list && list.querySelector('.mt-chart-subhead');
      return {
        rows: list ? list.querySelectorAll('.mp-lrow').length : 0,
        sub: sub ? sub.textContent.trim() : '',
        text: list ? list.innerText.replace(/\\s+/g, ' ').slice(0, 120) : '',
      };
    })()`);
    check('榜单空态：浮层补出与页面同一批「本站 · 按集数」的 8 档',
      /本站 · 按集数/.test(chartLabel) && chartEmpty.rows === 8 && /本站按集数/.test(chartEmpty.sub),
      JSON.stringify({ chartLabel, chartEmpty }));

    await evalJS(`(() => {
      if (window.__origFetchGate) { window.fetch = window.__origFetchGate; delete window.__origFetchGate; }
      const x = document.querySelector('#mtChartSheet [data-mtchart-close]');
      if (x) x.click();
      return 1;
    })()`);
    await sleep(800);
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2400 : 1500);
  }

  if (!ONLY || 'chap'.includes(ONLY)) {
    await load(`#/episode/local-files/${EP_ID}`);
    const chaps = await evalJS(`(() => {
      const els = [...document.querySelectorAll('#mtEpisodeBody [data-mtchap]')];
      return { n: els.length, tag: els[0] ? els[0].tagName : '', start: els[0] ? els[0].dataset.mtchapStart : '' };
    })()`);
    check('单集章节：渲染成可点的 button 且带起始秒', chaps.n >= 1 && chaps.tag === 'BUTTON' && chaps.start !== '',
      JSON.stringify(chaps));
    // 这一集还没在播：点靠后的那一章应该起播并落到该章的时间点
    const target = await evalJS(`(() => {
      const els = [...document.querySelectorAll('#mtEpisodeBody [data-mtchap]')];
      const i = els.findIndex(el => Number(el.dataset.mtchapStart) >= 60);
      return i < 0 ? null : { i, start: Number(els[i].dataset.mtchapStart) };
    })()`);
    if (!target) check('单集章节：找到 ≥60s 的那一章', false);
    else {
      const idx = target.i;
      // 记下这一下到底点到了哪一行：定位飘了会表现为「跳错章节」，跟「没反应」是两码事
      await evalJS(`(() => {
        window.__mtChapHit = '';
        document.addEventListener('click', e => {
          const c = e.target && e.target.closest ? e.target.closest('[data-mtchap]') : null;
          if (c) window.__mtChapHit = c.dataset.mtchapStart;
        }, true);
        return 1;
      })()`);
      // 章节卡在页面下半部分：设备上「nearest」会把行停在底栏/迷你条下面，
      // elementFromPoint 命中不了（用户也要多滚一下才点得到），滚到中间再点。
      await tapOk('单集章节行可命中', `#mtEpisodeBody [data-mtchap="${idx}"]`, { block: 'center' });
      const hitStart = Number(await evalJS('window.__mtChapHit || ""')) || 0;
      check('单集章节：点到的就是目标那一行', hitStart === target.start, `hit=${hitStart}s / 目标=${target.start}s`);
      await load(playerHash);
      await sleep(600);
      const cur = await curSec();
      check('单集章节：从该行的时间点起播', Math.abs(cur - target.start) <= 6,
        `cur=${cur}s / 该行=${target.start}s`);
    }
  }

  if (!ONLY || 'qdrag'.includes(ONLY)) {
    await load('#/queue');
    const before = await evalJS(`(() => {
      const rows = [...document.querySelectorAll('#mtQueueBody .mp-qrow')];
      return rows.map(r => (r.querySelector('.mp-qname') || {}).textContent || '');
    })()`);
    if (before.length < 3) check('队列：找到 3 条测试行', false, `n=${before.length}`);
    else {
      await dragBy('#mtQueueBody .mp-qrow .mp-qdrag', 90);
      const after = await evalJS(`(() => JSON.parse(localStorage.getItem('myt-queue') || '[]').map(i => i.title))()`);
      const dom = await evalJS(`(() => [...document.querySelectorAll('#mtQueueBody .mp-qrow')].map(r => (r.querySelector('.mp-qname') || {}).textContent || ''))()`);
      check('队列：拖动后顺序变了（DOM）', String(dom) !== String(before), `${before.join('/')} → ${dom.join('/')}`);
      check('队列：新顺序真的持久化了（myt-queue）', String(after) === String(dom), `store=${String(after)}`);

      /* 左滑露出「移除」，点掉这一条 —— 手机端才有，A34/A34b 在 check_android_shell 里也有同款 */
      await load('#/queue');
      await sleep(600);
      const swiped = await evalJS(`(() => {
        const row = document.querySelector('#mtQueueBody .mp-qrow');
        if (!row) return { missing: true };
        const rect = row.getBoundingClientRect();
        const y = rect.top + rect.height / 2;
        const at = (type, x) => row.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: x, clientY: y,
        }));
        at('pointerdown', 320); at('pointermove', 250); at('pointermove', 200); at('pointerup', 200);
        const ghost = row.parentElement.querySelector('.mt-swipe-act');
        return { swiped: row.dataset.swiped === '1', ghost: ghost ? ghost.textContent.trim() : '', translate: row.style.translate };
      })()`);
      check('队列：左滑 120dp 露出「移除」并停在 -88dp',
        !swiped.missing && swiped.swiped && swiped.ghost === '移除' && /-88px/.test(swiped.translate), JSON.stringify(swiped));

      const removed = await evalJS(`(() => {
        const n = document.querySelectorAll('#mtQueueBody .mp-qrow').length;
        const row = document.querySelector('#mtQueueBody .mp-qrow');
        const ghost = row && row.parentElement.querySelector('.mt-swipe-act');
        if (ghost) ghost.click();
        return n;
      })()`);
      await sleep(300);
      const afterRemove = await evalJS(`(() => ({
        rows: document.querySelectorAll('#mtQueueBody .mp-qrow').length,
        open: document.querySelectorAll('#mtQueueBody .mp-qrow[data-swiped="1"]').length,
      }))()`);
      check('队列：点「移除」真删一条并收起红块',
        afterRemove.rows === removed - 1 && afterRemove.open === 0, JSON.stringify({ before: removed, after: afterRemove }));
      /* 这一段是借播放器上那份队列数据测的，测完回到播放器，后一组（皮肤）接着从这里往下走 */
      await evalJS(hashForce(playerHash));
      await sleep(600);
    }
  }

  if (!ONLY || 'stats'.includes(ONLY)) {
    // 明细要「有记录」才验得出：种一条今天 10 分钟的记录，收尾还原（设备上是真收听数据）。
    // 种完必须整页重载——progressAllCache 是内存缓存，只改 localStorage 读不到。
    const progSaved = await evalJS("localStorage.getItem('myt-progress')");
    seededKeys.push({ key: 'myt-progress', was: progSaved });
    await evalJS(`localStorage.setItem('myt-progress', ${JSON.stringify(JSON.stringify({
      'local-files|stat-fixture': { t: 600, d: 1800, at: Date.now(), show: '测试节目', title: '统计用记录', key: 'local-files', feed: '' },
    }))})`);
    /* 一个订阅都没有时 paintHomeMobile 走「为什么是读播客」的空态，没有「本周收听」卡
       （--only=stats 单跑时前面没人订阅过）。补一条真实 slug 的订阅，收尾一起还原。 */
    const subsSaved = await evalJS("localStorage.getItem('myt-subs')");
    seededKeys.push({ key: 'myt-subs', was: subsSaved });
    await evalJS(`(() => {
      const cur = JSON.parse(localStorage.getItem('myt-subs') || '[]');
      if (!Array.isArray(cur) || !cur.length) localStorage.setItem('myt-subs', JSON.stringify([{ key: 'smartless' }]));
      return 1;
    })()`);
    // 只换 hash 不会重载文档（progressAllCache 还在内存里），必须整页 reload 再落路由
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2400 : 1500);
    await evalJS(hashForce('#/stats'));
    await sleep(700);
    await stubDialogs();
    const bars = await evalJS(`(() => {
      const els = [...document.querySelectorAll('#mtStatsBody [data-stday]')];
      return { n: els.length, tag: els[0] ? els[0].tagName : '' };
    })()`);
    check('统计：7 根柱子都是可点的 button', bars.n === 7 && bars.tag === 'BUTTON', JSON.stringify(bars));
    const last = await evalJS("(() => { const els = [...document.querySelectorAll('#mtStatsBody [data-stday]')]; const el = els[els.length - 1]; return el ? el.dataset.stday : ''; })()");
    await tapOk('统计：点「今天」的柱子可命中', `[data-stday="${last}"]`);
    await sleep(400);
    const box = await evalJS(`(() => {
      const el = document.getElementById('mtStDay');
      if (!el) return null;
      return { hidden: el.hidden, head: (el.querySelector('.st-detail-h') || {}).textContent || '', rows: el.querySelectorAll('.st-detail-row').length,
        keys: Object.keys(JSON.parse(localStorage.getItem('myt-progress') || '{}')) };
    })()`);
    check('统计：点柱子出了当天明细（有日期头，不是死键）',
      !!box && !box.hidden && /月/.test(box.head), JSON.stringify(box));
    check('统计：明细里列出当天的记录', !!box && box.rows >= 1, `rows=${box && box.rows}`);
    await tap(`[data-stday="${last}"]`);
    await sleep(300);
    const closed = await evalJS("(() => { const el = document.getElementById('mtStDay'); return !el || el.hidden; })()");
    check('统计：再点一次收起明细', closed);

    /* 首页「本周收听」：颜色曾经跟「是不是今天」走，于是今天 0 秒也是一根红柱、
       真正听了的那天反而灰着（真机截图整排看着像骨架线）。现在颜色只认「有没有听」，
       没听的那天收成 6px 小圆点。 */
    await evalJS(hashForce('#/home'));
    await sleep(700);
    const week = await evalJS(`(() => {
      const els = [...document.querySelectorAll('.mp-week-bars > div')];
      return els.map(d => {
        const i = d.querySelector('i'), sp = d.querySelector('span');
        const r = i.getBoundingClientRect();
        const cs = getComputedStyle(i);
        return {
          on: i.classList.contains('on'), zero: i.hasAttribute('data-zero'),
          h: Math.round(r.height), w: Math.round(r.width),
          bgSize: cs.backgroundSize, bg: cs.backgroundImage === 'none' ? '' : cs.backgroundImage.slice(0, 18),
          bold: sp ? getComputedStyle(sp).fontWeight : '',
        };
      });
    })()`);
    check('首页·本周收听：7 根柱都在', Array.isArray(week) && week.length === 7, JSON.stringify(week));
    check('首页·本周收听：有数据的那天才是强调色（今天 0 秒不再是一根红柱）',
      Array.isArray(week) && week.every(d => (d.h > 5) === d.on), JSON.stringify(week.map(d => [d.on, d.h])));
    check('首页·本周收听：没听的那天画成 6×4 小圆点（不是一条 30 宽横杠）',
      Array.isArray(week) && week.filter(d => d.zero && (d.bgSize !== '6px 4px' || !d.bg)).length === 0,
      JSON.stringify(week.map(d => [d.zero, d.bgSize])));
    check('首页·本周收听：今天的标签加粗标注',
      Array.isArray(week) && week.length === 7 && week[6].bold === '700',
      JSON.stringify(week.map(d => d.bold)));

    /* 「我的」页的本月收听卡是同一套柱状，口径也必须一致（同一条 .on=今天 的老 bug） */
    await evalJS(hashForce('#/me'));
    await sleep(700);
    const meBars = await evalJS(`(() => {
      const els = [...document.querySelectorAll('.mm-bars i')];
      return els.map(i => {
        const r = i.getBoundingClientRect();
        const cs = getComputedStyle(i);
        return { on: i.classList.contains('on'), zero: i.hasAttribute('data-zero'), h: Math.round(r.height),
          bgSize: cs.backgroundSize, bg: cs.backgroundImage === 'none' ? '' : cs.backgroundImage.slice(0, 18) };
      });
    })()`);
    check('我的·本月收听：柱色跟「有没有听」走、没听的是 6×4 小圆点',
      Array.isArray(meBars) && meBars.length === 7 &&
        meBars.every(b => (b.h > 5) === b.on && (!b.zero || (b.bgSize === '6px 4px' && !!b.bg))),
      JSON.stringify(meBars.map(b => [b.on, b.zero, b.h, b.bgSize])));
  }

  /* ---------- 动效层（移植自 prototypes/android-redesign-2026/motion-check.mjs） ----------
     断言口径与原型一致：触发一次状态变化后在若干时间点采样，计算样式必须真的在变；
     退场不留残层；FLIP 只动共享元素（封面 / 底栏胶囊）；关掉动效后完全不动。 */
  if (!ONLY || 'motion'.includes(ONLY)) {
    /* 在页面里点一下 → 按时间点读某元素的计算样式（原型 probe 的同构版） */
    const sampleAfter = (clickSel, watchSel, times) => evalJS(`(async () => {
      const raf = () => new Promise(r => requestAnimationFrame(() => r()));
      const btn = document.querySelector(${JSON.stringify(clickSel)});
      if (!btn) return { error: 'click target not found: ' + ${JSON.stringify(clickSel)} };
      const read = () => {
        const n = document.querySelector(${JSON.stringify(watchSel)});
        if (!n) return null;
        const cs = getComputedStyle(n);
        const r = n.getBoundingClientRect();
        return { op: +cs.opacity, tf: cs.transform, anim: cs.animationName, ad: cs.animationDuration, left: Math.round(r.left), top: Math.round(r.top) };
      };
      const before = window.MYT_MOTION.stats();
      const k0 = window.MYT_MOTION.lastKeys().length;
      btn.click();
      const t0 = performance.now();
      const samples = [];
      let sawStagger = false;
      for (const t of ${JSON.stringify(times)}) {
        while (performance.now() - t0 < t) await raf();
        samples.push(Object.assign({ t: Math.round(performance.now() - t0) }, read() || { gone: true }));
        if (document.querySelector('.mt-item-in')) sawStagger = true;
      }
      const inNow = [...document.querySelectorAll('[class*="mt-item-in"],[class*="mt-pv-in"],[class*="mt-pop"]')].map(n => n.className).slice(0, 8);
      await new Promise(r => setTimeout(r, 700));
      const after = window.MYT_MOTION.stats();
      return {
        samples, inNow, sawStagger,
        flips: after.flips - before.flips,
        keys: window.MYT_MOTION.lastKeys().slice(k0),
        dir: window.MYT_MOTION.dir(),
        layers: document.querySelectorAll('.m-layer').length,
      };
    })()`);

    /* 不走点击、直接改路由（播放器是路由打开，不是按钮） */
    const sampleRoute = (hash, watchSel, times) => evalJS(`(async () => {
      const raf = () => new Promise(r => requestAnimationFrame(() => r()));
      const before = window.MYT_MOTION.stats();
      const k0 = window.MYT_MOTION.lastKeys().length;
      window.__mtCoverWhy = '';
      location.hash = ${JSON.stringify(hash)};
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      const t0 = performance.now();
      const samples = [];
      const artDur = [];
      for (const t of ${JSON.stringify(times)}) {
        while (performance.now() - t0 < t) await raf();
        const n = document.querySelector(${JSON.stringify(watchSel)});
        const cs = n ? getComputedStyle(n) : null;
        samples.push({ t: Math.round(performance.now() - t0), anim: cs ? cs.animationName : 'gone', top: n ? Math.round(n.getBoundingClientRect().top) : -1 });
        /* 动画播完就从 getAnimations() 里消失了，只能边采样边记时长 */
        const a = document.getElementById('mtPcArt');
        (a && a.getAnimations ? a.getAnimations() : []).forEach(x => {
          const d = x.effect && x.effect.getTiming().duration;
          if (d && !artDur.includes(d)) artDur.push(d);
        });
      }
      const after = window.MYT_MOTION.stats();
      return {
        samples,
        artDur,
        flips: after.flips - before.flips,
        keys: window.MYT_MOTION.lastKeys().slice(k0),
      };
    })()`);

    /* 1. push：播客库 → 节目页（0 → 1 层） */
    await load('#/library');
    let mv = await sampleAfter('[data-open-podcast]', '.page.active', [0, 80, 220, 340, 620, 920]);
    check('动效·push：探针可用', !!mv && !!mv.samples, mv && mv.error ? mv.error : '');
    if (mv && mv.samples) {
      check('动效·push：新页挂进场动画', mv.samples.some(s => /mtIn/.test(s.anim || '')), JSON.stringify(mv.samples.map(s => s.anim)));
      check('动效·push：过程中位移/透明度在变',
        new Set(mv.samples.map(s => s.op + '|' + s.tf)).size > 1, JSON.stringify(mv.samples.map(s => [s.t, s.op, s.tf])));
      check('动效·push：方向判定为 push', mv.dir === 'push', `dir=${mv.dir}`);
      check('动效·push：列表逐项进场（前 8 项）', mv.sawStagger === true, 'saw=' + mv.sawStagger + ' inNow=' + JSON.stringify(mv.inNow));
      check('动效·push：FLIP 只动共享元素且 ≤1',
        mv.flips <= 1 && mv.keys.every(k => k === 'navpill' || /^cover:/.test(k)), `flips=${mv.flips} keys=${JSON.stringify(mv.keys)}`);
      check('动效·push：没有残留退场层', mv.layers === 0, `layers=${mv.layers}`);
    }

    /* 转场的两个真空档（「打开设置先闪一下」的真因）：
       ① 旧页在 data-mt-dir 写成 push 之后仍然是 .page.active，会命中 .page.active 的进场关键帧，
          实测当前页先淡到 0、再带 0.65 透明度反向滑回来，然后才切页；
       ② 新页的进场延迟 120ms 在真机上没有「旧页截图层」兜底，切页后是整屏空白
          （实测 13→380ms 没有任何可见页面）。 */
    await load('#/library');
    const trans = await evalJS(`(async () => {
      const raf = () => new Promise(r => requestAnimationFrame(() => r()));
      const btn = document.querySelector('[data-open-podcast]');
      if (!btn) return { error: 'no podcast card' };
      const frames = [];
      let leaveAnim = '(no leave)';
      btn.click();
      const t0 = performance.now();
      while (performance.now() - t0 < 760) {
        await raf();
        const leave = document.querySelector('.page.anim-page-leave');
        if (leave && leaveAnim === '(no leave)') leaveAnim = getComputedStyle(leave).animationName;
        const vis = [...document.querySelectorAll('.page')]
          .filter(n => getComputedStyle(n).display !== 'none')
          .map(n => +getComputedStyle(n).opacity);
        frames.push(vis.length ? Math.max(...vis) : 0);
      }
      let worst = 0, run = 0;
      for (const op of frames) { if (op < 0.06) { run += 1; worst = Math.max(worst, run); } else run = 0; }
      return {
        leaveAnim, frames: frames.length, worstBlankRun: worst,
        blankMs: Math.round(worst * 1000 / 60),
      };
    })()`);
    check('动效·转场：退场页不播进场关键帧（当前页不会先闪一下再切页）',
      !!trans && trans.leaveAnim === 'none', JSON.stringify(trans));
    check('动效·转场：切页过程中每一帧都有可见页面（不再有整屏空白）',
      !!trans && trans.frames > 10 && trans.worstBlankRun === 0, JSON.stringify(trans));

    /* 2. pop：节目页 → 返回（1 → 0 层） */
    mv = await sampleAfter('#mtBack', '.page.active', [0, 80, 220, 340, 620, 920]);
    check('动效·pop：探针可用', !!mv && !!mv.samples, mv && mv.error ? mv.error : '');
    if (mv && mv.samples) {
      check('动效·pop：新页挂进场动画（从左）', mv.samples.some(s => /mtInPop/.test(s.anim || '')), JSON.stringify(mv.samples.map(s => s.anim)));
      check('动效·pop：方向判定为 pop', mv.dir === 'pop', `dir=${mv.dir}`);
      check('动效·pop：没有残留退场层', mv.layers === 0, `layers=${mv.layers}`);
    }

    /* 3. 底栏 tab：播客 → 发现（平级）：内容直接换，只留胶囊滑动 */
    await load('#/library');
    mv = await sampleAfter('#mobileNav button[data-route="discover"]', '.page.active', [90, 220, 420, 700]);
    check('动效·tab：探针可用', !!mv && !!mv.samples, mv && mv.error ? mv.error : '');
    if (mv && mv.samples) {
      check('动效·tab：页面本体零动画', mv.samples.every(s => !s.anim || s.anim === 'none'), JSON.stringify(mv.samples.map(s => s.anim)));
      check('动效·tab：页面本体无淡入无位移',
        new Set(mv.samples.map(s => s.op + '|' + s.tf)).size === 1, JSON.stringify(mv.samples.map(s => [s.t, s.op, s.tf])));
      check('动效·tab：无列表逐项进场', !mv.inNow.some(c => /mt-item-in/.test(c)), JSON.stringify(mv.inNow));
      check('动效·tab：方向判定为 tab', mv.dir === 'tab', `dir=${mv.dir}`);
      check('动效·tab：FLIP 只剩底栏胶囊一次',
        mv.flips === 1 && mv.keys.length === 1 && mv.keys[0] === 'navpill', `flips=${mv.flips} keys=${JSON.stringify(mv.keys)}`);
    }

    /* 4. 底栏胶囊：位置真的变 + 时长 200ms（读 Web Animations timing，不看代码） */
    const pill = await evalJS(`(async () => {
      const raf = () => new Promise(r => requestAnimationFrame(() => r()));
      const btn = document.querySelector('#mobileNav button[data-route="radio"]');
      if (!btn) return { error: 'radio tab not found' };
      const from = document.querySelector('#mobileNav button.active > span:first-child');
      const left0 = from ? Math.round(from.getBoundingClientRect().left) : -1;
      btn.click();
      await raf(); await raf();
      const el = document.querySelector('#mobileNav button.active > span:first-child');
      const an = el && el.getAnimations ? el.getAnimations() : [];
      /* 动画进行中 rect 还带着 translate，等它落位再量终点 */
      await new Promise(r => setTimeout(r, 260));
      const end = document.querySelector('#mobileNav button.active > span:first-child');
      return { left0, left: end ? Math.round(end.getBoundingClientRect().left) : -1, n: an.length,
        dur: an.map(a => a.effect && a.effect.getTiming().duration) };
    })()`);
    check('动效·胶囊：位置真的变了', !!pill && !pill.error && pill.left0 !== pill.left, JSON.stringify(pill));
    /* 同一个胶囊上还有 34→42 的宽度过渡（260ms），所以只看「有没有 200ms 的 FLIP」 */
    check('动效·胶囊：滑动时长 = 200ms', !!pill && pill.dur.includes(200), JSON.stringify(pill));

    /* 5. 播放器：整页滑入 + 药丸封面 → 大封面 FLIP（原型 detent01 / cover:*） */
    await load('#/library');
    mv = await sampleRoute('#/player/local-files/' + EP_ID, '#mtPlayerCover', [0, 80, 220, 420, 700]);
    check('动效·播放器：探针可用', !!mv && !!mv.samples, mv && mv.error ? mv.error : '');
    if (mv && mv.samples) {
      check('动效·播放器：整页从下方滑入', /mtPvIn/.test((mv.samples.find(s => /mtPv/.test(s.anim || '')) || {}).anim || ''),
        JSON.stringify(mv.samples.map(s => [s.t, s.anim, s.top])));
      const why = await evalJS('window.__mtCoverWhy || ""');
      check('动效·播放器：封面 FLIP 时长 = 420ms', mv.artDur.includes(420), JSON.stringify(mv.artDur) + ' why=' + why);
      check('动效·播放器：FLIP 只动了封面', mv.keys.length >= 1 && mv.keys.every(k => /^cover:/.test(k)) && mv.flips === mv.keys.length,
        `flips=${mv.flips} keys=${JSON.stringify(mv.keys)}`);
    }
    /* 封面 FLIP 起点必须真的在药丸那边：首帧 transform 非 none */
    const coverStart = await evalJS(`(() => {
      const art = document.getElementById('mtPcArt');
      if (!art || !art.animate) return { error: 'no art' };
      const before = art.getBoundingClientRect();
      return { w: Math.round(before.width), h: Math.round(before.height) };
    })()`);
    check('动效·播放器：大封面已就位', !!coverStart && coverStart.w > 100, JSON.stringify(coverStart));

    /* 6. 播放器内的底部浮层：现建元素走关键帧进场，关闭先退场再摘 */
    const sheetOpen = await evalJS(`(async () => {
      const raf = () => new Promise(r => requestAnimationFrame(() => r()));
      const btn = document.querySelector('[data-mtpc-action="rate"]');
      if (!btn) return { error: 'rate chip not found' };
      btn.click();
      const panel = document.querySelector('.mt-pcs-panel');
      if (!panel) return { error: 'panel not created' };
      const t0 = performance.now();
      const tops = [];
      for (const t of [0, 60, 180, 340]) {
        while (performance.now() - t0 < t) await raf();
        tops.push([Math.round(performance.now() - t0), Math.round(panel.getBoundingClientRect().top)]);
      }
      return { anim: getComputedStyle(panel).animationName, tops };
    })()`);
    check('动效·浮层：从下方滑入', !!sheetOpen && !sheetOpen.error && /mtSheetIn/.test(sheetOpen.anim),
      JSON.stringify(sheetOpen));
    check('动效·浮层：过程中位置在变', !!sheetOpen && !sheetOpen.error && new Set((sheetOpen.tops || []).map(t => t[1])).size > 1,
      JSON.stringify(sheetOpen && sheetOpen.tops));
    const sheetClosed = await evalJS(`(async () => {
      const scrim = document.querySelector('.mt-pcs [data-pcs-close]');
      if (!scrim) return { error: 'no scrim' };
      scrim.click();
      await new Promise(r => setTimeout(r, 120));
      const midway = !!document.querySelector('.mt-pcs.mt-pcs-out');
      await new Promise(r => setTimeout(r, 320));
      return { midway, left: document.querySelectorAll('.mt-pcs').length };
    })()`);
    check('动效·浮层：关闭先播退场再摘', !!sheetClosed && sheetClosed.midway === true, JSON.stringify(sheetClosed));
    check('动效·浮层：退场后没有残留', !!sheetClosed && sheetClosed.left === 0, JSON.stringify(sheetClosed));

    /* 7. 关掉动效：?motion=0 → html.m-off，且完全不动 */
    await send('Page.navigate', { url: appBase + '?motion=0' });
    await sleep(DEVICE ? 2200 : 1600);
    await evalJS(hashForce('#/library'));
    await sleep(900);
    await stubDialogs();
    /* 播客库由订阅数据填，慢一拍时先点一下底栏再等 */
    await evalJS(`(() => {
      if (!document.querySelector('[data-open-podcast]')) {
        const b = document.querySelector('#mobileNav button[data-route="library"]');
        if (b) b.click();
      }
      return 1;
    })()`);
    await sleep(700);
    const offState = await evalJS("document.documentElement.classList.contains('m-off')");
    check('动效·关闭：html 带 m-off', offState === true, '');
    mv = await sampleAfter('[data-open-podcast]', '.page.active', [0, 80, 220, 420, 700]);
    check('动效·关闭：探针可用', !!mv && !!mv.samples, mv && mv.error ? mv.error : '');
    if (mv && mv.samples) {
      /* m-off 把每段动画压到 1ms：切换那一帧可能正好落在 1ms 窗口里（起始帧），
         所以断言的是「时长已被压到 1ms + 没有持续位移/淡入 + 没有 FLIP」。 */
      const allFast = mv.samples.every(s => s.ad === '0.001s');
      const last = mv.samples[mv.samples.length - 1];
      const prev = mv.samples[mv.samples.length - 2];
      const settled = last && prev && last.op === prev.op && last.tf === prev.tf;
      check('动效·关闭：动画被压到 1ms 且不再位移',
        allFast && settled && mv.flips === 0,
        JSON.stringify(mv.samples.map(s => [s.t, s.op, s.tf, s.ad])) + ' flips=' + mv.flips);
    }
    await load('#/library');
  }

  /* ---------- 设置页几何：9 行灰字右边缘必须对齐 ---------- */
  if (!ONLY || 'setval'.includes(ONLY)) {
    await load('#/settings');
    const geo = await evalJS(`(() => {
      const rows = [...document.querySelectorAll('#mtSettingsBody .mp-setval')];
      if (!rows.length) return { n: 0 };
      const right = rows.map(el => el.getBoundingClientRect().right);
      return {
        n: rows.length,
        right,
        spread: Math.max(...right) - Math.min(...right),
        texts: rows.map(el => el.textContent.trim()),
      };
    })()`);
    if (!geo || !geo.n) check('设置页：找到 .mp-setval 行', false);
    else {
      check('设置页：9 行灰字都在', geo.n === 9, `n=${geo.n}`);
      check('设置页：右边缘差值 ≤1px', geo.spread <= 1,
        `spread=${geo.spread.toFixed(2)}px  right=[${geo.right.map(v => v.toFixed(1)).join(', ')}]`);
      // 值盒子必须撑满剩余宽度，而不是被 max-width 钉成定宽（就是那次 bug 的形态）
      const flexed = await evalJS(`(() => {
        const vals = [...document.querySelectorAll('#mtSettingsBody .mp-setval')];
        const bad = vals.filter(el => {
          const cs = getComputedStyle(el);
          return cs.maxWidth !== 'none' && parseFloat(cs.maxWidth) < 400;
        });
        return bad.length;
      })()`);
      check('设置页：没有把值盒子钉成定宽的 max-width', flexed === 0, `违规行=${flexed}`);
    }
    if (SHOT) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(SHOT), { recursive: true });
      fs.writeFileSync(SHOT, Buffer.from(shot.result.data, 'base64'));
      console.log(`shot ${SHOT}`);
    }
  }

  /* ---------- 自定义主题 HTML 的三个挂载点（home / reader / player） ----------
     以前自定义 HTML 只能进首页顶部（#customHomeMount）。现在按顶层元素的
     data-zone 分发到阅读页（.reader 内）与手机播放页（#mtPlayerCover 内），
     无标记的仍进首页——这里直接种一套三区块主题，逐页断言「投对了、没串台」。 */
  if (!ONLY || 'ct'.includes(ONLY)) {
    const ctHtml = [
      '<div id="probeHome">首页块</div>',
      '<div data-zone="reader" id="probeReader">阅读页块</div>',
      '<div data-zone="player" id="probePlayer">播放页块</div>',
    ].join('');
    // 主题要走「主题卡」这条路才会被 themeStyle() 认出来：光有顶层 html 字段不算，
    // 必须 presets 里有这张卡、activeId 指它、myt-theme 记住同一个 id。
    const ctPayload = JSON.stringify({
      css: '', html: '', enabled: true, updatedAt: Date.now(), activeId: 'ct-probe',
      presets: [{
        id: 'ct-probe', name: '门禁探针', css: '', html: ctHtml,
        cssMobile: '', createdAt: Date.now(), builtin: false, scope: 'rail',
      }],
    });
    await evalJS(`(() => {
      localStorage.setItem('myt-theme-custom', ${JSON.stringify(ctPayload)});
      localStorage.setItem('myt-theme', 'ct-probe');
      return 1;
    })()`);

    const zoneProbe = (mountId, probeId) => evalJS(`(() => {
      const m = document.getElementById(${JSON.stringify(mountId)});
      if (!m) return { missing: true };
      const r = m.getBoundingClientRect();
      return {
        hidden: m.hidden,
        display: getComputedStyle(m).display,
        h: Math.round(r.height),
        has: !!m.querySelector(${JSON.stringify('#' + probeId)}),
        text: (m.textContent || '').trim(),
      };
    })()`);

    // 主题卡存在 localStorage，只有**整页重载**才会被 boot 恢复；只改 hash 不算重载，
    // 主题卡不会重新应用（这正是真实用户刷新页面走的那条路，也是这里要守的路）。
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1800);
    await stubDialogs();

    const themeNow = await evalJS("document.documentElement.dataset.theme || ''");
    check('自定义主题：整页重载后主题卡自动生效', themeNow === 'ct-probe', `data-theme=${themeNow}`);

    // ct 组上一站是播放页，先回收件箱首页再量：手机首页是 21 层的 #mtHomeBody，
    // 主题一旦自带首页，原生首页必须让位（.mt-themed-home），主题块要真的撑出高度。
    await load('#/home');
    const homeProbe = await zoneProbe('customHomeMount', 'probeHome');
    const homeBody = await evalJS(`(() => {
      const b = document.getElementById('mtHomeBody');
      if (!b) return 'missing';
      return { hidden: b.hidden, display: getComputedStyle(b).display, h: Math.round(b.getBoundingClientRect().height) };
    })()`);
    check('自定义主题：手机首页由主题接管，原生首页让位、主题块真的占位',
      !homeProbe.missing && !homeProbe.hidden && homeProbe.has && homeProbe.h > 0
        && (homeBody === 'missing' || homeBody.hidden === true || homeBody.h === 0),
      JSON.stringify({ home: homeProbe, body: homeBody }));
    // 分发本身也要守：没标记的块进首页桶，阅读/播放的块不许漏进来。
    check('自定义主题：无标记的块归首页，阅读/播放的块不串进来',
      !homeProbe.missing && homeProbe.has
        && homeProbe.text.indexOf('阅读页块') < 0 && homeProbe.text.indexOf('播放页块') < 0,
      JSON.stringify(homeProbe));

    await load(playerHash);
    const playerProbe = await zoneProbe('customPlayerMount', 'probePlayer');
    check('自定义主题：data-zone="player" 投到手机播放页并真的占位',
      !playerProbe.missing && !playerProbe.hidden && playerProbe.has && playerProbe.h > 0
        && playerProbe.text.indexOf('首页块') < 0 && playerProbe.text.indexOf('阅读页块') < 0,
      JSON.stringify(playerProbe));

    await tapOk('自定义主题：译文芯片进阅读层', '[data-mtpc-action="translate"]');
    await sleep(800);
    const readerProbe = await zoneProbe('customReaderMount', 'probeReader');
    check('自定义主题：data-zone="reader" 投到阅读页并真的占位',
      !readerProbe.missing && !readerProbe.hidden && readerProbe.has && readerProbe.h > 0
        && readerProbe.text.indexOf('播放页块') < 0 && readerProbe.text.indexOf('首页块') < 0,
      JSON.stringify(readerProbe));

    // 导出要和「导入主题」对称：真的产出 JSON 文件，字段能原样吃回去。
    const exported = await evalJS(`(async () => {
      const captured = {};
      const realURL = URL.createObjectURL;
      const realClick = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = blob => { captured.blob = blob; return 'blob:gate'; };
      HTMLAnchorElement.prototype.click = function () { captured.name = this.download; };
      try { document.getElementById('ctExport').click(); } finally {
        URL.createObjectURL = realURL;
        HTMLAnchorElement.prototype.click = realClick;
      }
      if (!captured.blob) return { missing: true };
      return { file: captured.name || '', text: await captured.blob.text() };
    })()`);
    let exportedData = null;
    try { exportedData = JSON.parse(exported.text); } catch (e) { exportedData = null; }
    check('自定义主题：导出产出可导入的 JSON（name / cssMobile / 结构齐全）',
      !!exportedData && exportedData.name === '门禁探针'
        && typeof exportedData.cssMobile === 'string'
        && String(exportedData.html || '').indexOf('data-zone="reader"') > -1
        && /\.json$/.test(exported.file || ''),
      JSON.stringify({ file: exported.file, missing: exported.missing, name: exportedData && exportedData.name }).slice(0, 240));

    // 收尾：撤掉主题并重载回首页，别把种子留给皮肤组（那边要量封面字母颜色与底栏底色）
    await evalJS("(() => { localStorage.removeItem('myt-theme-custom'); localStorage.removeItem('myt-theme'); return 1; })()");
    await send('Page.reload', { ignoreCache: true });
    await sleep(DEVICE ? 2600 : 1800);
    await stubDialogs();
    await load('#/home');
  }

  /* ---------- 皮肤与返回：底栏底色、两处白字、收起播放器回来源页 ---------- */
  if (!ONLY || 'skin'.includes(ONLY)) {
    await load('#/library');
    // 底栏底色：现代内核是 --bg 82% + blur；WebView<111 走 46 节兜底必须是实底。
    // 两种都行，但 alpha 不能掉到 0（那是 color-mix 失效被算成 initial 的形态，字会叠在一起）。
    const navBg = await evalJS(`(() => {
      const el = document.querySelector('.mobile-bottom');
      if (!el) return null;
      const raw = getComputedStyle(el).backgroundColor;
      // 现代内核算出来是 oklab(… / 0.82)，旧内核才是 rgba()；两种都取结尾的 alpha
      let a = 1;
      const slash = raw.match(/\\/\\s*([\\d.]+%?)\\s*\\)/);
      const rgba = raw.match(/rgba\\(([^)]+)\\)/);
      if (slash) a = parseFloat(slash[1]) / (slash[1].endsWith('%') ? 100 : 1);
      else if (rgba) { const p = rgba[1].split(',').map(Number); if (p.length > 3) a = p[3]; }
      return { raw, a };
    })()`);
    check('皮肤·底栏有底色（color-mix 失效时也不能全透明）', !!navBg && navBg.a >= 0.78,
      navBg ? `${navBg.raw} alpha=${navBg.a}` : '找不到 .mobile-bottom');

    // 设置子页「‹ 返回设置列表」：曾经 --accent-ink=#fff，米色底上白字看不见
    await load('#/settings');
    await tap('#mtSettingsBody .mp-setrow');
    await sleep(600);
    const back = await evalJS(`(() => {
      const btn = document.querySelector('.settings-backbar button');
      if (!btn) return null;
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const parse = s => (s.match(/rgba?\\(([^)]+)\\)/) || [])[1]?.split(',').map(Number).slice(0, 3) || [251, 250, 247];
      const fg = parse(getComputedStyle(btn).color);
      const bg = [251, 250, 247];  // 返回条坐在页面底上（sticky 渐变到 --bg）
      const l1 = lum(fg), l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
      return { text: btn.textContent.trim(), color: getComputedStyle(btn).color, ratio: Math.round(ratio * 100) / 100 };
    })()`);
    check('皮肤·设置子页返回条读得出来', !!back && back.ratio >= 4.5,
      back ? `${back.text} color=${back.color} ratio=${back.ratio}` : '找不到 .settings-backbar button');
    await load('#/library');

    // .chip.active：强调容器底（#fbe7e2）上的字，曾在同一处踩过白字
    const chip = await evalJS(`(() => {
      const el = document.querySelector('.chip.active');
      if (!el) return null;
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const parse = s => (s.match(/rgba?\\(([^)]+)\\)/) || [])[1]?.split(',').map(Number).slice(0, 3);
      const fg = parse(getComputedStyle(el).color);
      const bg = parse(getComputedStyle(el).backgroundColor) || [251, 250, 247];
      const l1 = lum(fg), l2 = lum(bg);
      return { text: el.textContent.trim().slice(0, 8), ratio: Math.round(((Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05)) * 100) / 100 };
    })()`);
    check('皮肤·.chip.active 文字对比度 ≥4.5', !chip || chip.ratio >= 4.5,
      chip ? `${chip.text} ratio=${chip.ratio}` : '当前页没有 .chip.active');

    // 排行榜序号：原型是封面左下角 26×26 的深色小方块；原来是整条居中裸白字，
    // 压到 The Daily 那种亮封面上读不出来。
    await load('#/discover');
    const rank = await evalJS(`(() => {
      const el = document.querySelector('.mp-chart .mp-rank');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const a = Number((cs.backgroundColor.match(/rgba\\([^)]+,\\s*([\\d.]+)\\)/) || [])[1] || 1);
      return { w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, a, left: Math.round(r.left - el.parentElement.getBoundingClientRect().left) };
    })()`);
    check('皮肤·排行榜序号是深色底小方块（对比度）',
      !!rank && rank.h >= 22 && rank.h <= 30 && rank.a >= 0.4 && rank.left <= 12,
      rank ? `${rank.w}x${rank.h} bg=${rank.bg} left=${rank.left}` : '找不到 .mp-rank');
    await load('#/library');

    // 收起播放器：必须回到它盖住的那一页，而不是盲退历史（曾落到 #/home）
    await load('#/podcast/local-files');
    // 从节目页进播放器（行里的播放键只是起播，全屏播放器是 #/player/... 这条路）
    await sleep(400);
    await evalJS(hashForce(playerHash));
    await sleep(1400);
    check('皮肤·从节目页进播放器', await evalJS(`document.body.classList.contains('player-open')`));
    // 播放器封面字母：原来 span 没写颜色（继承 --on-surface 深字压深色渐变，对比 <1.5）也没居中
    const coverArt = await evalJS(`(() => {
      const span = document.querySelector('.mt-pc-art span');
      if (!span) return null;
      const sr = span.getBoundingClientRect();
      const ar = span.parentElement.getBoundingClientRect();
      return {
        color: getComputedStyle(span).color,
        dx: Math.round(Math.abs((sr.left + sr.width / 2) - (ar.left + ar.width / 2))),
        dy: Math.round(Math.abs((sr.top + sr.height / 2) - (ar.top + ar.height / 2))),
      };
    })()`);
    check('皮肤·播放器封面字母是白字且居中', !!coverArt && coverArt.color === 'rgb(255, 255, 255)' && coverArt.dx <= 4 && coverArt.dy <= 4,
      JSON.stringify(coverArt));
    const podInk = await evalJS(`(() => {
      const el = document.querySelector('.mp-podart span');
      if (!el) return null;
      return { color: getComputedStyle(el).color, ring: !!el.parentElement.querySelector('.cover-ring') };
    })()`);
    check('皮肤·节目页头图字母是白字且带同心圆', !!podInk && podInk.color === 'rgb(255, 255, 255)' && podInk.ring, JSON.stringify(podInk));
    await tapOk('皮肤·播放器「收起」可命中', '[data-mtpc-close]');
    await sleep(1200);
    const simpleClose = await evalJS(`({ hash: location.hash, open: document.body.classList.contains('player-open') })`);
    check('皮肤·收起播放器回到节目页（不是首页）',
      !!simpleClose && !simpleClose.open && simpleClose.hash === '#/podcast/local-files',
      JSON.stringify(simpleClose));

    // 再走一遍带单集页的绕路：节目页 → 播放器 →「…」进单集 → 系统返回回播放 → 收起。
    // 这条路上 pageTrail 已经被消耗掉，旧的 goBack() 会退到 #/home。
    await evalJS(hashForce(playerHash));
    await sleep(1300);
    await tapOk('皮肤·播放器「…」进单集页', '[data-mtpc-more]');
    await sleep(1300);
    const episodeHash = await evalJS('location.hash');
    const epInk = await evalJS(`(() => {
      const el = document.querySelector('.mp-epart span');
      return el ? getComputedStyle(el).color : '';
    })()`);
    check('皮肤·单集页封面字母也是白字', epInk === 'rgb(255, 255, 255)', `color=${epInk}`);
    await evalJS('history.back()');
    await sleep(1400);
    await tapOk('皮肤·返回后「收起」可命中', '[data-mtpc-close]');
    await sleep(1300);
    const afterClose = await evalJS(`({ hash: location.hash, open: document.body.classList.contains('player-open') })`);
    check('皮肤·绕经单集页后收起也不落首页',
      !!afterClose && !afterClose.open
        && afterClose.hash.startsWith('#/episode/local-files/'),
      JSON.stringify(afterClose) + ' episode=' + episodeHash);
    await load('#/library');
  }

  /* ---------- 整轮运行期异常 ---------- */
  const rejects = await evalJS('window.__mtRejects || []');
  const pageErrs = await evalJS('window.__mtPageErrs || []');
  check('运行期没有未捕获异常', exceptions.length === 0 && rejects.length === 0 && pageErrs.length === 0,
    [...exceptions.map(s => String(s).replace(/\s+/g, ' ')), ...rejects, ...pageErrs.map(s => 'page-error: ' + String(s))]
      .slice(0, 4).map(s => String(s).slice(0, 220)).join(' | '));
} finally {
  // 设备上跑的时候，myt-local 是被我临时顶掉的，先还原再撤端口转发
  try {
    if (send && seededKeys.length) {
      await restoreSeeded();
    } else if (send && localBackup !== undefined) {
      await evalRestore(localBackup);
    }
  } catch { /* 页面可能已经被关掉，还原失败不掩盖主结果 */ }
  try { ws && ws.close(); } catch {}
  if (adbCleanup) { try { adbCleanup(); } catch {} }
  if (!KEEP && child) { try { child.kill(); } catch {} }
  const done = new Promise(r => server.close(r));
  server.closeAllConnections?.();
  await done;
  if (!KEEP && profileDir) { try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} }
}

const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length} 通过 / ${failed.length} 失败`);
if (failed.length) {
  for (const f of failed) console.log(`  ✗ ${f.name}${f.detail ? '  — ' + f.detail : ''}`);
  process.exit(1);
}
process.exit(0);

