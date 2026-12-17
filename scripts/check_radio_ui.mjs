#!/usr/bin/env node

// 桌面电台门禁：真 exe + CDP，断言「点了有反应」而不是「没报错」。
//
// 为什么单独一条：check_ui 只覆盖首页 + folia 海报墙，手机端有 check_mobile_ui 的
// radio 组，桌面电台（20-radio.js 自渲染进 #page-radio）一直是灰区——页签、搜索、
// 筛选、收藏、自建台、直播条这些「画了控件但没人接」的死键只能靠人点。
//
// 断言的形态：每个动作都量一个状态增量（hash / chip.on / 存储条数 / 底栏文本 /
// body class），不只看「没抛异常」。目录是外网服务（本机实测 60 条要 4~6 秒），
// 所以每条依赖结果的断言都先等「离开骨架屏」，网络拉不下来时按降级处理并打印，
// 不把「网断了」记成「页面坏了」。
//
// 用法：
//   node scripts/check_radio_ui.mjs --launch            # 起真 exe 跑一遍，跑完还原
//   node scripts/check_radio_ui.mjs --launch --shot     # 顺带存截图（D:\tmp\radio-check）
//   node scripts/check_radio_ui.mjs --launch --export   # 额外点一次「导出」（会弹系统保存框）
//   node scripts/check_radio_ui.mjs --port=9335
//
// 状态还原：跑前备份 myt-radio-* 五个键与当前 hash，收尾原样写回（一次性的探针脚本
// 也得还原，别把测试数据当用户状态留在机器上）。

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const SHOT_DIR = process.env.MYT_SHOT_DIR || 'D:\\tmp\\radio-check';
const EXE = process.env.MYT_EXE || 'C:\\Users\\游梦\\AppData\\Local\\MyTranscript\\app\\mytranscript-desktop.exe';

const argv = process.argv.slice(2);
const opt = {
  launch: argv.includes('--launch'),
  shot: argv.includes('--shot'),
  export: argv.includes('--export'),
  keep: argv.includes('--keep'),
  port: Number((argv.find(a => a.startsWith('--port=')) || '').split('=')[1]) || 9335,
};

const RADIO_KEYS = ['myt-radio-prefs', 'myt-radio-fav', 'myt-radio-history', 'myt-radio-mine', 'myt-radio-cache'];
const SETTLE_MS = 22000;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, skipped: false, detail });
  console.log(`${ok ? '[ok]  ' : '[FAIL]'} ${name}${detail ? '  — ' + detail : ''}`);
};
// 网络降级：不算失败，也不能假装通过——单独记一行，收尾一起列出来。
const skip = (name, detail = '') => {
  results.push({ name, ok: true, skipped: true, detail });
  console.log(`[skip] ${name}${detail ? '  — ' + detail : ''}`);
};
const info = msg => console.log('[info] ' + msg);

let PAGE = null;
let BACKUP = null;

function killApp() {
  spawnSync('taskkill', ['/F', '/IM', 'mytranscript-desktop.exe'], { stdio: 'ignore' });
}

function startApp(withDebug) {
  const env = { ...process.env };
  if (withDebug) env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = `--remote-debugging-port=${opt.port}`;
  else delete env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS;
  const child = spawn(EXE, [], { env, detached: true, stdio: 'ignore' });
  child.unref();
}

async function debuggerBusy() {
  try {
    const r = await fetch(`http://127.0.0.1:${opt.port}/json/version`, { signal: AbortSignal.timeout(800) });
    return r.ok;
  } catch (e) { return false; }
}

