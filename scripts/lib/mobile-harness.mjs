// 手机形态的浏览器夹具：静态服务器 + Edge headless + CDP。
//
// preview_mobile.mjs（截图）和 check_android_shell.mjs（验收）共用这一份，
// 免得两套启动参数/端口/UA 各写一遍，改一处漏一处。
//
// 用法：
//   import { openMobile } from './lib/mobile-harness.mjs';
//   const page = await openMobile({ width: 390, height: 844, hash: '#/home' });
//   await page.evaluate('location.hash');
//   await page.screenshot('D:/tmp/x.png');
//   await page.close();

import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SITE = path.join(ROOT, 'site');

// 安卓 Android 16 / Chrome 157，和真机 WebView 同代，尽量贴住
export const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 16; 2407FRK8EC) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36';

const CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

export function findEdge() {
  return CANDIDATES.find(p => fs.existsSync(p)) || '';
}

/** 只读 site/ 的静态服务器；端口交给系统分配，避免两个脚本撞 8766。 */
export async function startSiteServer(root = SITE) {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(String(req.url || '/').split('?')[0]);
    if (rel === '/' || rel === '') rel = '/player.html';
    const abs = path.join(root, rel);
    if (!abs.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(abs, (err, buf) => {
      if (err) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404');
        return;
      }
      res.writeHead(200, {
        'content-type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(buf);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    port,
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise(r => {
      server.closeAllConnections?.();
      server.close(r);
    }),
  };
}

/**
 * 起一个手机视口的页面。
 * @param {object} opts
 * @param {number} [opts.width=390] @param {number} [opts.height=844]
 * @param {number} [opts.dpr=2]
 * @param {string} [opts.hash='#/home'] @param {string} [opts.url]
 * @param {number} [opts.wait=1200] 导航后等首屏渲染
 * @param {boolean} [opts.keep] 保留 Edge 实例给下一次复用
 * @param {string} [opts.seed] 导航前执行的初始化脚本（Page.addScriptToEvaluateOnNewDocument）
 */
export async function openMobile(opts = {}) {
  const width = opts.width || 390;
  const height = opts.height || 844;
  const dpr = opts.dpr || 2;
  const wait = opts.wait == null ? 1200 : opts.wait;
  const edge = findEdge();
  if (!edge) throw new Error('找不到 Edge，改 mobile-harness 里的 CANDIDATES');

  const server = await startSiteServer();
  const profileDir = path.join(os.tmpdir(), 'myt-harness-profile');
  const cdpPort = 9350 + Math.floor(Math.random() * 40);

  fs.rmSync(profileDir, { recursive: true, force: true });
  const child = spawn(edge, [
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
    `--remote-debugging-port=${cdpPort}`,
    '--disable-gpu',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${dpr}`,
    `--user-agent=${ANDROID_UA}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: 'ignore' });

  let exited = false;
  child.on('exit', () => { exited = true; });

  const targets = async () => {
    const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
    return res.json();
  };

  let page = null;
  for (let i = 0; i < 80; i++) {
    if (exited) throw new Error('Edge 启动即退出');
    try {
      const list = await targets();
      page = list.find(t => t.type === 'page');
      if (page) break;
    } catch { /* 端口还没起 */ }
    await sleep(150);
  }
  if (!page) throw new Error('Edge 调试端口没起来');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params?.exceptionDetails || {};
      errors.push(d.exception?.description || d.text || 'exception');
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      errors.push((msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' '));
    }
  });
  await new Promise((res, rej) => {
    ws.addEventListener('open', res);
    ws.addEventListener('error', rej);
  });

  const send = (method, params = {}) =>
    new Promise(res => {
      const id = ++seq;
      pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return r.result?.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: true,
  });
  if (opts.seed) await send('Page.addScriptToEvaluateOnNewDocument', { source: opts.seed });

  const hash = opts.hash || '';
  const url = opts.url || `${server.origin}/player.html${hash.startsWith('#') ? hash : ''}`;
  await send('Page.navigate', { url });
  await sleep(wait);

  if (hash && !opts.url) {
    await evaluate(`(() => {
      if (location.hash !== ${JSON.stringify(hash)}) {
        location.hash = ${JSON.stringify(hash)};
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
      return location.hash;
    })()`);
    await sleep(600);
  }

  const screenshot = async out => {
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
    return out;
  };

  const close = async () => {
    try { ws.close(); } catch {}
    try { child.kill(); } catch {}
    await sleep(120);
    await server.close();
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };

  return { send, evaluate, screenshot, errors, close, width, height, origin: server.origin };
}
