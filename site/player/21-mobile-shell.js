// 手机外壳（2026-12 重构）：一级页大标题、二级页返回栏、我的页计数。
//
// 为什么单开一层：顶栏/底栏原来只是「桌面顶栏 + 四个槽位」，一级页和详情页长得一样，
// 手机上分不出「我在浏览」还是「我在某一集里」。现在按页面层级切两种壳：
//   一级页（首页/播客/电台/发现/我的）顶栏整条不显示，页面自己出大标题；
//   二级页（详情/设置/队列…）顶栏变成「返回 + 页面名」，标题就是来路。
// 只改手机：桌面一行不动，靠 html[data-ui="mobile"] 和 data-mt-layout 两个开关。

import { $ } from './00-runtime.js';
import { app, navigate, readAllProgress } from './05-transport-transcript-nav.js';
import { lazyFn, registerLayer } from './00-layers.js';

const PRIMARY = ['home', 'library', 'radio', 'discover', 'me'];
const WEEKDAY = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

const openMoreSheet = lazyFn('17-mobile-nav', 'openMoreSheet');

function isMobile() {
  return document.documentElement.dataset.ui === 'mobile';
}

function greeting(hour) {
  if (hour < 5) return '夜深了';
  if (hour < 11) return '早安';
  if (hour < 14) return '午安';
  if (hour < 19) return '下午好';
  return '晚上好';
}

function putCount(id, value) {
  const el = $(id);
  if (el) el.textContent = String(Math.max(0, Number(value) || 0));
}

function paintHomeHead() {
  const date = $('mtHomeDate');
  if (date) {
    const now = new Date();
    date.textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 · ' + WEEKDAY[now.getDay()];
  }
  const greet = $('mtHomeGreet');
  if (greet) greet.textContent = greeting(new Date().getHours());
}

/* 骨架可以由主题整块换掉（a/b/c 变体与主题自带骨架），返回键不一定还在。
   缺了就按需造一颗，插进顶栏左侧；这样「二级页能回去」不依赖任何主题。 */
function ensureBackButton() {
  const has = $('mtBack');
  if (has) return has;
  const crumb = document.querySelector('.topbar .crumb') || document.querySelector('.topbar');
  if (!crumb) return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mt-back';
  btn.id = 'mtBack';
  btn.setAttribute('aria-label', '返回');
  btn.title = '返回';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-back"/></svg>';
  crumb.insertBefore(btn, crumb.firstChild);
  return btn;
}

function paintMeCounts() {
  const progress = readAllProgress() || {};
  const listened = Object.keys(progress).length;
  putCount('meSubCount', app.subs.length);
  putCount('meListenedCount', listened);
  putCount('meQueueCount', app.queue.length);
  putCount('meHistoryCount', Object.keys(app.played || {}).length);
  putCount('meFavCount', app.favorites.size);
  putCount('meNotesCount', app.notes.length);
  putCount('meInboxCount', app.inbox.length);
  putCount('meBookmarkCount', app.bookmarks.length);
}

/* 路由切完调用：定壳型、定返回键、顺手刷当前页的计数。 */
function syncMobileShell(page) {
  if (!isMobile()) return;
  const primary = PRIMARY.indexOf(page) > -1;
  document.documentElement.dataset.mtLayout = primary ? 'primary' : 'detail';
  document.body.classList.toggle('mt-primary', primary);
  document.body.classList.toggle('mt-detail', !primary);
  const back = primary ? null : ensureBackButton();
  if (back) back.hidden = false;
  const old = $('mtBack');
  if (old && primary) old.hidden = true;
  const head = $('mtHomeHead');
  if (head) head.hidden = page !== 'home';
  if (page === 'home') paintHomeHead();
  if (page === 'me') paintMeCounts();
  if (page === 'player') {
    playSharedCover();
    paintPlayerAccent();
  } else {
    document.documentElement.style.removeProperty('--accent-runtime');
  }
}

function goBack() {
  const trail = Array.isArray(app.pageTrail) ? app.pageTrail : [];
  if (trail.length > 1) history.back();
  else navigate('home');
}

/* ---------- 播放页：封面取主色 ---------- */

// 封面主色：缩到 24×24 采样、按「够饱和 + 中亮度」加权，取出现最多的那簇色相。
// 跨域封面读不到像素（画布被污染）时返回 null，上层保持主题色，不许抛。
function coverAccent(url) {
  return new Promise(resolve => {
    if (!url || !/^(http|https|data|blob|\/)/i.test(String(url))) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const n = 24;
        const canvas = document.createElement('canvas');
        canvas.width = n;
        canvas.height = n;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, n, n);
        const data = ctx.getImageData(0, 0, n, n).data;
        const buckets = new Map();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 160) continue;
          const max = Math.max(data[i], data[i + 1], data[i + 2]);
          const min = Math.min(data[i], data[i + 1], data[i + 2]);
          const light = (max + min) / 2;
          if (light < 36 || light > 232) continue;      // 近黑/近白压掉
          if (max - min < 26) continue;                  // 灰阶压掉
          const key = (data[i] >> 4) + '-' + (data[i + 1] >> 4) + '-' + (data[i + 2] >> 4);
          const hit = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
          hit.n += 1; hit.r += data[i]; hit.g += data[i + 1]; hit.b += data[i + 2];
          buckets.set(key, hit);
        }
        let best = null;
        buckets.forEach(hit => { if (!best || hit.n > best.n) best = hit; });
        if (!best) { resolve(null); return; }
        const hex = v => Math.round(v).toString(16).padStart(2, '0');
        resolve('#' + hex(best.r / best.n) + hex(best.g / best.n) + hex(best.b / best.n));
      } catch (err) { resolve(null); }
    };
    img.src = url;
  });
}