async function waitForPort(timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${opt.port}/json/list`)).json();
      const page = list.find(t => t.type === 'page' && /tauri\.localhost\/player\.html/.test(t.url));
      if (page) return page;
    } catch (e) { }
    await sleep(400);
  }
  return null;
}

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.exceptions = [];
    this.consoleErrors = [];
  }
  async open() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', () => rej(new Error('ws 连接失败')), { once: true });
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)(msg);
        this.pending.delete(msg.id);
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params?.exceptionDetails || {};
        this.exceptions.push(String(d.exception?.description || d.description || d.text || 'exception')
          .replace(/\s+/g, ' ').slice(0, 300));
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        this.consoleErrors.push((msg.params.args || []).map(a => a.value ?? a.description ?? a.type).join(' ').slice(0, 240));
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => {
      this.pending.set(id, m => (m.error ? rej(new Error(method + ' → ' + JSON.stringify(m.error))) : res(m.result)));
      setTimeout(() => rej(new Error('timeout: ' + method)), 20000);
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('页面内报错：' + (r.exceptionDetails.text || '') + ' ' + (r.exceptionDetails.exception?.description || ''));
    return r.result?.value;
  }
  async shot(name) {
    if (!opt.shot) return;
    mkdirSync(SHOT_DIR, { recursive: true });
    const img = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(SHOT_DIR, name + '.png'), Buffer.from(img.data, 'base64'));
    info('截图 ' + join(SHOT_DIR, name + '.png'));
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

async function connectPage() {
  for (let i = 0; i < 4; i++) {
    const page = await waitForPort(i === 0 ? 25000 : 5000);
    if (!page) throw new Error('等不到 tauri 页面 target');
    const cdp = new Cdp(page.webSocketDebuggerUrl);
    await cdp.open();
    let origin = '';
    try { origin = await cdp.eval('location.origin'); } catch (e) { }
    if (origin && origin.startsWith('http://tauri.localhost')) return cdp;
    cdp.close();
    info(`target 不对（origin=${origin || '未知'}），1.2 秒后重选`);
    await sleep(1200);
  }
  throw new Error('找不到能读 localStorage 的 tauri 页面');
}

const SNAPSHOT = `(() => {
  const page = document.querySelector('#page-radio');
  const rect = page ? page.getBoundingClientRect() : { width: 0, height: 0 };
  const chips = [...document.querySelectorAll('#radioTabs .chip')].map(c => ({
    id: c.dataset.radioTab || '', on: c.classList.contains('on'), label: c.textContent.trim(),
  }));
  const cards = [...document.querySelectorAll('#radioGrid .rs-card')].map(c => {
    const logo = c.querySelector('.rs-logo');
    return {
      id: c.dataset.radioCard || '',
      name: ((c.querySelector('.rs-name') || {}).textContent || '').trim(),
      meta: ((c.querySelector('.rs-meta') || {}).textContent || '').trim(),
      fav: !!c.querySelector('.rs-fav.on'),
      del: !!c.querySelector('.rs-del'),
      logoImg: !!c.querySelector('.rs-logo img'),
      initial: logo && logo.dataset ? (logo.dataset.initial || '') : '',
    };
  });
  const filter = document.querySelector('#radioFilter');
  const mine = document.querySelector('#radioMineForm');
  const bar = document.querySelector('#radioNow');
  const status = document.querySelector('#radioStatus');
  const toast = document.querySelector('#toast');
  const liveTag = document.querySelector('#liveTag');
  const json = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch (e) { return d; } };
  return {
    hash: location.hash,
    pageActive: !!page && page.classList.contains('active'),
    pageW: Math.round(rect.width), pageH: Math.round(rect.height),
    chips,
    cards,
    skeleton: !!document.querySelector('#radioGrid .rs-skeleton'),
    empty: !!document.querySelector('#radioGrid .empty'),
    retry: !!document.querySelector('#radioGrid [data-radio-retry]'),
    filterHidden: !filter || filter.hidden,
    filterSelects: filter ? [...filter.querySelectorAll('select')].map(s => s.id) : [],
    mineHidden: !mine || mine.hidden,
    mineCount: ((document.querySelector('#radioMineCount') || {}).textContent || '').trim(),
    status: status ? status.textContent.trim() : '',
    barHidden: !bar || bar.hidden,
    barText: bar && !bar.hidden ? bar.textContent.replace(/\\s+/g, ' ').trim().slice(0, 200) : '',
    barBtns: bar && !bar.hidden ? [...bar.querySelectorAll('.rn-btn')].map(b => b.textContent.trim()) : [],
    live: document.body.classList.contains('live-stream'),
    epNum: ((document.querySelector('#epNum') || {}).textContent || '').trim(),
    epTitle: ((document.querySelector('#epTitle') || {}).textContent || '').trim(),
    liveTag: !!liveTag && !liveTag.hidden,
    toast: toast && toast.classList.contains('on') ? toast.textContent.trim() : '',
    store: {
      fav: json('myt-radio-fav', '[]').length,
      mine: json('myt-radio-mine', '[]').length,
      history: json('myt-radio-history', '[]').length,
      prefs: json('myt-radio-prefs', '{}'),
      sleepUntil: (json('myt-sleep', 'null') || {}).until || 0,
    },
  };
})()`;

const snap = cdp => cdp.eval(SNAPSHOT);

const click = async (cdp, selector) => cdp.eval(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  el.click();
  return true;
})()`);

