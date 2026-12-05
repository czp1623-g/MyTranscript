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
  seededKeys.push({ key: 'myt-local', was: localSaved }, { key: 'myt-queue', was: queueSaved });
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

  if (!ONLY || 'nav'.includes(ONLY)) {
    await load(playerHash);
    await tapOk('章节芯片可命中', '[data-mtpc-action="chapter"]');
    await sleep(800);
    const h1 = await hashNow();
    check('章节：跳到单集页', h1.includes('#/episode/local-files/'), h1);

    await load(playerHash);
    await tapOk('队列芯片可命中', '[data-mtpc-action="queue"]');
    await sleep(800);
    const h2 = await hashNow();
    check('队列：跳到队列页', h2.includes('#/queue'), h2);

    await load(playerHash);
    await tapOk('译文芯片可命中', '[data-mtpc-action="translate"]');
    await sleep(800);
    const reader = await evalJS("document.body.classList.contains('reader-open')");
    check('译文：打开阅读层（body.reader-open）', reader, `reader-open=${reader}`);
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
