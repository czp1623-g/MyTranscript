// 原型自检截图：内置静态服务器 + Edge headless + CDP。
// 用法：
//   node shot.mjs --q "only=phone&state={\"route\":\"wall\"}" D:/tmp/ct/wall.png
//   node shot.mjs --q "only=phone" D:/tmp/ct/wall-pan.png --pan "-2400,-3100"
//   node shot.mjs --q "only=phone&route=wall" D:/tmp/ct/wall-pinch.png --pinch "120,320;320,90"   # 双指捏合 + 档位吸附
//   node shot.mjs --q "only=phone&route=wall&cols=2" D:/tmp/ct/wall-cols2.png                     # 直接落到某个镜头档位
//   node shot.mjs --q "frames=0" D:/tmp/ct/board.png --width 1440 --height 1000 --dpr 1 --full
//   node shot.mjs --all D:/tmp/ct/sweep.png            # 全部路由逐个量，不截图
//   node shot.mjs --all --width 360 --height 640 ...   # 窄屏那一轮
//
// 打印的 info 是断言口径，不是「没报错」：
//   overflow  横向溢出（排除用 ellipsis 截断的文本节点）
//   small     命中区 < 32px 的可点元素
//   clipped   文字被切掉半行
//   sbRule / sbScroll  零滚动条（一个都不许画出来，但必须还能滚）
//   wall      封面墙覆盖：视口内除 6pt 缝以外不许有空洞；拖到远处仍然铺满
//   pinches   双指捏合：过程中连续缩放、松手吸附到固定档位、锚点封面不换、无空洞
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const OUT = args.find(a => /\.png$/i.test(a)) || 'D:/tmp/ct/shot.png';
const argOf = (name, dflt) => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : dflt; };
const W = Number(argOf('--width', 390));
const H = Number(argOf('--height', 844));
const DPR = Number(argOf('--dpr', 2));
const Q = argOf('--q', '');
const WAIT = Number(argOf('--wait', 900));
const FULL = args.includes('--full');
/* --all：把 24 条路由 + 9 种状态逐个真机尺寸量一遍（不截图），任何一条
   overflow / small / clipped / sbRule / rootOverflowX 不为空就退出码 1。 */