let accentSeq = 0;
async function paintPlayerAccent() {
  const root = document.documentElement;
  const seq = ++accentSeq;
  const src = ($('pillCover') && $('pillCover').getAttribute('src')) ||
    ($('miniCover') && ($('miniCover').getAttribute('src') || '')) || '';
  if (!src) { root.style.removeProperty('--accent-runtime'); return; }
  const color = await coverAccent(src);
  if (seq !== accentSeq) return;      // 期间又换了一集，丢掉旧结果
  if (color) root.style.setProperty('--accent-runtime', color);
  else root.style.removeProperty('--accent-runtime');
}

/* 播放页顶栏加一张封面缩略：位置沿用 #readerTop，不新开一层。 */
function ensurePlayerCover() {
  const top = document.querySelector('#readerTop .reader-top-left');
  if (!top) return null;
  let img = $('mtPlayerCover');
  if (!img) {
    img = document.createElement('img');
    img.id = 'mtPlayerCover';
    img.className = 'mt-player-cover';
    img.alt = '';
    top.insertBefore(img, top.firstChild);
  }
  const src = ($('pillCover') && $('pillCover').getAttribute('src')) || '';
  if (src && img.getAttribute('src') !== src) img.src = src;
  img.hidden = !src;
  return img;
}

function openThemeSettings() {
  navigate('settings');
  setTimeout(() => {
    const chip = document.querySelector('[data-settings-anchor="theme"]');
    if (chip) chip.click();
    else $('themeTopBtn')?.click();
  }, 240);
}

/* ---------- 离线条 ----------
   手机断网时页面看起来「有内容但点哪都不动」，先在最上面压一条 32dp 的说明，
   不挡住标题（用 body.mt-offline 给内容区让位）。 */
function ensureNetBar() {
  let bar = $('mtNetBar');
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'mtNetBar';
  bar.className = 'mt-netbar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>当前没有网络，只能听已下载的内容</span>';
  document.body.appendChild(bar);
  return bar;
}

function syncNetBar(force) {
  if (!isMobile()) return;
  // 事件回调会把 Event 传进来，只有显式 true/false 才当强制值（验收要能模拟断网）。
  const off = typeof force === 'boolean' ? force : navigator.onLine === false;
  const bar = ensureNetBar();
  bar.hidden = !off;
  document.body.classList.toggle('mt-offline', off);
  window.__mtOffline = off;
}

/* ---------- 封面共享元素 ----------
   点单集 → 进播放页，封面从列表里那张图「长」到顶栏缩略的位置。
   只在同一屏内点进来的 0.9 秒内生效；深链直接进播放页没有源图，就不做。 */
let coverOrigin = null;

function markCoverOrigin(target) {
  const row = target && target.closest && target.closest('[data-play-episode]');
  if (!row) return;
  // 没有封面图（episodeCover 只画渐变 + 首字母）时，就用那块 .ep-art 的框。
  const art = row.querySelector('.ep-art') || row.querySelector('img');
  if (!art) return;
  const r = art.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return;
  coverOrigin = { left: r.left, top: r.top, width: r.width, height: r.height, at: Date.now() };
}

function reduceMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function playSharedCover() {
  const img = ensurePlayerCover();
  if (!img || img.hidden || !coverOrigin) return;
  const from = coverOrigin;
  coverOrigin = null;
  if (reduceMotion() || Date.now() - from.at > 900) return;
  if (typeof img.animate !== 'function') return;
  const to = img.getBoundingClientRect();
  if (!to.width || !to.height) return;
  const scale = from.width / to.width;
  img.animate([
    {
      transformOrigin: 'top left',
      transform: 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scale(' + scale + ')',
      borderRadius: '12px',
    },
    { transformOrigin: 'top left', transform: 'none', borderRadius: '8px' },
  ], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
}

function bindOnce(el, key, handler) {
  if (!el || el.dataset[key]) return;
  el.dataset[key] = '1';
  el.addEventListener('click', handler);
}

function initMobileShell() {
  if (!isMobile()) return;
  ensureBackButton();
  bindOnce($('mtBack'), 'mtBound', goBack);
  bindOnce($('meThemeBtn'), 'mtBound', openThemeSettings);
  bindOnce($('meAllBtn'), 'mtBound', () => openMoreSheet());

  // 顶栏只有二级页存在；滚过一屏就补一条分隔线，回到顶部再撤掉。
  const sc = document.querySelector('.shell-main');
  if (sc && !sc.dataset.mtBound) {
    sc.dataset.mtBound = '1';
    sc.addEventListener('scroll', () => {
      const stuck = sc.scrollTop > 4;
      document.querySelector('.topbar')?.classList.toggle('is-stuck', stuck);
      document.body.classList.toggle('mt-scrolled', stuck);
    }, { passive: true });
  }

  paintHomeHead();
  syncNetBar();
  window.addEventListener('offline', syncNetBar);
  window.addEventListener('online', syncNetBar);
  // 进播放页前先记住列表里那张封面在哪，进页后从那个位置长过来。
  document.addEventListener('pointerdown', event => markCoverOrigin(event.target), { capture: true, passive: true });
  document.addEventListener('click', event => markCoverOrigin(event.target), { capture: true });
  const page = String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'home';
  syncMobileShell(page);
  // 调试/验收钩子：检查脚本要能单独喂一张图验封面取色，不想为了它去伪造一整集播放状态。
  window.__mtShell = { coverAccent, markCoverOrigin, paintPlayerAccent, syncMobileShell, syncNetBar };
}

export { coverAccent, initMobileShell, paintHomeHead, paintMeCounts, paintPlayerAccent, syncMobileShell };

registerLayer('21-mobile-shell', { coverAccent, initMobileShell, paintHomeHead, paintMeCounts, paintPlayerAccent, syncMobileShell });