async function waitFor(cdp, expr, timeoutMs, step = 250) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await cdp.eval(expr)) return true;
    await sleep(step);
  }
  return false;
}

// 等目录「落定」：离开骨架屏且网格里有东西（卡片或明确空态）。
// 目录 60 条在本机实测 4~6 秒（de1 4.5s / de2 0.7s），首屏再给足 22 秒。
const waitSettled = (cdp, timeout = SETTLE_MS) => waitFor(cdp, `(() => {
  const g = document.querySelector('#radioGrid');
  if (!g) return false;
  if (g.querySelector('.rs-skeleton')) return false;
  return !!(g.querySelector('.rs-card') || g.querySelector('.empty'));
})()`, timeout);

// 目录没拉下来（回落内置公共台）：后面的断言按降级处理，不判页面坏。
const degraded = s => /目录暂时连不上|这一组没有搜索结果/.test(s.status || '');

async function main() {
  if (opt.launch) {
    if (await debuggerBusy()) {
      throw new Error(`调试端口 ${opt.port} 上已经有人在应答，新起的 exe 绑不上它。`
        + ` 先关掉残留实例，或 adb forward --remove tcp:${opt.port}。`);
    }
    info('先关掉在跑的实例，带调试端口重启');
    killApp();
    await sleep(1200);
    startApp(true);
  }
  const cdp = await connectPage();
  PAGE = cdp;
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');

  const target = await cdp.eval(`({
    ui: document.documentElement.dataset.ui || '',
    w: innerWidth, h: innerHeight, dpr: devicePixelRatio,
    ua: navigator.userAgent, origin: location.origin,
  })`);
  if (target.w < 720 || /Android/i.test(target.ua) || target.ui === 'mobile') {
    throw new Error(`连到的不像桌面壳：${target.w}×${target.h} data-ui=${target.ui || '(空)'}`
      + ` origin=${target.origin} UA=${String(target.ua).slice(0, 70)}`);
  }
  info(`测的是桌面壳：${target.w}×${target.h}@${target.dpr} ${target.origin}`);

  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      if (window.__radioRejections) return;
      window.__radioRejections = [];
      window.addEventListener('unhandledrejection', e => {
        const r = e.reason;
        window.__radioRejections.push(String((r && (r.stack || r.message)) || r || 'undefined'));
      });
    })();`,
  });

  BACKUP = await cdp.eval(`(() => {
    const out = { hash: location.hash, data: {} };
    ${JSON.stringify(RADIO_KEYS)}.forEach(k => { out.data[k] = localStorage.getItem(k); });
    return out;
  })()`);
  info(`备份了 ${RADIO_KEYS.length} 个电台键，hash=${BACKUP.hash}`);

  // —— 入口：用户怎么找到电台 ——
  const entry = await cdp.eval(`(() => {
    const b = document.querySelector('#sideNav [data-route="radio"]');
    if (!b) return { exists: false };
    const r = b.getBoundingClientRect();
    return { exists: true, w: Math.round(r.width), h: Math.round(r.height), text: b.textContent.trim() };
  })()`);
  check('侧栏有「电台」入口且可见', entry.exists && entry.w > 0 && entry.h > 0, JSON.stringify(entry));

  const clicked = await click(cdp, '#sideNav [data-route="radio"]');
  check('点侧栏入口（不是直接改 hash）', clicked, clicked ? '' : '找不到 #sideNav [data-route="radio"]');
  await sleep(600);
  let s = await snap(cdp);
  check('路由落到 #/radio', s.hash === '#/radio', `hash=${s.hash}`);
  check('电台页成为当前页且占满内容区', s.pageActive && s.pageW > 400 && s.pageH > 400,
    `${s.pageW}×${s.pageH} active=${s.pageActive}`);
  await cdp.shot('01-enter');

  // —— 页签：五枚都在；进来先点回「精选」，否则页签停在用户上次那一栏，后面的断言没有共同起点 ——
  check('五个页签都在', s.chips.length === 5, s.chips.map(c => c.label).join('/'));
  check('页签跟着上次的选择（不是写死）', s.chips.filter(c => c.on).length === 1,
    `on=${s.chips.filter(c => c.on).map(c => c.id).join(',')} prefs.tab=${s.store.prefs.tab || '(空)'}`);
  const tabBack = await click(cdp, '#radioTabs [data-radio-tab="top"]');
  await sleep(400);
  const settled1 = await waitSettled(cdp);
  s = await snap(cdp);
  check('回到「精选」：chip 高亮 + 目录落定（骨架屏 22 秒内结束）',
    tabBack && s.chips.find(c => c.on)?.id === 'top' && settled1,
    `on=${s.chips.filter(c => c.on).map(c => c.id).join(',')} skeleton=${s.skeleton} cards=${s.cards.length} status=${s.status}`);
  const netOk = !degraded(s) && s.cards.length > 0;
  info(netOk ? `目录正常：${s.cards.length} 张卡` : `目录降级：${s.cards.length} 张内置台，status=${s.status}`);

  check('精选页不显示筛选条', s.filterHidden, `hidden=${s.filterHidden} selects=${s.filterSelects.join(',')}`);
  if (s.cards.length) {
    check('卡片结构完整（台标/名字/副标题）', s.cards.every(c => c.name && c.meta && (c.logoImg || c.initial)),
      s.cards.slice(0, 3).map(c => `${c.name}|${c.meta}|${c.logoImg ? 'img' : c.initial || 'none'}`).join(' , '));
  } else {
    check('卡片结构完整（台标/名字/副标题）', false, '一张卡都没有，没法验结构');
  }
  await cdp.shot('02-top');

  // —— 本地 / 分类：筛选条与存储 ——
  await click(cdp, '#radioTabs [data-radio-tab="local"]');
  await sleep(400);
  s = await snap(cdp);
  check('切「本地」：chip 高亮跟着走', s.chips.find(c => c.on)?.id === 'local',
    s.chips.filter(c => c.on).map(c => c.id).join(','));
  check('切「本地」：出现国家 + 排序筛选',
    !s.filterHidden && s.filterSelects.includes('radioCountry') && s.filterSelects.includes('radioSort'),
    `hidden=${s.filterHidden} selects=${s.filterSelects.join(',')}`);
  check('「本地」国家已落进存储', !!s.store.prefs.country, String(s.store.prefs.country));
  await waitSettled(cdp);
  await cdp.shot('03-local');

  await click(cdp, '#radioTabs [data-radio-tab="genre"]');
  await sleep(400);
  s = await snap(cdp);
  check('切「分类」：语言 + 流派 + 排序都在',
    s.filterSelects.includes('radioLang') && s.filterSelects.includes('radioTag') && s.filterSelects.includes('radioSort'),
    s.filterSelects.join(','));

  // 改筛选真的会重拉：country 改完 prefs 落库，并且网格重新落定
  const beforeCountry = s.store.prefs.country;
  const otherCountry = beforeCountry === 'US' ? 'GB' : 'US';
  const changed = await cdp.eval(`(() => {
    const sel = document.querySelector('#radioCountry');
    if (!sel) return false;
    sel.value = ${JSON.stringify(otherCountry)};
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
  const settled2 = await waitSettled(cdp);
  s = await snap(cdp);
  check('改国家 → 真的重拉了目录（并落定）',
    changed && s.store.prefs.country === otherCountry && settled2,
    `changed=${changed} country ${beforeCountry} → ${s.store.prefs.country} skeleton=${s.skeleton} cards=${s.cards.length}`);
  await cdp.shot('04-genre');

  // —— 搜索：搜索词优先，页签会被强制回「精选」 ——
  const typed = await cdp.eval(`(() => {
    const i = document.querySelector('#radioQuery');
    if (!i) return false;
    i.value = 'bbc';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(1000);
  s = await snap(cdp);
  check('输入搜索词 → 页签回到「精选」', typed && s.chips.find(c => c.on)?.id === 'top',
    `typed=${typed} on=${s.chips.filter(c => c.on).map(c => c.id).join(',')}`);
  const settled3 = await waitSettled(cdp);
  s = await snap(cdp);
  if (netOk) {
    check('搜索词真的进了请求（结果里带 bbc）',
      settled3 && s.cards.length > 0 && s.cards.some(c => /bbc/i.test(c.name)),
      `cards=${s.cards.slice(0, 6).map(c => c.name).join(' | ')}`);
  } else {
    skip('搜索词真的进了请求（结果里带 bbc）', '目录离线，只验了「页签回精选」这一步');
  }
  await cdp.shot('05-search');

  // 清搜索词，回「精选」全量，拿到可用于收藏/播放的卡片
  await cdp.eval(`(() => {
    const i = document.querySelector('#radioQuery');
    if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }
    return true;
  })()`);
  await sleep(1000);
  const settled4 = await waitSettled(cdp);
  s = await snap(cdp);
  const favTarget = s.cards[0] ? s.cards[0].id : '';
  if (!favTarget) {
    check('清掉搜索词后目录恢复', false, `skeleton=${s.skeleton} empty=${s.empty} status=${s.status}`);
  } else {
    check('清掉搜索词后目录恢复', settled4 && s.cards.length > 1, `cards=${s.cards.length} skeleton=${s.skeleton}`);

    // —— 收藏 ——
    // 用户可能本来就有收藏，断言只看「增量」，不假设从 0 开始。
    const favBefore = s.store.fav;
    const favOn = await cdp.eval(`(() => {
      const b = document.querySelector('#radioGrid .rs-card .rs-fav');
      if (!b) return false;
      b.click();
      return true;
    })()`);
    await sleep(400);
    s = await snap(cdp);
    check('点 ★ → 卡片高亮 + 写进 myt-radio-fav',
      favOn && s.cards[0]?.fav && s.store.fav === favBefore + 1 && /已收藏/.test(s.toast || ''),
      `fav=${s.cards[0]?.fav} 存储 ${favBefore}→${s.store.fav} toast=${s.toast}`);

    await click(cdp, '#radioTabs [data-radio-tab="fav"]');
    await sleep(500);
    s = await snap(cdp);
    const favRow = s.cards.find(c => c.id === favTarget);
    check('切「收藏」：刚收藏的台在列表里且仍高亮',
      !!favRow && favRow.fav,
      s.cards.map(c => `${c.name}${c.fav ? '★' : ''}`).join(',') || '(空)');
    await cdp.shot('06-fav');

    const unfav = await cdp.eval(`(() => {
      const b = document.querySelector('#radioGrid .rs-card .rs-fav');
      if (!b) return false;
      b.click();
      return true;
    })()`);
    await sleep(500);
    s = await snap(cdp);
    check('再点 ★ → 存储减一',
      unfav && s.store.fav === favBefore && /已取消收藏/.test(s.toast || ''),
      `存储=${s.store.fav} toast=${s.toast}`);
    // 「取消收藏后卡片还挂在收藏列表里」是个真的死状态：星灭了、卡还在，用户会以为没删掉。
    check('取消收藏后收藏列表同步收起那张卡', !s.cards.some(c => c.id === favTarget),
      `cards=${s.cards.map(c => c.name + (c.fav ? '★' : '')).join(',') || '(空)'}`);

    // —— 自建台：加入 / 去重 / 导入 / 删除 / 空列表导出 ——
    await click(cdp, '#radioTabs [data-radio-tab="mine"]');
    await sleep(500);
    s = await snap(cdp);
    const mineWasEmpty = s.store.mine === 0;
    check('切「我的电台」：表单出现',
      !s.mineHidden && (mineWasEmpty ? /还没有自建电台/.test(s.mineCount) : /已存 \d+ 个/.test(s.mineCount)),
      `hidden=${s.mineHidden} count=${s.mineCount}`);

    const addOne = await cdp.eval(`(() => {
      const n = document.querySelector('#radioMineName');
      const u = document.querySelector('#radioMineUrl');
      const b = document.querySelector('#radioMineAdd');
      if (!n || !u || !b) return null;
      const before = JSON.parse(localStorage.getItem('myt-radio-mine') || '[]').length;
      n.value = '门禁测试台';
      u.value = 'https://example.com/gate.mp3';
      b.click();
      return { before, nameAfter: n.value, urlAfter: u.value };
    })()`);
    await sleep(700);
    s = await snap(cdp);
    check('自建台「加入」→ 存储 +1、表单清空、卡片带 ×',
      !!addOne && s.store.mine === addOne.before + 1 && addOne.nameAfter === '' && addOne.urlAfter === ''
      && s.cards.some(c => c.del && /门禁测试台/.test(c.name)),
      `存储=${s.store.mine} 卡片=${s.cards.map(c => c.name + (c.del ? '×' : '')).join(',')}`);

    const dup = await cdp.eval(`(() => {
      const n = document.querySelector('#radioMineName');
      const u = document.querySelector('#radioMineUrl');
      const b = document.querySelector('#radioMineAdd');
      if (!n || !u || !b) return false;
      n.value = '重复的台';
      u.value = 'https://example.com/gate.mp3';
      b.click();
      return true;
    })()`);
    await sleep(500);
    s = await snap(cdp);
    check('同一地址再加一次 → 去重拦下（存储不变）',
      dup && s.store.mine === addOne.before + 1 && /已经在我的电台里/.test(s.toast || ''),
      `存储=${s.store.mine} toast=${s.toast}`);

    // 导入：造一个 DataTransfer 的 File 走 FileReader，真跑 radioImportMine。
    const imported = await cdp.eval(`(async () => {
      const input = document.querySelector('#radioMineFile');
      if (!input) return { ok: false, why: '没有 radioMineFile' };
      const before = JSON.parse(localStorage.getItem('myt-radio-mine') || '[]').length;
      const dt = new DataTransfer();
      dt.items.add(new File([JSON.stringify([
        { name: '导入台 A', url: 'https://example.com/a.mp3' },
        { name: '导入台 B', url: 'https://example.com/b.mp3' },
      ])], 'stations.json', { type: 'application/json' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 300));
      const rows = JSON.parse(localStorage.getItem('myt-radio-mine') || '[]');
      return { ok: true, before, after: rows.length, names: rows.map(x => x.name) };
    })()`);
    s = await snap(cdp);
    check('导入 JSON → 存储 +2 且卡片出现',
      !!imported && imported.ok && imported.after === imported.before + 2
      && s.cards.some(c => /导入台 A/.test(c.name)) && s.cards.some(c => /导入台 B/.test(c.name)),
      `before=${imported?.before} after=${imported?.after} names=${(imported?.names || []).join(',')}`);

    const del = await cdp.eval(`(() => {
      const b = document.querySelector('#radioGrid .rs-card .rs-del');
      if (!b) return null;
      const card = b.closest('.rs-card');
      const id = card.dataset.radioCard;
      const before = JSON.parse(localStorage.getItem('myt-radio-mine') || '[]').length;
      b.click();
      return { id, before, after: JSON.parse(localStorage.getItem('myt-radio-mine') || '[]').length };
    })()`);
    await sleep(500);
    s = await snap(cdp);
    check('点 × → 该台从存储和列表里同时消失',
      !!del && del.after === del.before - 1 && !s.cards.some(c => c.id === del.id),
      `删=${del?.id} 存储 ${del?.before}→${del?.after}`);
    await cdp.shot('07-mine');

    if (opt.export) {
      await cdp.eval(`(() => {
        const n = document.querySelector('#radioMineName');
        const u = document.querySelector('#radioMineUrl');
        const b = document.querySelector('#radioMineAdd');
        n.value = '导出用台'; u.value = 'https://example.com/exp.mp3'; b.click();
        return true;
      })()`);
      await sleep(600);
      await click(cdp, '#radioMineExport');
      await sleep(900);
      s = await snap(cdp);
      check('[--export] 点「导出」→ 有导出提示', /已导出/.test(s.toast || ''), `toast=${s.toast}`);
      info('导出会开 WebView2 的系统保存框（在页面之外），请手动关掉它再继续');
    } else {
      info('跳过「非空导出」：WebView2 会弹系统保存框，在页面之外，默认不点（要验就加 --export）');
    }

    // 清空自建台，验空列表的导出提示（这条不弹保存框，安全）
    const cleared = await cdp.eval(`(() => {
      for (let i = 0; i < 8; i++) {
        const b = document.querySelector('#radioGrid .rs-del');
        if (!b) break;
        b.click();
      }
      return JSON.parse(localStorage.getItem('myt-radio-mine') || '[]').length;
    })()`);
    await sleep(600);
    const expEmpty = await click(cdp, '#radioMineExport');
    await sleep(400);
    s = await snap(cdp);
    check('空列表点「导出」→ 明确提示而不是静默',
      expEmpty && cleared === 0 && /还没有自建电台/.test(s.toast || ''),
      `toast=${s.toast} 存储=${s.store.mine}`);

    // —— 播放：底栏 / 直播条 / body class 三处一起变 ——
    await click(cdp, '#radioTabs [data-radio-tab="top"]');
    await sleep(400);
    await waitSettled(cdp);
    s = await snap(cdp);
    const dockBefore = { epNum: s.epNum, epTitle: s.epTitle };
    const stationName = s.cards[0] ? s.cards[0].name : '';
    const playClicked = await cdp.eval(`(() => {
      const b = document.querySelector('#radioGrid .rs-card .rs-main');
      if (!b) return false;
      b.click();
      return true;
    })()`);
    await sleep(900);
    s = await snap(cdp);
    check('点卡片 → 直播条出现并写明台名',
      playClicked && !s.barHidden && !!stationName && s.barText.includes(stationName),
      `bar=${s.barText.slice(0, 70)}`);
    check('点卡片 → 底栏切直播态（body.live-stream + ● LIVE + RADIO · LIVE）',
      s.live && s.liveTag && /RADIO · LIVE/.test(s.epNum) && s.epTitle === stationName,
      `live=${s.live} tag=${s.liveTag} epNum=${s.epNum} epTitle=${s.epTitle}`);
    check('直播条有 暂停/收藏/定时/停止', ['暂停', '收藏', '定时', '停止'].every(t => s.barBtns.includes(t)),
      s.barBtns.join('/'));
    check('桌面有系统内录能力 → 直播条出现「字幕」入口', s.barBtns.includes('字幕'), s.barBtns.join('/'));
    await cdp.shot('08-playing');

    const paused = await click(cdp, '#radioNow [data-radio-toggle]');
    await sleep(600);
    s = await snap(cdp);
    check('点「暂停」→ 按钮翻成「继续」且条上写已暂停',
      paused && s.barBtns.includes('继续') && /已暂停/.test(s.barText),
      `btns=${s.barBtns.join('/')} bar=${s.barText.slice(0, 60)}`);

    const resumed = await click(cdp, '#radioNow [data-radio-toggle]');
    await sleep(600);
    s = await snap(cdp);
    check('点「继续」→ 回到播放态',
      resumed && s.barBtns.includes('暂停') && !/已暂停/.test(s.barText),
      `btns=${s.barBtns.join('/')}`);

    const slept = await click(cdp, '#radioNow [data-radio-sleep]');
    await sleep(400);
    s = await snap(cdp);
    check('点「定时」→ 变成「定时中」',
      slept && s.barBtns.includes('定时中') && /30 分钟睡眠定时/.test(s.toast || ''),
      `btns=${s.barBtns.join('/')} toast=${s.toast}`);
    check('睡眠定时写进 myt-sleep', s.store.sleepUntil > 0, String(s.store.sleepUntil));

    check('播放写进历史', s.store.history >= 1, `history=${s.store.history}`);

    const stopped = await click(cdp, '#radioNow [data-radio-stop]');
    await sleep(900);
    s = await snap(cdp);
    check('点「停止」→ 直播条收起、底栏还原来之前那集',
      stopped && s.barHidden && !s.live && !s.liveTag
      && s.epNum === dockBefore.epNum && s.epTitle === dockBefore.epTitle,
      `bar=${s.barHidden} live=${s.live} tag=${s.liveTag} epNum=${s.epNum}(之前 ${dockBefore.epNum})`);
    check('停止后不留睡眠定时', s.store.sleepUntil === 0, String(s.store.sleepUntil));
    await cdp.shot('09-stopped');
  }

  // —— 运行期异常：整轮一起收 ——
  const rejections = await cdp.eval('window.__radioRejections || []');
  check('全程没有未捕获异常', cdp.exceptions.length === 0 && rejections.length === 0,
    [...cdp.exceptions, ...rejections].slice(0, 3).map(x => String(x).replace(/\s+/g, ' ').slice(0, 200)).join(' | '));
  check('全程没有 console.error', cdp.consoleErrors.length === 0, cdp.consoleErrors.slice(0, 3).join(' | '));

  const failed = results.filter(r => !r.ok);
  const skipped = results.filter(r => r.skipped);
  info(`汇总：${results.length - failed.length - skipped.length} 通过 / ${failed.length} 失败 / ${skipped.length} 降级跳过`);
  return failed.length ? 1 : 0;
}

// 把门禁改过的电台键原样写回去，顺带把 hash 归还。失败中断也要走到。
async function restore() {
  if (!PAGE || !BACKUP) return;
  try {
    await PAGE.eval(`(() => {
      const stop = document.querySelector('#radioNow [data-radio-stop]');
      if (stop) stop.click();
      return true;
    })()`);
    await sleep(600);
  } catch (e) { }
  try {
    await PAGE.eval(`(() => {
      const data = ${JSON.stringify(BACKUP.data)};
      Object.keys(data).forEach(k => {
        if (data[k] === null) localStorage.removeItem(k);
        else localStorage.setItem(k, data[k]);
      });
      return true;
    })()`);
    info('已把电台状态写回跑之前的样子');
  } catch (e) { }
  try {
    await PAGE.send('Page.reload', { ignoreCache: false });
    await sleep(1500);
    await PAGE.eval(`(() => { if (location.hash !== ${JSON.stringify(BACKUP.hash)}) location.hash = ${JSON.stringify(BACKUP.hash)}; return true; })()`);
  } catch (e) { }
}

main()
  .then(async code => {
    await restore();
    try { PAGE && PAGE.close(); } catch (e) { }
    if (opt.launch && !opt.keep) {
      info('还原：关掉调试实例，按平常方式重启');
      killApp();
      setTimeout(() => { startApp(false); process.exit(code); }, 900);
      return;
    }
    process.exit(code);
  })
  .catch(async err => {
    console.error('[FAIL] 门禁自身出错：' + (err && err.message ? err.message : err));
    try { await restore(); } catch (e) { }
    try { PAGE && PAGE.close(); } catch (e) { }
    if (opt.launch && !opt.keep) {
      killApp();
      setTimeout(() => { startApp(false); process.exit(1); }, 900);
      return;
    }
    process.exit(1);
  });