const ALL = args.includes('--all');
/* --pan "dx,dy;dx,dy"：用真实鼠标拖拽把封面墙推若干段，每段之后都重新量覆盖 */
const PANS = String(argOf('--pan', '')).split(';').map(s => s.trim()).filter(Boolean).map(s => s.split(',').map(Number));
/* --pinch "d0,d1;d0,d1"：两指间距从 d0 到 d1（px），真实触摸事件 */
const PINCH = String(argOf('--pinch', '')).split(';').map(s => s.trim()).filter(Boolean).map(s => s.split(',').map(Number));
const SERVE_PORT = 8795, CDP_PORT = 9345;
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
const profileDir = path.join(os.tmpdir(), 'myt-covertint-profile-' + process.pid);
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
  /* cache-buster 必须排在最后且用 & 连接：拼在 ? 前面会把 only=phone 之类参数挤掉 */
  const qs = [Q || (ALL ? 'only=phone' : ''), ALL && W < 390 ? 'device=small' : '', '_t=' + Date.now()].filter(Boolean).join('&');
  await send('Page.navigate', { url: `http://127.0.0.1:${SERVE_PORT}/index.html?${qs}` });
  await sleep(WAIT);

  /* --tap "x,y"：真实触摸点按（Input.dispatchTouchEvent 一条 down/up），用来验「手指点封面能不能进详情」。
     程序化 .click() 会绕过 pointer capture，测不出「click 被墙吃掉」这类 bug。 */
  const tapAt = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }] });
    await sleep(40);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(500);
  };
  const TAP = String(argOf('--tap', '')).split(',').filter(Boolean).map(Number);
  if (TAP.length === 2) await tapAt(TAP[0], TAP[1]);

  /* --hold "x,y"：真实长按（touchStart → 620ms → touchEnd），验「底栏按住出二级菜单」。
     程序化 pointerdown 计时会让 460ms 的阈值失真，必须让手指真的按住那么久。 */
  const HOLD = String(argOf('--hold', '')).split(',').filter(Boolean).map(Number);
  const holdAt = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }] });
    await sleep(620);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(260);
  };
  if (HOLD.length === 2) await holdAt(HOLD[0], HOLD[1]);

  /* 真实拖拽：分 12 步移动，每步之间让出一帧，保证 pointermove 真的被派发 */
  const pan = async (dx, dy) => {
    const x0 = Math.round(W / 2), y0 = Math.round(H / 2);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 12; i++) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x0 + (dx * i) / 12), y: Math.round(y0 + (dy * i) / 12), button: 'left', buttons: 1 });
      await sleep(16);
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(x0 + dx), y: Math.round(y0 + dy), button: 'left', clickCount: 1 });
    await sleep(800); /* 等惯性停下来 */
  };

  const wallProbe = `(() => {
    const w = document.querySelector('.phone .wall');
    if (!w) return null;
    const wr = w.getBoundingClientRect();
    const cellsEl = w.querySelector('.wall-cells');
    const GAP = Number((cellsEl && cellsEl.dataset.gap) || 6);
    /* 格子用真实类名 + 真实挂点：播客 .mp-pcell[data-open-podcast]、电台 .mp-rrow[data-radio-row] */
    const rects = [...w.querySelectorAll('.mp-pcell[data-open-podcast],.mp-rrow[data-radio-row],.mp-herocell')].map(n => { const r = n.getBoundingClientRect(); return { l: r.left - wr.left, t: r.top - wr.top, r: r.right - wr.left, b: r.bottom - wr.top }; });
    const VW = Math.round(wr.width), VH = Math.round(wr.height);
    /* 2px 扫描线：视口内除缝以外不许有空洞（缝宽从 data-gap 读，不写死）。
       贴到视口左右边缘的空白不算洞（墙是无限的，边缘外还有格子）。 */
    let maxGap = 0, holes = 0;
    for (let y = 1; y < VH; y += 2) {
      let run = 0, runStart = 0;
      for (let x = 1; x < VW; x += 2) {
        let cov = false;
        for (const r of rects) { if (x >= r.l && x <= r.r && y >= r.t && y <= r.b) { cov = true; break; } }
        if (cov) {
          if (run > 0 && runStart > 1 && x < VW - 1) {
            const g = run * 2;
            if (g > maxGap) maxGap = g;
            if (g > GAP + 2) holes++;
          }
          run = 0;
        } else { if (run === 0) runStart = x; run++; }
      }
    }
    return { cells: rects.length, maxGap, holes, vw: VW, vh: VH, gap: GAP,
      kind: w.dataset.wallkind || 'shows',
      /* 镜头档位自检：格子边长（取最常见的 1 栏宽）+ 墙中心此刻是哪张封面。
         后者读渲染器反射的 data-center（按逻辑格算），不用「离中心最近的格子」——
         6pt 缝宽不随镜头变，中心落在缝上时最近格会翻面。 */
      cellW: (() => { const ws = rects.map(r => Math.round(r.r - r.l)); const m = {}; ws.forEach(w => { m[w] = (m[w] || 0) + 1; }); return Number(Object.keys(m).sort((a, b) => m[b] - m[a])[0] || 0); })(),
      /* 信息密度档：tiny 下电台台名必须整组收掉（截断成「N…」是噪点）。
         names 数「真的画出来了的台名」，隐藏了的不算。 */
      density: (cellsEl && cellsEl.dataset.density) || null,
      names: [...w.querySelectorAll('.mp-rrow .mp-rtext')].filter(n => getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0).length,
      /* 编辑卡：tiny 档必须 0（那一档只有封面），mid/big 档必须有一部分（不然同一张封面一屏重复 3–4 次） */
      cards: w.querySelectorAll('.mp-pcell[data-card]').length,
      marks: [...w.querySelectorAll('.mp-rrow img.st-mark')].filter(i => i.complete && i.naturalWidth > 0).length,
      markDegraded: w.querySelectorAll('.mp-rrow [data-mark-fail]').length,
      /* 首页 hero（继续收听）与「↩ 继续收听」的关系：hero 至少一半在屏上时 chip 必须收起；
         hero 被拖远时 chip 必须浮出、尺寸够点、且在底栏上方。这是墙＝首页的核心回路。 */
      recenter: (() => {
        const hero = w.querySelector('.mp-herocell');
        const chip = document.querySelector('.phone .wall-recenter');
        if (!hero && !chip) return null;
        let heroVis = null;
        if (hero) {
          const r = hero.getBoundingClientRect();
          const vw = Math.min(r.right, wr.right) - Math.max(r.left, wr.left);
          const vh = Math.min(r.bottom, wr.bottom) - Math.max(r.top, wr.top);
          heroVis = vw >= r.width * 0.5 && vh >= r.height * 0.5;
        }
        if (!chip) return { missing: true, heroVis };
        const cr = chip.getBoundingClientRect();
        const dock = document.querySelector('.phone .dock');
        return { hidden: chip.hidden, heroVis, w: Math.round(cr.width), h: Math.round(cr.height),
          top: Math.round(cr.top - wr.top), bottom: Math.round(cr.bottom - wr.top),
          dockTop: dock ? Math.round(dock.getBoundingClientRect().top - wr.top) : 0 };
      })(),
      under: (w.querySelector('.wall-cells') || {}).dataset ? w.querySelector('.wall-cells').dataset.center || null : null };
  })()`;
  const homeBad = (r) => {
    const c = r && r.recenter;
    if (!c || c.missing) return c ? ['墙上有 hero 却没有「继续收听」按钮'] : [];
    const out = [];
    if (c.heroVis !== null && c.hidden !== c.heroVis) {
      out.push(c.heroVis ? 'hero 还在屏上，「继续收听」却浮着' : 'hero 已离屏，「继续收听」没浮出');
    }
    if (!c.hidden) {
      if (!(c.w >= 32 && c.h >= 32)) out.push('继续收听命中区 ' + c.w + '×' + c.h);
      if (c.bottom > c.dockTop) out.push('继续收听压到底栏 bottom=' + c.bottom + ' dockTop=' + c.dockTop);
      if (c.top < 0) out.push('继续收听跑到屏外 top=' + c.top);
    }
    return out;
  };
  /* 密度档与格子边长必须一致（渲染器按 1 栏边长写 data-density） */
  const densOf = (c) => (c <= 74 ? 'tiny' : c >= 118 ? 'big' : 'mid');
  const densBad = (r) => {
    if (!r || !r.density) return [];
    const out = [];
    if (r.density !== densOf(r.cellW)) out.push('密度档 ' + r.density + ' 与 cellW=' + r.cellW + ' 对不上（应为 ' + densOf(r.cellW) + '）');
    if (r.density === 'tiny' && r.names > 0) out.push('tiny 档还画着 ' + r.names + ' 条台名（应整组收掉）');
    if (r.kind === 'shows' && r.density === 'tiny' && r.cards > 0) out.push('tiny 档还画着 ' + r.cards + ' 张编辑卡（小格只放封面）');
    if (r.kind === 'shows' && r.density !== 'tiny' && r.cellW && r.cards === 0) out.push('mid/big 档没有一张编辑卡（重复封面会一屏糊成一片）');
    /* 电台：有官方图形标的那三个台必须真加载出来（BBC / NPR / KEXP） */
    if (r.kind === 'radio' && r.markDegraded) out.push('台标退化成字标 ' + r.markDegraded + ' 个');
    return out;
  };

  /* 封面真加载了没有：cover-img 必须是 complete + naturalWidth>0；
     加载失败的图 onerror 会自己摘掉，所以父节点上的 data-cover-fail 也要算失败
     （否则「图挂了自己删」会把门禁骗过去）。 */
  const artProbe = `(() => {
    const imgs = [...document.querySelectorAll('.phone img.cover-img')];
    const bad = imgs.filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src'));
    const failed = [...document.querySelectorAll('.phone [data-cover-fail]')].map(n => n.className.split(' ')[0]);
    return { total: imgs.length, bad, failed, ok: imgs.length - bad.length };
  })()`;
  const artBad = (r) => {
    if (!r) return ['封面探针为空'];
    const out = [];
    if (r.bad.length) out.push('封面加载失败 ' + r.bad.length + '/' + r.total + ' ' + r.bad.slice(0, 3).join(' | '));
    if (r.failed.length) out.push('封面 onerror 退化成渐变 ' + r.failed.length + ' ' + r.failed.slice(0, 3).join(' | '));
    return out;
  };
  /* 底栏长按菜单：贴底栏 + 行数够 + 不把「当前屏已有的事」再列一遍
     （电台分类 chip / 搜索按钮 / 胶囊上的播放键 / 播客库的 ＋RSS 都算重复） */
  const dockMenuBad = (m) => {
    if (!m) return ['长按后没有 #dockMenu'];
    const bad = [];
    if (m.rows < 3) bad.push('行数 ' + m.rows);
    if (m.top >= m.dockTop) bad.push('菜单没在底栏上方 top=' + m.top + ' dockTop=' + m.dockTop);
    if (m.w < 180) bad.push('宽 ' + m.w);
    const a = m.acts || [];
    const dup = { library: ['addrss', 'dockform'], search: ['searchgo'], pill: ['toggle'], radio: [] };
    (dup[m.key] || []).forEach((x) => { if (a.includes(x)) bad.push('重复了当前屏已有的入口 ' + x); });
    if (m.key === 'radio' && a.some((x) => x.startsWith('rseg:'))) bad.push('电台菜单又列了一遍分类 chip');
    if (m.key === 'library' && !a.includes('wall')) bad.push('浏览菜单没有回封面墙的入口');
    return bad;
  };
  /* 按下反馈探针：往当前屏里真实派发 pointerdown，要求
     1) 命中元素拿到 .is-press（JS 兜底路径，不依赖 :active 的 300ms）；
     2) 计算样式真的变了（scale < 1 / opacity < 1 / filter 不是 none）；
     3) 布局盒一像素都没动（反馈不许引起重排）；
     4) pointerup 之后类被摘掉（不然会「按完还缩着」）。 */
  const pressProbe = `(() => {
    const root = document.querySelector('.phone');
    if (!root) return { total: 0, checked: 0, bad: ['no-phone'] };
    const SEL = 'button,[role="button"],[data-route],[data-act],[data-open-podcast],[data-open-episode],' +
      '[data-setrow],[data-setpane],[data-libchip],[data-radio-row],[data-mtpc-action],[data-quick],' +
      '[data-sheet2],[data-dl-remove],[data-local-del],[data-open-episode]';
    const vis = [...root.querySelectorAll(SEL)].filter((n) => {
      if (n.disabled || n.classList.contains('screen')) return false;
      const r = n.getBoundingClientRect();
      return r.width > 6 && r.height > 6 && r.bottom > 6 && r.top < root.clientHeight - 6;
    });
    if (!vis.length) return { total: 0, checked: 0, bad: [] };
    const bad = [];
    let checked = 0;
    for (const n of vis.slice(0, 6)) {
      const before = n.getBoundingClientRect();
      /* 布局盒用 offset* 量：getBoundingClientRect 会把 scale 算进去，那不是重排 */
      const lw = n.offsetWidth, lh = n.offsetHeight, lx = n.offsetLeft, ly = n.offsetTop;
      const cx = before.left + before.width / 2, cy = before.top + before.height / 2;
      n.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX: cx, clientY: cy }));
      const cls = n.classList.contains('is-press');
      const cs = getComputedStyle(n);
      const sc = cs.scale && cs.scale !== 'none' ? parseFloat(cs.scale) : 1;
      const op = parseFloat(cs.opacity);
      const fil = !!(cs.filter && cs.filter !== 'none');
      const shift = Math.abs(n.offsetWidth - lw) + Math.abs(n.offsetHeight - lh) + Math.abs(n.offsetLeft - lx) + Math.abs(n.offsetTop - ly);
      n.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX: cx, clientY: cy }));
      const cleared = !n.classList.contains('is-press');
      checked++;
      const name = (n.className || n.tagName).toString().slice(0, 26);
      if (!cls) bad.push('无类:' + name);
      if (!(sc < 0.995 || op < 1 || fil)) bad.push('无视觉:' + name + '@' + sc);
      if (shift > 0.6) bad.push('按下位移:' + name + ' ' + shift.toFixed(1));
      if (!cleared) bad.push('按完不回弹:' + name);
    }
    return { total: vis.length, checked, bad };
  })()`;

  const pans = [];
  for (const [dx, dy] of PANS) {
    await pan(dx || 0, dy || 0);
    const r = await evaluate(wallProbe);
    pans.push(Object.assign({ dx, dy }, r || { cells: -1 }));
  }
  /* 拖动之后「↩ 继续收听」必须跟着 hero 在不在屏上出现 / 收起（墙＝首页的找回入口） */
  const panBad = pans.flatMap(p => homeBad(p).map(b => '(' + p.dx + ',' + p.dy + ') ' + b));
  if (pans.length) {
    console.log(panBad.length ? '\nRECENTER FAIL ' + panBad.join(' | ')
      : '\nRECENTER PASS ' + pans.length + ' 段（hero 离屏才浮出、点得中、不压底栏）');
    if (panBad.length) process.exitCode = 1;
  }

  /* --pinch "d0,d1;d0,d1"：两指捏合（真实触摸事件），每段断言四件事：
     1) 过程中格子边长确实在连续变（不是松手才跳）；
     2) 松手后吸附到**固定档位**（cellW ∈ 2/3/4/5/6/8 栏那六个值）；
     3) 两指中点下那张封面自始至终没换（锚点缩放）；
     4) 铺满无空洞。 */
  const pinches = [];
  if (PINCH.length) {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    for (const [d0, d1] of PINCH) {
      const before = await evaluate(wallProbe); /* 本段起点：上一段吸附后的档位 */
      const c = await evaluate(`(() => { const r = document.querySelector('.phone .wall').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      const pts = (d) => [{ x: Math.round(c.x - d / 2), y: Math.round(c.y), id: 1 }, { x: Math.round(c.x + d / 2), y: Math.round(c.y), id: 2 }];
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
      for (let i = 1; i <= 12; i++) {
        await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + ((d1 - d0) * i) / 12) });
        await sleep(16);
      }
      const mid = await evaluate(wallProbe);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(600); /* 等吸附动画走完 */
      const after = await evaluate(wallProbe);
      const base = (before.vw - (before.gap || 6) * 3) / 4;
      const LEVELS = [8, 6, 5, 4, 3, 2].map(n => Math.round(base * (4 / n)));
      const bad = [];
      if (!(mid && Math.abs(mid.cellW - before.cellW) >= 1)) bad.push('捏合过程中格子边长没变（mid=' + (mid && mid.cellW) + ' before=' + before.cellW + '）');
      if (d1 > d0 && mid && mid.cellW <= before.cellW) bad.push('张开双指却没放大');
      if (d1 < d0 && mid && mid.cellW >= before.cellW) bad.push('捏拢双指却没缩小');
      if (!after || !LEVELS.some(w => Math.abs(w - after.cellW) <= 1)) bad.push('松手后不是固定档位：cellW=' + (after && after.cellW) + ' 档位=' + LEVELS.join('/'));
      if (mid && mid.under !== before.under) bad.push('锚点封面在过程中换了：' + before.under + ' → ' + mid.under);
      if (after && after.under !== before.under) bad.push('锚点封面在吸附后换了：' + before.under + ' → ' + after.under);
      if (after && (after.holes > 0 || after.maxGap > (after.gap || 6) + 2)) bad.push('吸附后有空洞 holes=' + after.holes + ' maxGap=' + after.maxGap);
      bad.push(...densBad(mid), ...densBad(after));
      pinches.push({ d0, d1, before: before.cellW, mid: mid && mid.cellW, after: after && after.cellW, dens: (mid && mid.density) + ' → ' + (after && after.density), names: after && after.names, under: before.under + ' → ' + (after && after.under), bad });
    }
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  }

  const PROBE_SRC = `(() => {
    const P = document.querySelector('.phone');
    const de = document.documentElement;
    const all = [...P.querySelectorAll('*')];
    const scr = P.querySelector('.screen');
    const sr = scr.getBoundingClientRect();
    /* 两种真溢出：
       HSCROLL —— 自己是横向滚动容器且内容更宽（会滚出横向滚动条 / 版面被撑破）；
       BLEED   —— 自己没有被任何祖先裁掉，却伸出了屏幕边界。
       封面墙的格子伸到屏幕外是**故意**的（被 .wall 的 overflow:hidden 裁掉），不算。
       横向走马灯（.mp-hscroll）与芯片行（.mp-chips / .mp-podchips / .ms-chips）也是故意的：
       真机就这样横滑，且 sbRule 已经在查它们有没有画出滚动条。 */
    /* 注意：这段是模板字符串里的正则，\\s 必须写两遍，否则 \\s 会被吃成 s 白名单就失效 */
    const CAROUSEL = /(^|\\s)(mp-hscroll|mp-charts|mp-chips|mp-podchips|mp-epchips|ms-chips|mt-pc-chips|mt-rd-tabs|st-year)(\\s|$)/;
    const clippedBy = n => { let x = n.parentElement; while (x && x !== scr) { const cs = getComputedStyle(x); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') return true; x = x.parentElement; } return false; };
    const overflow = [];
    all.forEach(n => {
      const cs = getComputedStyle(n);
      const tag = (n.className || n.tagName) + '';
      if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth - n.clientWidth > 1) {
        if (!CAROUSEL.test(tag)) overflow.push('HSCROLL ' + tag + ' sw=' + n.scrollWidth + ' cw=' + n.clientWidth);
      }
      else if (cs.overflowX === 'visible' && !clippedBy(n)) {
        const r = n.getBoundingClientRect();
        if (r.width > 0 && (r.right - sr.right > 1 || sr.left - r.left > 1)) overflow.push('BLEED ' + tag + ' ' + Math.round(r.left - sr.left) + '..' + Math.round(r.right - sr.left));
      }
    });
    /* 触摸目标：可点元素任一边 < 32px 就算小。
       搜索框的 input 不算——真机的可点目标是包着它的 .mp-field，按 field 量。 */
    const tapBox = n => {
      if (n.tagName === 'INPUT') { const f = n.closest('.mp-field'); if (f) return f.getBoundingClientRect(); }
      return n.getBoundingClientRect();
    };
    const small = all.filter(n => {
      if (!n.matches('button,[role=button],a,input')) return false;
      const r = tapBox(n);
      return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32);
    }).map(n => { const r = tapBox(n); return (n.className || n.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); });
    const clipped = all.filter(n => {
      const cs = getComputedStyle(n);
      if (cs.overflow !== 'hidden' || cs.textOverflow === 'ellipsis') return false;
      /* 多行省略（-webkit-line-clamp）是有意截断：内核只渲染完整行，不会切出半行字，
         按 scrollHeight 判会把它当「文字被切」误报（.mp-row-t 做成两行时的实测）。 */
      if (cs.webkitLineClamp && cs.webkitLineClamp !== 'none') return false;
      if (![...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) return false;
      return n.scrollHeight - n.clientHeight > 2;
    }).map(n => (n.className || n.tagName) + ' sh=' + n.scrollHeight + ' ch=' + n.clientHeight);
    /* 零滚动条自检：overflow 为 auto/scroll 的元素（含根文档）一个都不许画出滚动条 */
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
    /* 歌词当前行：真机是 .tl-line.tl-cur（07-routes-pages.js），词是 .tl-word[data-s]，
       词状态 on / past（不是 active / said） */
    const on = P.querySelector('.tl-line.tl-cur');
    return {
      frames: document.querySelectorAll('.frame-slot').length,
      overflow, small, clipped,
      sbRule: rule.length ? rule : 0, sbScroll: scrollable, rootOverflowX: de.scrollWidth - de.clientWidth,
      w: scr ? scr.offsetWidth : 0, h: scr ? scr.offsetHeight : 0,
      /* 顶栏把内容压在下面了没有：hdrB 是浮动顶栏底边，first.top 是正文首元素的顶。
         first.top < hdrB - 4 且不是通栏屏（wall/radio/show）就是被压住了。 */
      hdrB: (() => { const n = P.querySelector('.hdr') || P.querySelector('.crumb'); return n ? Math.round(n.getBoundingClientRect().bottom) : 0; })(),
      first: (() => {
        const b = P.querySelector('.body'); if (!b) return null;
        const c = [...b.children].find(n => { const r = n.getBoundingClientRect(); return r.height > 2 && r.width > 2; });
        if (!c) return null;
        return { cls: String(c.className || c.tagName).slice(0, 28), top: Math.round(c.getBoundingClientRect().top) };
      })(),
      body: (() => { const b = P.querySelector('.body'); return b ? { ch: b.clientHeight, sh: b.scrollHeight, st: Math.round(b.scrollTop) } : null; })(),
      onLine: on ? { idx: on.parentElement.dataset.idx, lit: on.querySelectorAll('.tl-word.on,.tl-word.past').length, words: on.querySelectorAll('.tl-word').length } : null,
      /* 契约自检：底栏必须是真机 dock region 的结构，不是自造类名 */
      dock: {
        footer: !!P.querySelector('footer.dock[data-anchor=dock]'),
        pill: !!P.querySelector('#dockPill.dockpill'),
        pillrow: !!P.querySelector('#dockPill .pillrow'),
        pillcover: !!P.querySelector('#dockPill .pillcover'),
        pilltext: !!P.querySelector('#dockPill .pilltext .ptitle#pillTitle'),
        pillbar: !!P.querySelector('#dockPill .pillbar .pilltrack .pfill#pillFill'),
        nav: !!P.querySelector('nav.mobile-bottom#mobileNav'),
        navActive: P.querySelectorAll('#mobileNav button.active').length,
        legacy: P.querySelectorAll('.cell,.pill,.p-t,.p-1,.p-2,.p-btn,.segs,.ln,.w,.tabbar,.cbtn,.np-grab').length
      },
      /* 入口选择器：theme.css 挂在 html[data-theme] 上，和主题卡一致 */
      theme: de.dataset.theme || null,
      /* 功能入口：原型里每个能点的东西都要真把人送到一屏，不许停在 toast。
         data-stub 是以前「点了只弹一句『原型不实现』」的标记，必须清零。 */
      stubs: P.querySelectorAll('[data-stub]').length,
      setpane: (() => { const t = P.querySelector('#mtSetPaneTitle'); return t ? t.textContent.trim() : null; })(),
      setrows: P.querySelectorAll('[data-setrow]').length,
      sheet2: (() => {
        const s = P.querySelector('#msheet2');
        if (!s) return null;
        const panel = s.querySelector('.msheet-panel');
        return {
          title: (s.querySelector('#msheet2Title') || {}).textContent || '',
          rows: s.querySelectorAll('[data-sheet-act]').length,
          h: panel ? Math.round(panel.getBoundingClientRect().height) : 0,
        };
      })(),
      /* 本轮新增入口：榜单浮层 / 句卡 / 下载与本地列表 / 年度 12 月 / 视频与插件壳 */
      chart: (() => {
        const s = P.querySelector('#mtChartSheet');
        if (!s) return null;
        const panel = s.querySelector('.msheet-panel');
        return { rows: s.querySelectorAll('.mp-crow').length, h: panel ? Math.round(panel.getBoundingClientRect().height) : 0 };
      })(),
      line: !!P.querySelector('#mtLineSheet'),
      dlRows: P.querySelectorAll('[data-dl-remove]').length,
      localRows: P.querySelectorAll('[data-local-del]').length,
      yearCards: P.querySelectorAll('.st-ycard').length,
      vid: !!P.querySelector('.vid-stage'),
      plug: !!P.querySelector('.plug-head'),
      setEmpty: !!P.querySelector('#mtSetEmpty'),
      /* 播客库（网格/列表）：必须有视图切换；标题不许再挂「假返回」，也不许带装饰下箭头 */
      libView: !!P.querySelector('.hdr-acts [data-act="libview"]'),
      hdrChev: !!P.querySelector('.hdr-title svg'),
      hdrBack: !!P.querySelector('.hdr-title[data-act]'),
      /* 底栏长按二级菜单：开着时必须贴着底栏上方，且至少有 3 行 */
      dockmenu: (() => {
        const m = P.querySelector('#dockMenu');
        if (!m) return null;
        const r = m.getBoundingClientRect();
        const dock = P.querySelector('.dock');
        const dr = dock ? dock.getBoundingClientRect() : null;
        return { key: m.dataset.menu, rows: m.querySelectorAll('[data-dockmenu-act]').length, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), dockTop: dr ? Math.round(dr.top) : 0,
          acts: [...m.querySelectorAll('[data-dockmenu-act]')].map((x) => x.dataset.dockmenuAct) };
      })(),
    };
  })()`;
  const info = await evaluate(PROBE_SRC);
  info.wall = PANS.length ? pans[pans.length - 1] : await evaluate(wallProbe);
  info.pans = pans;
  info.pinches = pinches;
  info.covers = await evaluate(artProbe);
  console.log('info', JSON.stringify(info));
  const cvBad = artBad(info.covers);
  if (cvBad.length) {
    console.log('\nCOVERS FAIL ' + cvBad.join(' | '));
    process.exitCode = 1;
  } else if (info.covers.total) {
    console.log('COVERS PASS ' + info.covers.ok + '/' + info.covers.total + ' 张封面真实加载');
  }
  if (HOLD.length === 2) {
    const m = info.dockmenu;
    const bad = dockMenuBad(m);
    console.log(bad.length ? '\nHOLD FAIL ' + bad.join(' | ') : '\nHOLD PASS ' + m.key + ' ' + m.rows + ' 行 ' + m.w + '×' + m.h + ' 贴底栏 ' + (m.dockTop - m.top) + 'px');
    if (bad.length) process.exitCode = 1;
  }
  if (pinches.length) {
    const bad = pinches.filter(p => p.bad.length);
    pinches.forEach(p => console.log('pinch', p.d0 + '→' + p.d1, 'cellW', p.before + ' → ' + p.mid + ' → ' + p.after, '密度', p.dens, '台名', p.names, '锚点', p.under, p.bad.length ? 'FAIL ' + p.bad.join(' | ') : 'ok'));
    console.log(bad.length ? '\nPINCH FAIL ' + bad.length + '/' + pinches.length : '\nPINCH PASS ' + pinches.length);
    if (bad.length) process.exitCode = 1;
  }
  const EVAL = argOf('--eval', '');
  if (EVAL) console.log('eval', JSON.stringify(await evaluate(EVAL)));

  let shot;
  if (!ALL) {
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
  } else {
    console.log('ok --all', W + 'x' + H);
  }

  /* ---------- --all：全路由 × 全状态批量量 ---------- */
  if (ALL) {
    /* 每条 = 一段 wrapper 查询串（走 ?q=，这样 q=剧本 这类值不会被拆成顶层参数） */
    const SWEEP = [
      ['wall', 'only=phone&route=wall'],
      ['wall-cols2', 'only=phone&route=wall&cols=2'],
      ['wall-cols3', 'only=phone&route=wall&cols=3'],
      ['wall-cols6', 'only=phone&route=wall&cols=6'],
      ['wall-cols8', 'only=phone&route=wall&cols=8'],
      ['wall-tabs', 'only=phone&route=wall&dock=tabs'],
      ['wall-noart', 'only=phone&route=wall&noart=1'],
      ['library', 'only=phone&route=library'],
      ['library-list', 'only=phone&route=library&libview=list'],
      ['radio', 'only=phone&route=radio'],
      ['radio-live', 'only=phone&route=radio&radio=bbc'],
      ['radio-cols2', 'only=phone&route=radio&cols=2'],
      ['radio-cols8', 'only=phone&route=radio&cols=8'],
      /* 墙就是首页：「今日新单集」筛选 + hero 格的「全部」浮层（旧首页那条继续收听列表） */
      ['wall-new', 'only=phone&route=wall&seg=shows&wseg=new'],
      ['wall-continue', 'only=phone&route=wall&sheet2=continue'],
      /* 底栏长按二级菜单三颗件（真按门禁见 --hold；这里是渲染态：行数 + 贴在底栏上方）。
         用发现页当底：它是普通文档流屏，不会和墙/浮层抢层。 */
      ['dockmenu-lib', 'only=phone&route=discover&dockmenu=library'],
      ['dockmenu-search', 'only=phone&route=discover&dockmenu=search'],
      ['dockmenu-pill', 'only=phone&route=discover&dockmenu=pill'],
      ['dockmenu-radio', 'only=phone&route=discover&dockmenu=radio&dock=tabs'],
      ['discover', 'only=phone&route=discover'],
      ['me', 'only=phone&route=me'],
      ['sheet', 'only=phone&route=me&sheet=1'],
      ['settings', 'only=phone&route=settings'],
      /* 设置 9 行各自的落点：分组页必须真出来（标题 + 至少 3 行） */
      ['set-play', 'only=phone&route=settings&pane=play'],
      ['set-reader', 'only=phone&route=settings&pane=reader'],
      ['set-theme', 'only=phone&route=settings&pane=theme'],
      ['set-rss', 'only=phone&route=settings&pane=rss'],
      ['set-study', 'only=phone&route=settings&pane=study'],
      ['set-plugins', 'only=phone&route=settings&pane=plugins'],
      ['set-data', 'only=phone&route=settings&pane=data'],
      ['set-about', 'only=phone&route=settings&pane=about'],
      /* 本轮补的三组：模块开关 / 本地模型 / 自动刷新（真机 SETTINGS_PANE_NAMES 里的 groups） */
      ['set-modules', 'only=phone&route=settings&pane=modules'],
      ['set-models', 'only=phone&route=settings&pane=models'],
      ['set-auto', 'only=phone&route=settings&pane=auto'],
      /* 设置页搜索：命中与零命中两条（零命中必须出空态，不能留着 9 行不筛） */
      ['set-q-hit', 'only=phone&route=settings&setq=字幕'],
      ['set-q-none', 'only=phone&route=settings&setq=zzzz'],
      /* 榜单浮层：22 地区 × 总榜/分类 × 行内订阅 */
      ['chart', 'only=phone&chart=1'],
      ['chart-cat', 'only=phone&chart=1&route=discover'],
      /* 句子长按卡 */
      ['line', 'only=phone&route=lyrics&rdopen=1&line=1'],
      /* 本轮补的两页：视频单集 / 插件页 */
      ['video', 'only=phone&route=video&arg=hwmym'],
      ['plugin', 'only=phone&route=plugin'],
      /* 功能浮层：下载 / 分享 / 播放器更多 / 阅读页三键 / 添加 RSS / 导入 / 引导 */
      ['sh-download', 'only=phone&route=episode&arg=hwmym&sheet2=download'],
      ['sh-share', 'only=phone&route=episode&arg=hwmym&sheet2=share'],
      ['sh-pcmore', 'only=phone&route=lyrics&sheet2=pcmore'],
      ['sh-rdmore', 'only=phone&route=lyrics&rdopen=1&sheet2=rdmore'],
      ['sh-find', 'only=phone&route=lyrics&rdopen=1&sheet2=find'],
      ['sh-reader', 'only=phone&route=lyrics&rdopen=1&sheet2=reader'],
      ['sh-addrss', 'only=phone&route=library&sheet2=addrss'],
      ['sh-import', 'only=phone&route=local&sheet2=import'],
      ['sh-onboard', 'only=phone&route=wall&sheet2=onboard'],
      ['sh-rate', 'only=phone&route=lyrics&sheet2=rate'],
      ['sh-sleep', 'only=phone&route=lyrics&sheet2=sleep'],
      ['sh-wallcols', 'only=phone&route=settings&pane=theme&sheet2=wallcols'],
      ['show', 'only=phone&route=show&arg=hwmym'],
      ['episode', 'only=phone&route=episode&arg=hwmym'],
      ['station', 'only=phone&route=station&arg=kexp'],
      ['lyrics', 'only=phone&route=lyrics&rdopen=1'],
      ['lyrics-rate', 'only=phone&route=lyrics&pcs=rate'],
      ['reader-notes', 'only=phone&route=lyrics&rdtab=notes&rdopen=1'],
      ['live', 'only=phone&route=live&radio=bbc'],
      ['search', 'only=phone&route=search'],
      ['search-q', 'only=phone&route=search&q=剧本'],
      ['queue', 'only=phone&route=queue'],
      ['inbox', 'only=phone&route=inbox'],
      ['history', 'only=phone&route=history'],
      ['favorites', 'only=phone&route=favorites'],
      ['bookmarks', 'only=phone&route=bookmarks'],
      ['notes', 'only=phone&route=notes'],
      ['listening', 'only=phone&route=listening'],
      ['downloads', 'only=phone&route=downloads'],
      ['local', 'only=phone&route=local'],
      ['stats', 'only=phone&route=stats'],
      ['stats-day', 'only=phone&route=stats&stday=1'],
      ['small-wall', 'only=phone&route=wall&device=small'],
      ['small-lyrics', 'only=phone&route=lyrics&device=small'],
      ['small-new', 'only=phone&route=wall&seg=shows&wseg=new&device=small'],
    ];
    const fails = [];
    /* 窄屏一轮：宿主的 .phone 是固定尺寸（--sw/--sh 由 device 决定），
       所以 360 视口必须同时把手机切到 360×640，否则量到的是 390 宽的屏被视口裁掉。 */
    const narrow = W < 390;
    for (const [id, cmd0] of SWEEP) {
      const cmd = narrow ? cmd0 + '&device=small' : cmd0;
      errors.length = 0;
      await send('Page.navigate', { url: `http://127.0.0.1:${SERVE_PORT}/index.html?q=${encodeURIComponent(cmd)}&_t=${Date.now()}` });
      await sleep(WAIT);
      const r = await evaluate(PROBE_SRC);
      const bad = [];
      if (!r) bad.push('probe null');
      else {
        if (r.overflow.length) bad.push('overflow=' + r.overflow.length + ' ' + r.overflow.slice(0, 3).join(' | '));
        if (r.small.length) bad.push('small=' + r.small.length + ' ' + r.small.slice(0, 3).join(' | '));
        if (r.clipped.length) bad.push('clipped=' + r.clipped.length + ' ' + r.clipped.slice(0, 3).join(' | '));
        if (r.sbRule !== 0) bad.push('sbRule=' + JSON.stringify(r.sbRule));
        if (r.rootOverflowX !== 0) bad.push('rootOverflowX=' + r.rootOverflowX);
        if (r.dock.legacy !== 0) bad.push('legacy=' + r.dock.legacy);
        /* 入口自检：没有任何「点了只弹提示」的假按钮；pane= / sheet2= 必须真落地 */
        if (r.stubs) bad.push('stub=' + r.stubs);
        if (/[&?]pane=/.test(cmd0) && !(r.setpane && r.setrows >= 3)) bad.push('pane 没落地 setpane=' + r.setpane + ' rows=' + r.setrows);
        if (/[&?]sheet2=/.test(cmd0) && !(r.sheet2 && r.sheet2.rows > 0 && r.sheet2.h > 40)) bad.push('sheet2 没开 ' + JSON.stringify(r.sheet2));
        if (/[&?]chart=1/.test(cmd0) && !(r.chart && r.chart.rows > 0 && r.chart.h > 200)) bad.push('榜单浮层没开 ' + JSON.stringify(r.chart));
        if (/[&?]line=1/.test(cmd0) && !r.line) bad.push('句子长按卡没开');
        if (/dockmenu=/.test(cmd0)) bad.push(...dockMenuBad(r.dockmenu));
        if (/route=library/.test(cmd0) && !r.libView) bad.push('播客库没有视图切换钮');
        if (r.hdrChev) bad.push('标题旁还挂着无效的装饰箭头');
        if (r.hdrBack) bad.push('标题又变成了假返回');
        if (/[&?]setq=zzzz/.test(cmd0) && !r.setEmpty) bad.push('设置搜索零命中没有空态');
        if (/[&?]setq=字幕/.test(cmd0) && (r.setrows === 0 || r.setrows > 6)) bad.push('设置搜索没筛 rows=' + r.setrows);
        if (/route=downloads/.test(cmd0) && !(r.dlRows >= 1)) bad.push('下载列表没行 dl=' + r.dlRows);
        if (/route=local/.test(cmd0) && !(r.localRows >= 1)) bad.push('本地文件没行 local=' + r.localRows);
        if (/route=stats/.test(cmd0) && r.yearCards < 12) bad.push('年度回顾月卡 ' + r.yearCards + '/12');
        if (/route=video/.test(cmd0) && !r.vid) bad.push('视频页没有舞台');
        if (/route=plugin/.test(cmd0) && !r.plug) bad.push('插件页没有壳');
      }
      if (errors.length) bad.push('console=' + errors.slice(0, 2).join(' | '));
      /* 墙屏额外量一遍密度档（tiny 下台名必须收掉、档与格子边长必须对应）+ 找回入口 */
      const wl = await evaluate(wallProbe);
      if (wl) bad.push(...densBad(wl), ...homeBad(wl));
      /* 封面必须真的加载出来（不是渐变兜底） */
      const art = await evaluate(artProbe);
      bad.push(...artBad(art));
      /* 按下反馈：每条路由至少抽 3 个可点元素（最多 6 个）真实按一遍 */
      const pr = await evaluate(pressProbe);
      if (pr && pr.bad && pr.bad.length) bad.push('按下反馈 ' + pr.bad.slice(0, 3).join(' | '));
      if (pr && pr.checked < Math.min(3, pr.total)) bad.push('按下反馈只测到 ' + pr.checked + '/' + pr.total);
      const cov = art ? ' cov=' + art.ok + '/' + art.total : '';
      const wob = wl ? ' wall=' + wl.cellW + '/' + wl.density + (wl.names ? ' 台名' + wl.names : '') : '';
      /* 真触摸点封面必须进详情。程序化 .click() 会绕过 pointer capture / 手势层，
         测不出「手指点封面没反应」——这里用 Input.dispatchTouchEvent 走一遍。
         墙 / 播客库点格子 → 节目页；单集页点封面 → 节目页；节目页点封面 → 单集页。 */
      let coverTap = '';
      if (id === 'wall' || id === 'library') {
        const pt = await evaluate(`(() => {
          const cs = [...document.querySelectorAll('.phone .mp-pcell[data-open-podcast]')];
          const c = cs.find(n => { const r = n.getBoundingClientRect(); return r.top > 110 && r.bottom < ${W < 390 ? 520 : 700} && r.left >= 0 && r.right <= ${W}; });
          if (!c) return null;
          const r = c.getBoundingClientRect();
          return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
        })()`);
        if (!pt) bad.push('没有可点的封面格');
        else {
          await tapAt(pt[0], pt[1]);
          const ok = await evaluate(`!!document.querySelector('.phone .mp-podhead')`);
          coverTap = ' tap=节目页';
          if (!ok) bad.push('点封面没进节目页');
        }
      } else if (id === 'episode') {
        const pt = await evaluate(`(() => { const c = document.querySelector('.phone .mp-eph[data-open-podcast]'); if (!c) return null; const r = c.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`);
        if (!pt) bad.push('单集页封面没有挂点');
        else {
          await tapAt(pt[0], pt[1]);
          const ok = await evaluate(`!!document.querySelector('.phone .mp-podhead')`);
          coverTap = ' tap=节目页';
          if (!ok) bad.push('单集页点封面没进节目页');
        }
      } else if (id === 'show') {
        const pt = await evaluate(`(() => { const c = document.querySelector('.phone .mp-podartbox[data-open-episode]'); if (!c) return null; const r = c.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`);
        if (!pt) bad.push('节目页封面没有挂点');
        else {
          await tapAt(pt[0], pt[1]);
          const ok = await evaluate(`!!document.querySelector('.phone .mp-eph')`);
          coverTap = ' tap=单集页';
          if (!ok) bad.push('节目页点封面没进单集页');
        }
      }
      const line = id.padEnd(14) + (bad.length ? 'FAIL ' + bad.join('; ') : 'ok   ' +
        'h=' + r.h + ' body=' + (r.body ? r.body.ch + '/' + r.body.sh : '-') +
        ' top=' + r.hdrB + '/' + (r.first ? r.first.top + ' ' + r.first.cls : '-') + wob + cov + coverTap +
        (pr ? ' press=' + pr.checked + '/' + pr.total : ''));
      console.log(line);
      if (bad.length) fails.push({ id, bad });
    }
    console.log(fails.length ? '\nSWEEP FAIL ' + fails.length + '/' + SWEEP.length : '\nSWEEP PASS ' + SWEEP.length);
    if (fails.length) process.exitCode = 1;
  }
} finally {
  try { ws && ws.close(); } catch {}
  if (child) { try { child.kill(); } catch {} }
  const closed = new Promise(r => server.close(r));
  server.closeAllConnections?.();
  await closed;
  quietRm();
}
