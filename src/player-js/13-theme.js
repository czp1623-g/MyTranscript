
import { lazyFn, registerLayer } from './00-layers.js';
import { $ } from './00-runtime.js';
import { cap, loadPlatformCaps, platformReady } from './18-platform.js';

const esc = lazyFn('01-theme-reader-shell', 'esc');
const showToast = lazyFn('01-theme-reader-shell', 'showToast');
const setNavCollapsed = lazyFn('09-player-integration', 'setNavCollapsed');
const closeThemePop = lazyFn('10-desktop-bridge-tail', 'closeThemePop');
const whenIdle = lazyFn('05-transport-transcript-nav', 'whenIdle');

const readJSON = lazyFn('15-store', 'readJSON');
const writeJSON = lazyFn('15-store', 'writeJSON');
// 自定义主题走 store 的带版本读写：坏数据进 myt-broken，结构迁移只在 15 层做一次。
const loadStore = lazyFn('15-store', 'loadStore');
const saveStore = lazyFn('15-store', 'saveStore');

const CUSTOM_THEME_KEY = 'myt-theme-custom';
// 不支持主题切换的端（安卓壳）固定用这一套随包主题：版式、配色都按手机版调过。
const LOCKED_THEME = 'news';

function themeSwitchOff() {
  return platformReady() && !cap('themeSwitch');
}

// 锁定端只限制「内置主题」：固定用随包那一套，但用户自建主题（ct-xxxx）仍然可用。
// 随包主题包（ct-pack-xxxx）也算内置，不能在这类端切换。
function lockedThemeAllows(id) {
  if (!themeSwitchOff()) return true;
  if (id === LOCKED_THEME) return true;
  return id.indexOf('ct-') === 0 && id.indexOf('ct-pack-') !== 0;
}


function packScopeMatches(scope, theme) {
  const s = scope || 'rail';
  if (s === 'all') return true;
  if (s === 'rail') return ['prototype', 'apple', 'spotify'].includes(theme);
  return s === theme;
}
function packScopeLabel(scope) {
  if (scope === 'all') return '全部档位';
  if (scope === 'rail') return '竖栏档';
  const label = { news: '报纸', plate: '影集', console: '播控台', prototype: '竖栏', apple: '竖栏', spotify: '竖栏' }[scope];
  return label || String(scope || '竖栏');
}

// 只在手机形态生效的主题包：桌面端既不显示卡片，也不接受切换。
function isMobileUI() {
  return document.documentElement.dataset.ui === 'mobile';
}
function isMobileOnlyPack(id) {
  const presets = readCustomTheme().presets;
  const preset = presets.find(item => item.id === id);
  if (preset) return !!preset.mobileOnly;
  const slug = String(id || '').replace(/^ct-pack-/, '');
  const defs = (typeof window !== 'undefined' && window.MYT_THEME_DEFAULTS) || [];
  return defs.some(item => item && item.slug === slug && item.mobileOnly);
}


function normalizeCustomTheme(raw) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const presets = Array.isArray(base.presets) ? base.presets
    .filter(item => item && typeof item.id === 'string' && item.id.trim())
    .map(item => {
      const id = String(item.id);
      return {
        id,
        name: String(item.name || '自定义主题'),
        css: typeof item.css === 'string' ? item.css : '',
        html: typeof item.html === 'string' ? item.html : '',
        // 手机端专用的一层：留空就沿用主 CSS。手机版式是独立骨架，
        // 同一张卡在两边需要的规则往往不同，所以卡片自带第三格。
        cssMobile: typeof item.cssMobile === 'string' ? item.cssMobile : '',
        createdAt: Number(item.createdAt) || 0,
        
        builtin: !!item.builtin || id.startsWith('ct-pack-'),
        
        scope: String(item.scope || 'rail'),
        
        rev: String(item.rev || ''),
        // 只给手机形态用的主题：桌面端连卡片都不出现，避免误选后桌面没样式
        mobileOnly: !!item.mobileOnly,
        // 结构（骨架）：{ id, regions } 或预置变体 id；null 表示跟着 base
        skeleton: normalizePresetSkeleton(item.skeleton),
      };
    }) : [];
  const activeId = presets.some(item => item.id === base.activeId) ? String(base.activeId) : '';
  
  if (base.perTheme && typeof base.perTheme === 'object') {
    Object.entries(base.perTheme).forEach(([theme, value]) => {
      if (!value || typeof value !== 'object') return;
      const css = typeof value.css === 'string' ? value.css : '';
      const html = typeof value.html === 'string' ? value.html : '';
      if (!css.trim() && !html.trim()) return;
      const id = 'ct-draft-' + theme;
      if (presets.some(item => item.id === id)) return;
      presets.push({
        id,
        name: (packScopeLabel(theme) + '自写稿').slice(0, 24),
        css,
        html,
        createdAt: Number(base.updatedAt) || Date.now(),
        builtin: false,
        scope: String(theme),
      });
    });
  }
  
  return {
    css: typeof base.css === 'string' ? base.css : '',
    html: typeof base.html === 'string' ? base.html : '',
    enabled: !!base.enabled,
    updatedAt: Number(base.updatedAt) || 0,
    presets,
    activeId,
  };
}


function activePackForTheme(cfg, theme) {
  const id = String(theme || '');
  if (!id) return null;
  return cfg.presets.find(item => item.id === id) || null;
}

const SKELETON_OF = {
  prototype: 'rail', apple: 'rail', spotify: 'rail',
  console: 'strip', news: 'print', plate: 'grid',
  rail: 'rail', strip: 'strip', print: 'print', grid: 'grid',
};
// 主题可以整块换骨架（docs/adr/0011-theme-owns-skeleton.md）。结构只认这五段，
// 和 src/skeletons/base.html 的 <!--@region:--> 一一对应，别的地方换不了。
const SKELETON_REGIONS = ['shell', 'topbar', 'home', 'reader-top', 'dock'];
const SKELETON_IDS = ['base', 'a', 'b', 'c'];

// 卡上的 skeleton 允许两种写法：'a'（直接用预置变体）或 { id, regions }（区域覆盖）。
function normalizePresetSkeleton(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const id = String(value).replace(/[^\w-]/g, '').slice(0, 16) || 'base';
    return id === 'base' ? null : { id, regions: {} };
  }
  if (typeof value !== 'object') return null;
  const id = String(value.id || 'base').replace(/[^\w-]/g, '').slice(0, 16) || 'base';
  const regions = {};
  if (value.regions && typeof value.regions === 'object') {
    SKELETON_REGIONS.forEach(name => {
      const html = value.regions[name];
      if (typeof html === 'string' && html.trim()) regions[name] = html.slice(0, 40000);
    });
  }
  if (id === 'base' && !Object.keys(regions).length) return null;
  return { id, regions };
}

function presetSkeletonSignature(value) {
  const spec = normalizePresetSkeleton(value);
  if (!spec) return 'base';
  const keys = Object.keys(spec.regions || {}).sort();
  return String(spec.id) + (keys.length ? '+' + keys.join(',') : '');
}

// 开屏时由 site/player.html 的引导脚本写下的结构标记，用来判断「这次换皮肤要不要重载」。
function currentSkeletonSignature() {
  const ds = document.documentElement.dataset;
  return String(ds.skeleton || 'base') + (ds.skeletonRegions ? '+' + ds.skeletonRegions : '');
}
function themeStyle(cfg, theme) {
  
  const pack = activePackForTheme(cfg, theme);
  if (pack) {
    const skeleton = String(pack.scope || 'rail');
    return {
      css: pack.css || '', html: pack.html || '', name: pack.name, from: pack.id,
      cssMobile: pack.cssMobile || builtinCssMobile(pack),
      mode: 'pack', skeleton: SKELETON_OF[skeleton] || 'rail',
      skeletonSpec: normalizePresetSkeleton(pack.skeleton),
      // 内置主题包（ct-pack-* / builtin:true）与用户自建卡存在同一张表里，
      // 但只有后者才应该受 cfg.enabled 开关控制。
      builtin: !!pack.builtin,
    };
  }
  
  return { css: '', html: '', name: '', from: '', mode: 'none', skeleton: '', cssMobile: '', builtin: false };
}

// 自定义主题卡是用户从内置包复制出来的，卡里只留了桌面 css；
// 手机的 cssMobile 得回内置包按 id/from/name 再取一份，否则手机上会缺掉这套主题的移动规则。
function builtinCssMobile(pack) {
  const defs = (typeof window !== 'undefined' && window.MYT_THEME_DEFAULTS) || [];
  const slugOf = value => String(value || '').replace(/^ct-pack-/, '').replace(/^card-/, '');
  const hit = defs.find(item => item && (
    (pack.from && slugOf(item.slug) === slugOf(pack.from)) ||
    (pack.id && slugOf(item.slug) === slugOf(pack.id)) ||
    (pack.name && item.name === pack.name)
  ));
  return hit ? String(hit.cssMobile || '') : '';
}


function readCustomTheme() {
  try {
    // loadStore 走 15-store 的版本表：解析失败会把原文挪到 myt-broken 再回兜底，
    // 不再像以前那样 catch 掉就当没存过。STORES 没登记时它自动退化成 readJSON。
    const stored = typeof loadStore === 'function' ? loadStore(CUSTOM_THEME_KEY) : readJSON(CUSTOM_THEME_KEY, null);
    return normalizeCustomTheme(stored);
  } catch (e) { return normalizeCustomTheme(null); }
}
function writeCustomTheme(cfg) {
  try {
    const next = normalizeCustomTheme(cfg);
    // saveStore 顺带把 myt-meta:<key> 的版本号写到位，下次启动不必再跑迁移。
    if (typeof saveStore === 'function') {
      const ok = saveStore(CUSTOM_THEME_KEY, next);
      // 15-store 还没注册时 lazyFn 返回 undefined（调用被排队），此时退回普通写。
      if (ok !== undefined) return !!ok;
    }
    return !!writeJSON(CUSTOM_THEME_KEY, next);
  } catch (e) {
    try { return !!writeJSON(CUSTOM_THEME_KEY, normalizeCustomTheme(cfg)); } catch (err) { return false; }
  }
}

function sanitizeCustomHtml(text) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(text || '');
  tpl.content.querySelectorAll('script,iframe,object,embed,link,meta,base,form').forEach(node => node.remove());
  [tpl.content, ...tpl.content.querySelectorAll('*')].forEach(node => {
    if (!node.attributes) return;
    [...node.attributes].forEach(attr => {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value))) {
        node.removeAttribute(attr.name);
      }
    });
  });
  return tpl.innerHTML;
}

// 自定义 HTML 按顶层元素的 data-zone 分发到三个挂载点：home（默认）/ reader / player。
// 没有标记的元素仍进首页——老用户存下来的主题保持原样，不会因为这次扩展换位置。
const CUSTOM_HTML_ZONES = ['home', 'reader', 'player'];
function splitCustomHtml(text) {
  const empty = { home: '', reader: '', player: '' };
  const clean = sanitizeCustomHtml(text);
  if (!String(clean || '').trim()) return empty;
  const tpl = document.createElement('template');
  tpl.innerHTML = clean;
  const buckets = { home: [], reader: [], player: [] };
  [...tpl.content.children].forEach(node => {
    const zone = String((node.dataset && node.dataset.zone) || '').toLowerCase();
    buckets[CUSTOM_HTML_ZONES.includes(zone) ? zone : 'home'].push(node.outerHTML);
  });
  CUSTOM_HTML_ZONES.forEach(zone => { empty[zone] = buckets[zone].join(''); });
  return empty;
}


function customPreviewColor(css, name, fallback) {
  const match = new RegExp('--' + name + '\\s*:\\s*([^;\\n}]+)', 'i').exec(String(css || ''));
  const value = match ? match[1].trim() : '';
  return /^[#a-zA-Z0-9(),.%\s/-]{1,40}$/.test(value) ? value : fallback;
}

function customThemeActiveName(cfg, theme = themeId()) {
  const preset = activePackForTheme(cfg, theme);
  return preset ? preset.name : '';
}

function newCustomPresetId() {
  return 'ct-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}


const themeBtns = () => [...document.querySelectorAll('.swatch[data-theme]')];

const LIGHT_THEMES = new Set(['mist', 'prototype', 'apple', 'news']);

const REMOVED_THEME_FALLBACK = {
  brass: 'spotify', forest: 'spotify', oxblood: 'spotify', midnight: 'spotify',
  celadon: 'news', mist: 'news', paper: 'news', ledger: 'news',
};

const DEFAULT_PACKS_KEY = 'myt-theme-packs-seeded';

function themeId() {
  // data-theme-pack 是「手机专属主题」的叠加层标记：它的排版底座仍然是 data-theme
  const ds = document.documentElement.dataset;
  return ds.themePack || ds.theme || '';
}

function packIsLight(preset) {
  const bg = customPreviewColor(preset && preset.css, 'bg', '');
  if (!bg) return false;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(bg.trim());
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 150;
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(bg.trim());
  if (rgb) {
    const parts = rgb[1].split(',').map(x => parseFloat(x));
    return (0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]) > 150;
  }
  return false;
}
let lastDark = 'spotify', lastLight = 'news', lastBuiltin = 'news';

function rawPackById(id) {
  try {
    const raw = readJSON(CUSTOM_THEME_KEY, null);
    const list = (raw && Array.isArray(raw.presets)) ? raw.presets : [];
    const item = list.find(preset => preset && preset.id === id);
    if (!item) return null;
    return {
      id: String(item.id), name: String(item.name || ''),
      css: typeof item.css === 'string' ? item.css : '',
      html: typeof item.html === 'string' ? item.html : '',
      scope: String(item.scope || 'rail'),
      skeleton: normalizePresetSkeleton(item.skeleton),
    };
  } catch (e) { return null; }
}

function themeBase() {
  return document.documentElement.dataset.themeBase || lastBuiltin;
}
function themeIsLight() {
  return document.documentElement.dataset.scheme === 'light';
}
function themeSkeleton() {
  return document.documentElement.dataset.skel || 'rail';
}
function themePacks() {
  const cfg = readCustomTheme();
  const list = Array.isArray(cfg.presets) ? cfg.presets : [];
  const current = themeId();
  return list.map(preset => ({
    id: String(preset.id || ''),
    name: String(preset.name || ''),
    skeleton: SKELETON_OF[String(preset.scope || 'rail')] || 'rail',
    light: packIsLight(preset),
    active: String(preset.id || '') === current,
  }));
}

function setTheme(id, persist = true) {
  id = String(id || '');
  // 安卓只保留一套内置主题：其它内置主题/主题包一律丢弃；自定义主题放行。
  if (!lockedThemeAllows(id)) {
    if (persist) return;
    id = LOCKED_THEME;
  }
  if (isMobileOnlyPack(id) && !isMobileUI()) return;
  const cfg = readCustomTheme();
  const pack = activePackForTheme(cfg, id) || (id.indexOf('ct-pack-') === 0 ? rawPackById(id) : null);
  const light = pack ? packIsLight(pack) : LIGHT_THEMES.has(id);
  // 手机专属主题不走「换整套」：data-theme 留在底座主题上（排版/骨架不散），
  // 只把卡 id 记到 data-theme-pack，颜色与形状由卡 CSS 在 [data-ui=mobile] 下覆盖。
  const mobileOnly = !!(pack && isMobileOnlyPack(id));
  const el = document.documentElement;
  if (mobileOnly) {
    // 底座固定「原型」：手机上它的版式最中性（报头 + 列表 + 网格三段），
    // 内置档的品牌色交给卡的变量归一化接回 M3 角色。
    el.dataset.theme = 'prototype';
    el.dataset.themePack = id;
  } else {
    el.dataset.theme = id;
    delete el.dataset.themePack;
    // 手机端配色只跟系统走（player-mobile.css 自带亮/暗令牌），不写 data-scheme，
    // 否则主题的「亮/暗」判断会把手机定死在某一侧。
    if (!isMobileUI()) el.dataset.scheme = light ? 'light' : 'dark';
    else delete el.dataset.scheme;
  }
  
  if (id === 'ct-pack-folia-poster') {
    if (typeof setNavCollapsed === 'function') setNavCollapsed(false, true);
    else {
      document.body.classList.remove('nav-collapsed');
      const navBtn = $('sidebarToggle');
      if (navBtn) navBtn.setAttribute('aria-expanded', 'true');
      try { localStorage.setItem('myt-nav-collapsed', '0'); } catch (e) {}
    }
  }
  el.dataset.skel = pack
    ? (SKELETON_OF[String(pack.scope || 'rail')] || 'rail')
    : (SKELETON_OF[id] || 'rail');
  if (pack) {
    
    el.dataset.themeBase = lastBuiltin;
    if (!mobileOnly) { if (light) lastLight = lastBuiltin; else lastDark = lastBuiltin; }
  } else {
    lastBuiltin = id;
    el.dataset.themeBase = lastBuiltin;
    if (light) lastLight = id; else lastDark = id;
  }
  themeBtns().forEach(b => b.setAttribute('aria-checked', String(!pack && b.dataset.theme === id)));
  const btn = $('themeBtn');
  if (btn) {
    const label = light ? '切换到深色主题' : '切换到浅色主题';
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }
  const themeLabel = $('themeLabel');
  if (themeLabel) themeLabel.textContent = '外观与主题';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (bg) meta.setAttribute('content', bg);
  }
  if (persist) {
    try {
      localStorage.setItem('myt-theme', id);
      localStorage.setItem('myt-theme-dark', lastDark);
      localStorage.setItem('myt-theme-light', lastLight);
      localStorage.setItem('myt-theme-base', lastBuiltin);
    } catch (e) {}
    
    // 只有选到「用户自建卡」时才需要顺带打开注入开关；内置包的样式恒注入（见 applyCustomTheme）。
    if (pack && !cfg.enabled && !pack.builtin) writeCustomTheme({ ...cfg, enabled: true });
    // 结构变了就只能重载：骨架必须在 module 之前落地（ADR-0006）。先把开关和 id 写稳再 reload。
    if (presetSkeletonSignature(pack && pack.skeleton) !== currentSkeletonSignature()) {
      showToast('这套主题换了骨架，正在重载…');
      setTimeout(() => { try { location.reload(); } catch (e) {} }, 260);
      return;
    }
    applyCustomTheme();
    renderCustomThemeGrid();
    renderThemePopPacks();
    if (typeof CustomEvent === 'function') {
      document.dispatchEvent(new CustomEvent('myt:theme-change', { detail: { kind: pack ? 'pack' : 'builtin', id } }));
    }
  }
  closeThemePop();
}
document.addEventListener('click', e => { const b = e.target.closest('.swatch[data-theme]'); if (b) setTheme(b.dataset.theme); });
document.addEventListener('click', e => {
  const pack = e.target.closest('#themePop [data-pack]');
  if (!pack) return;
  e.preventDefault();
  setTheme('ct-pack-' + pack.dataset.pack);
});

const themeTopButton = $('themeTopBtn');
if (themeTopButton) {
  themeTopButton.addEventListener('click', () => {
    renderThemePopPacks();
  });
}
$('themeBtn').onclick = () => {
  const light = document.documentElement.dataset.scheme === 'light';
  setTheme(light ? lastDark : lastLight);
};
try {
  lastDark = localStorage.getItem('myt-theme-dark') || lastDark;
  lastLight = localStorage.getItem('myt-theme-light') || lastLight;
  lastBuiltin = localStorage.getItem('myt-theme-base') || lastBuiltin;
  
  const known = id => id && themeBtns().some(b => b.dataset.theme === id) ? id : '';
  lastDark = known(REMOVED_THEME_FALLBACK[lastDark] || lastDark) || 'spotify';
  lastLight = known(REMOVED_THEME_FALLBACK[lastLight] || lastLight) || 'news';
  lastBuiltin = known(REMOVED_THEME_FALLBACK[lastBuiltin] || lastBuiltin) || 'news';
  
  if (lastDark === lastLight) {
    const sameLight = LIGHT_THEMES.has(lastLight);
    const other = themeBtns().find(b => b.dataset.theme !== lastLight
      && LIGHT_THEMES.has(b.dataset.theme) !== sameLight);
    if (other) {
      if (sameLight) lastDark = other.dataset.theme;
      else lastLight = other.dataset.theme;
    }
  }
  localStorage.setItem('myt-theme-dark', lastDark);
  localStorage.setItem('myt-theme-light', lastLight);
  localStorage.setItem('myt-theme-base', lastBuiltin);
  let savedTheme = localStorage.getItem('myt-theme');
  if (savedTheme && REMOVED_THEME_FALLBACK[savedTheme]) {
    savedTheme = REMOVED_THEME_FALLBACK[savedTheme];
    localStorage.setItem('myt-theme', savedTheme);
  }
  
  if (!localStorage.getItem('myt-ui-news') && (!savedTheme || savedTheme === 'prototype')) {
    savedTheme = 'news';
    localStorage.setItem('myt-theme', 'news');
  }
  localStorage.setItem('myt-ui-news', '1');
  
  const savedPacks = (() => {
    try {
      const raw = readJSON(CUSTOM_THEME_KEY, null);
      return (raw && Array.isArray(raw.presets)) ? raw.presets : [];
    } catch (e) { return []; }
  })();
  const isBuiltin = id => themeBtns().some(b => b.dataset.theme === id);
  const isPack = id => savedPacks.some(item => item && item.id === id && (isMobileUI() || !item.mobileOnly));
  const start = (savedTheme && (isBuiltin(savedTheme) || isPack(savedTheme))) ? savedTheme : lastBuiltin;
  setTheme(start, false);
} catch (e) { setTheme('news', false); }




function renderThemePopPacks() {
  const pop = $('themePop');
  if (!pop) return;
  pop.querySelectorAll('[data-pack]').forEach(node => node.remove());
  const packs = readCustomTheme().presets.filter(item => item.builtin && (isMobileUI() || !item.mobileOnly));
  if (!packs.length) return;
  packs.forEach(preset => {
    const slug = preset.id.replace(/^ct-pack-/, '');
    const bg = customPreviewColor(preset.css, 'bg', '#1b2430');
    const accent = customPreviewColor(preset.css, 'accent', '#d7a35a');
    const accent2 = customPreviewColor(preset.css, 'accent2', '#8fb3ff');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch sw-pack';
    btn.dataset.pack = slug;
    btn.dataset.scope = preset.scope || 'rail';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');
    btn.title = preset.name + '（整套主题 · ' + packScopeLabel(preset.scope) + '骨架）';
    btn.setAttribute('aria-label', btn.title);
    btn.style.setProperty('--sw-bg', bg);
    btn.style.setProperty('--sw-accent', accent);
    btn.style.setProperty('--sw-accent2', accent2);
    
    const cap = document.createElement('span');
    cap.className = 'sw-cap';
    const label = document.createElement('span');
    label.className = 'sw-name';
    label.textContent = preset.name;
    btn.append(cap, label);
    pop.append(btn);
  });
  syncThemePopPacks();
}
function syncThemePopPacks(cfg = readCustomTheme()) {
  const current = themeId();
  document.querySelectorAll('#themePop [data-pack]').forEach(btn => {
    btn.setAttribute('aria-checked', String('ct-pack-' + btn.dataset.pack === current));
  });
}

function renderCustomThemeGrid() {
  const grid = $('themeGrid');
  if (!grid) return;
  grid.querySelectorAll('[data-custom-preset],[data-custom-add]').forEach(node => node.remove());
  const cfg = readCustomTheme();
  const theme = themeId();
  cfg.presets.forEach(preset => {
    if (preset.mobileOnly && !isMobileUI()) return;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'theme-card custom-card';
    card.dataset.customPreset = preset.id;
    card.dataset.customScope = preset.scope;
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(preset.id === theme));
    const bg = customPreviewColor(preset.css, 'bg', '#1b2430');
    const accent = customPreviewColor(preset.css, 'accent', '#d7a35a');
    const accent2 = customPreviewColor(preset.css, 'accent2', '#8fb3ff');
    card.innerHTML = '<span class="sw custom-sw" style="background:' + esc(bg) + '">' +
      '<i style="background:' + esc(accent) + '"></i><b style="background:' + esc(accent2) + '"></b></span>' +
      '<span class="custom-card-name">' + esc(preset.name) + '</span>' +
      '<span class="custom-card-scope">' + esc(packScopeLabel(preset.scope)) + '</span>' +
      (preset.builtin
        ? ''
        : '<span class="custom-card-del" data-custom-remove="' + esc(preset.id) + '" role="button" aria-label="删除这套主题" title="删除">✕</span>');
    
    if (preset.builtin) card.dataset.customBuiltin = '1';
    card.title = preset.name + '（整套主题 · ' + packScopeLabel(preset.scope) + '骨架' + (preset.builtin ? ' · 默认主题' : '') + '）';
    grid.append(card);
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'theme-card custom-card custom-add';
  add.dataset.customAdd = '1';
  add.innerHTML = '<span class="custom-add-plus">＋</span><span>存为自定义主题</span>';
  grid.append(add);
}
function saveCustomThemePreset(name) {
  const cfg = readCustomTheme();
  const current = themeId();
  const css = $('ctCss')?.value || '';
  const html = $('ctHtml')?.value || '';
  const cssMobile = $('ctCssMobile')?.value || '';
  const skel = readSkeletonFields();
  if (skel === undefined) return null;
  if (!css.trim() && !html.trim() && !cssMobile.trim() && !skel) {
    showToast('先写一点 CSS / HTML，或者选一个结构，再存成主题卡。', 'warn');
    return null;
  }
  
  const pack = activePackForTheme(cfg, current);
  const scope = pack ? String(pack.scope || 'rail') : (SKELETON_OF[current] || 'rail');
  const preset = {
    id: newCustomPresetId(),
    name: String(name || '').trim().slice(0, 24) || '自定义 ' + (cfg.presets.length + 1),
    css,
    html,
    cssMobile,
    createdAt: Date.now(),
    scope,
    skeleton: skel,
  };
  writeCustomTheme({ ...cfg, enabled: true, updatedAt: Date.now(), presets: [...cfg.presets, preset] });
  const nameInput = $('ctName');
  if (nameInput) nameInput.value = '';
  
  setTheme(preset.id);
  showToast('已存为「' + preset.name + '」并切了过去。');
  return preset;
}
function applyCustomThemePreset(id) {
  const cfg = readCustomTheme();
  const preset = cfg.presets.find(item => item.id === String(id));
  if (!preset) return false;
  
  setTheme(preset.id);
  if ($('ctCss')) $('ctCss').value = preset.css;
  if ($('ctHtml')) $('ctHtml').value = preset.html;
  if ($('ctCssMobile')) $('ctCssMobile').value = String(preset.cssMobile || '');
  writeSkeletonFields(preset.skeleton);
  showToast('已切换到「' + preset.name + '」。');
  return true;
}
function removeCustomThemePreset(id) {
  const cfg = readCustomTheme();
  const preset = cfg.presets.find(item => item.id === String(id));
  if (!preset) return false;
  if (preset.builtin) {
    showToast('「' + preset.name + '」是默认主题，不能删除。', 'warn');
    return false;
  }
  if (!confirm('删除「' + preset.name + '」这张主题卡？')) return false;
  const next = { ...cfg, presets: cfg.presets.filter(item => item.id !== preset.id) };
  if (next.activeId === preset.id) next.activeId = '';
  writeCustomTheme(next);
  
  if (themeId() === preset.id) setTheme(lastBuiltin);
  else { renderCustomThemeGrid(); renderThemePopPacks(); applyCustomTheme(next); }
  showToast('已删除「' + preset.name + '」。');
  return true;
}
// 手机令牌桥：桌面包/用户 CSS 里的 --bg/--ink/--accent 是桌面词汇，
// M-01 用的是 --surface-*/--on-surface/--primary。这里只做令牌对位（不搬选择器），
// 让一套主题在手机上至少有正确的底色、文字色与强调色；版式永远归 M-01。
function packVar(css, name) {
  const hit = new RegExp('--' + name + ':\\s*([^;{}]+)').exec(String(css || ''));
  // 包里常写 !important，搬进令牌会被当成值的一部分，这里剥掉。
  return hit ? hit[1].replace(/!important/gi, '').trim() : '';
}
function mobileTokenBridge(css) {
  const source = String(css || '');
  const bg = packVar(source, 'bg');
  const ink = packVar(source, 'ink');
  const muted = packVar(source, 'muted') || packVar(source, 'meta');
  const accent = packVar(source, 'accent');
  const line = packVar(source, 'line');
  if (!bg && !ink && !accent) return '';
  const base = bg || '#101014';
  // 混色必须在 JS 里算成不透明 rgb()：Android WebView 没有 color-mix()，
  // 那条声明会整条作废，于是 --surface-1/2/3 变成"没有背景"，手机端所有
  // 浮层（更多面板、modal、卡片、开关轨道）都会透明穿底、文字互相叠。
  const rgbOf = value => {
    const s = String(value || '').trim();
    let m = /^#([0-9a-f]{3,8})$/i.exec(s);
    if (m) {
      let hex = m[1];
      if (hex.length === 3 || hex.length === 4) hex = hex.slice(0, 3).split('').map(c => c + c).join('');
      if (hex.length < 6) return null;
      return [
        parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16),
        hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      ];
    }
    m = /^rgba?\(([^)]+)\)$/i.exec(s);
    if (m) {
      const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      if (parts.length >= 3 && parts.slice(0, 3).every(n => Number.isFinite(n))) {
        return [parts[0], parts[1], parts[2], parts.length > 3 && Number.isFinite(parts[3]) ? parts[3] : 1];
      }
    }
    return null;
  };
  const rawBase = rgbOf(base) || [16, 16, 20, 1];
  // 底色基本是 #rrggbb；万一自带 alpha，按压在白底算（对浅色主题最保守）。
  const baseFlat = [
    rawBase[0] * rawBase[3] + 255 * (1 - rawBase[3]),
    rawBase[1] * rawBase[3] + 255 * (1 - rawBase[3]),
    rawBase[2] * rawBase[3] + 255 * (1 - rawBase[3]),
  ];
  // 带 alpha 的前景色先按页面底压平，混出来的结果才是不透明 rgb()。
  const flatOf = value => {
    const c = rgbOf(value);
    if (!c) return null;
    if (c[3] >= 1) return [c[0], c[1], c[2]];
    return [
      c[0] * c[3] + baseFlat[0] * (1 - c[3]),
      c[1] * c[3] + baseFlat[1] * (1 - c[3]),
      c[2] * c[3] + baseFlat[2] * (1 - c[3]),
    ];
  };
  const rgbCss = c => 'rgb(' + c.map(n => Math.round(n)).join(', ') + ')';
  const lum = c => {
    const f = v => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const contrast = (a, b) => {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const mixNum = (from, pct) => {
    const f = flatOf(from) || baseFlat;
    const t = Math.max(0, Math.min(100, pct)) / 100;
    return [0, 1, 2].map(i => f[i] * t + baseFlat[i] * (1 - t));
  };
  const mix = (color, pct) => (flatOf(color)
    ? rgbCss(mixNum(color, pct))
    : 'color-mix(in srgb, ' + color + ' ' + pct + '%, ' + base + ')');
  const inkFlat = flatOf(ink) || (lum(baseFlat) > 0.4 ? [12, 12, 14] : [244, 244, 248]);
  // 桥自己产出的三级面：文字对比度按「最差的那个面」算，卡片/浮层上的说明行才不塌。
  const planes = [baseFlat, mixNum(ink, 4), mixNum(ink, 8), mixNum(ink, 12)];
  const worstOn = (c, backs) => Math.min.apply(null, backs.map(b => contrast(c, b)));
  /* 不达标的文字往 --ink 方向二分混：暗色主题提亮、浅色主题压深，只混到刚好达标，
     尽量保住主题原本的层级观感。包写死的 rgba(255,255,255,0.44) 这类也走这条路；
     解析不出来（var(--m3-xxx)）就返回 null，交给包自己负责。 */
  const ensure = (color, target, backs) => {
    const start = flatOf(color);
    if (!start) return null;
    const bgList = backs || planes;
    const at = t => [0, 1, 2].map(i => start[i] * (1 - t) + inkFlat[i] * t);
    if (worstOn(start, bgList) >= target) return rgbCss(start);
    if (worstOn(at(1), bgList) < target) return rgbCss(at(1));
    let lo = 0, hi = 1;
    for (let k = 0; k < 16; k++) {
      const mid = (lo + hi) / 2;
      if (worstOn(at(mid), bgList) >= target) hi = mid; else lo = mid;
    }
    return rgbCss(at(hi));
  };
  const rows = [];
  if (bg) rows.push('--bg:' + bg);
  if (ink) {
    rows.push('--on-surface:' + ink);
    rows.push('--primary:' + ink);
    rows.push('--surface-1:' + mix(ink, 4));
    rows.push('--surface-2:' + mix(ink, 8));
    rows.push('--surface-3:' + mix(ink, 12));
    rows.push('--line-strong:' + mix(ink, 22));
  }
  if (bg) rows.push('--on-primary:' + bg);
  // 二级文字（卡片副标题 / 芯片 / 搜索框占位）：AA 之上留一档 5.4:1。
  const soft = muted ? ensure(muted, 5.4) : null;
  if (soft) rows.push('--on-surface-variant:' + soft);
  /* 三级文字（说明行 / 时长 / 章节号 / 进度时间）基础层一律写 --variant。
     这一条原来漏了：暗色包在手机上整片落回基线 rgb(111,108,103)，
     实测 liquid-glass 3.79 / mono-tech 3.81 / surveillance 3.73 / folia-poster 3.85。 */
  const variantSource = packVar(source, 'variant') || packVar(source, 'dim') || muted;
  const dim = variantSource ? ensure(variantSource, 4.8) : null;
  if (dim) rows.push('--variant:' + dim);
  if (line) rows.push('--line:' + line);
  if (accent) {
    rows.push('--accent:' + accent);
    /* --accent-ink 是「压在 accent-container 上的强调文字」（.chip.active /
       .mp-link / 设置页返回条），同时也当链接色压在 --bg 上：两处都要 ≥4.8。
       原来直接等于 --accent，glass2 的 #3356ff 压 16% 自身容器只有 3.71:1。 */
    const accentInk = ensure(accent, 4.8, planes.concat([mixNum(accent, 16)])) || accent;
    rows.push('--accent-ink:' + accentInk);
    rows.push('--accent-container:' + mix(accent, 16));
  }
  // :where() 把属性选择器的权重清零，桥只和 :root 打平（同为 0 权重），
  // 于是同一份注入里排在后面的用户 CSS 能压过去。
  return rows.length ? ':root:where([data-ui="mobile"]){' + rows.join(';') + '}' : '';
}
// 手机端的注入源。桌面包的整包 CSS 是按桌面骨架写的（侧栏、悬浮舱、六行栅格），
// 原样搬到手机上会把 M-01 打散，所以内置包只吃它自己的手机层：
// - mobileOnly 包（celadon）本来就是为手机写的，吃它的 css；
// - 其余内置包吃 cssMobile（包作者手写的手机覆写）；
// - 用户自建卡吃自己的手机 CSS（留空则沿用来源包的手机层），不拿桌面 CSS 顶。
// 三层顺序：令牌桥 → 包/卡的手机层 →（用户卡）自写手机 CSS，后者覆盖前者。
function mobileThemeCss(picked, mobileOnly) {
  if (!picked || picked.mode !== 'pack') return '';
  const parts = [mobileTokenBridge(picked.css)];
  if (picked.builtin) parts.push(String((mobileOnly ? picked.css : picked.cssMobile) || ''));
  else parts.push(String(picked.cssMobile || ''));
  return parts.filter(part => String(part || '').trim()).join('\n');
}
function applyCustomTheme(cfg = readCustomTheme()) {
  cfg = normalizeCustomTheme(cfg);
  const current = themeId();
  
  const skipped = !!window.__MYT_SKIP_CUSTOM_THEME;
  const mobileUI = document.documentElement.dataset.ui === 'mobile';
  const picked = themeStyle(cfg, current);
  // enabled 只管「用户自建的主题卡」；内置主题包的 CSS 必须始终注入，
  // 否则选中内置包时整页样式会落空（此前用「选包就强制 enabled=true」绕过，反而把自定义层带了进来）。
  const builtinCard = !!(picked.mode === 'pack' && picked.builtin);
  const enabled = builtinCard || !!cfg.enabled;
  const mobileCss = mobileUI ? mobileThemeCss(picked, isMobileOnlyPack(picked.from || picked.id)) : '';
  const mobileHtml = mobileUI && !builtinCard ? String(picked.html || '').trim() : '';
  const live = !skipped && enabled && (mobileUI ? !!(mobileCss || mobileHtml) : !!(picked.css || picked.html));
  const style = (() => {
    let node = $('ctStyle');
    if (!node) {
      node = document.createElement('style');
      node.id = 'ctStyle';
      document.head.append(node);
    }
    return node;
  })();
  // 手机端桌面样式表本来就被禁用，这里也不许留一份桌面 CSS —— 注入的样式不受 <link> 开关约束，
  // 留着它就会和 M-01 抢同一个页面。
  style.textContent = !mobileUI && live ? picked.css : '';
  const mobStyle = (() => {
    let node = $('ctMobileStyle');
    if (!node) {
      node = document.createElement('style');
      node.id = 'ctMobileStyle';
      document.head.appendChild(node);
    }
    return node;
  })();
  mobStyle.textContent = mobileUI && live ? mobileCss : '';
  if (live && typeof CustomEvent === 'function') {
    document.dispatchEvent(new CustomEvent('myt:theme-change', { detail: { kind: 'custom', id: picked.from || '' } }));
  }
  // 三个挂载点：首页（骨架里）、阅读页（.reader 内）、手机播放页（#mtPlayerCover 内）。
  // 后两个在某个端/某套骨架里可能根本不存在，取不到就跳过——不是错误，
  // 桌面没有独立播放页，所以 reader 在桌面同时承担了播放场景。
  const zones = live
    ? splitCustomHtml(mobileUI ? mobileHtml : String(picked.html || '').trim())
    : { home: '', reader: '', player: '' };
  CUSTOM_HTML_ZONES.forEach(zone => {
    const mount = $('custom' + zone.charAt(0).toUpperCase() + zone.slice(1) + 'Mount');
    if (!mount) return;
    const html = zones[zone] || '';
    mount.innerHTML = html;
    mount.hidden = !html;
  });
  document.body.classList.toggle('custom-theme-on', live && !builtinCard);
  // 手机首页是 21 层另一套壳（#mtHomeBody）：它先于主题 boot 渲染，那时 customHomeMount
  // 还是空的，会画成原生首页。主题注入完得让它重画一次，否则主题首页根本出不来。
  if (typeof CustomEvent === 'function') {
    try { document.dispatchEvent(new CustomEvent('myt:custom-home', { detail: { html: !!zones.home } })); } catch (e) {}
  }
  document.querySelectorAll('[data-custom-preset]').forEach(card => {
    card.setAttribute('aria-checked', String(live && card.dataset.customPreset === picked.from));
  });
  syncThemePopPacks(cfg);
  
  if (picked.mode === 'pack') {
    document.querySelectorAll('.swatch[data-theme]').forEach(btn => btn.setAttribute('aria-checked', 'false'));
  }
  const ctState = $('ctState');
  if (ctState) {
    ctState.textContent = !enabled
      ? '未启用'
      : live
        ? '已切换到「' + (picked.name || '未命名主题') + '」' + (mobileUI ? ' · 手机端' : '') + (cfg.updatedAt ? ' · ' + new Date(cfg.updatedAt).toLocaleString('zh-CN', { hour12: false }) : '')
        : mobileUI ? '已启用 · 当前主题没有手机样式，可在下方补手机 CSS' : '已启用 · 当前是内置主题，桌面样式照常生效';
  }
}
function syncCustomThemeEditor() {
  const cfg = readCustomTheme();
  const theme = themeId();
  const picked = themeStyle(cfg, theme);
  const own = cfg.presets.find(item => item.id === theme) || null;
  const css = $('ctCss'), html = $('ctHtml'), mob = $('ctCssMobile');
  if (css) css.value = picked.css || (css.value || '');
  if (html) html.value = picked.html || '';
  // 手机那格只放这张卡自己存的，不回填「从来源包继承」的那份，
  // 否则一保存就把继承层固化进卡片。
  if (mob) mob.value = own ? String(own.cssMobile || '') : '';
  writeSkeletonFields(own ? own.skeleton : null);
  applyCustomTheme(cfg);
  renderCustomThemeGrid();
}

function importCustomTheme(text, filename) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  let data = null;
  try { data = JSON.parse(raw); } catch (e) { data = null; }
  let css = '';
  let html = '';
  let cssMobile = '';
  let name = '';
  let skeleton = null;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (typeof data.css === 'string') css = data.css;
    if (typeof data.html === 'string') html = data.html;
    if (typeof data.cssMobile === 'string') cssMobile = data.cssMobile;
    if (typeof data.name === 'string') name = data.name;
    skeleton = normalizePresetSkeleton(data.skeleton);
  } else {
    css = raw;
  }
  if (!css.trim() && !html.trim() && !cssMobile.trim() && !skeleton) {
    showToast('这个文件里没有 CSS 或 HTML。', 'warn');
    return null;
  }
  const cfg = readCustomTheme();
  const current = themeId();
  const pack = activePackForTheme(cfg, current);
  const fallback = String(filename || '').replace(/\.(json|css)$/i, '') || '导入 ' + (cfg.presets.length + 1);
  const preset = {
    id: newCustomPresetId(),
    name: (name || fallback).trim().slice(0, 24) || '导入 ' + (cfg.presets.length + 1),
    css,
    html,
    cssMobile,
    createdAt: Date.now(),
    scope: pack ? String(pack.scope || 'rail') : (SKELETON_OF[current] || 'rail'),
    skeleton,
  };
  writeCustomTheme({ ...cfg, enabled: true, updatedAt: Date.now(), presets: [...cfg.presets, preset] });
  writeSkeletonFields(skeleton);
  if ($('ctCss')) $('ctCss').value = css;
  if ($('ctHtml')) $('ctHtml').value = html;
  if ($('ctCssMobile')) $('ctCssMobile').value = cssMobile;
  if ($('ctName')) $('ctName').value = '';
  setTheme(preset.id);
  showToast('已导入「' + preset.name + '」并切了过去。');
  return preset;
}

// 导出与 importCustomTheme 对称：同样是 { name, css, html, cssMobile, skeleton }，
// 导出的 .json 可以直接用「导入主题」吃回来（也可发给别人）。
function exportCustomTheme(theme = themeId()) {
  const cfg = readCustomTheme();
  const own = cfg.presets.find(item => item.id === theme) || null;
  const draft = {
    name: String(($('ctName') || {}).value || '').trim(),
    css: String(($('ctCss') || {}).value || ''),
    html: String(($('ctHtml') || {}).value || ''),
    cssMobile: String(($('ctCssMobile') || {}).value || ''),
    skeleton: readSkeletonFields(),
  };
  // 选中了主题卡就导卡里存的那份（含手机层与结构），否则导出编辑器里的草稿。
  const pick = own
    ? { name: own.name, css: own.css, html: own.html, cssMobile: own.cssMobile, skeleton: own.skeleton }
    : draft;
  if (!String(pick.css || '').trim() && !String(pick.html || '').trim()
    && !String(pick.cssMobile || '').trim() && !pick.skeleton) {
    showToast('当前没有可导出的内容：先写点 CSS / HTML，或选中一张主题卡。', 'warn');
    return null;
  }
  const name = String(pick.name || draft.name || '自定义主题').trim().slice(0, 24) || '自定义主题';
  const data = {
    name, css: pick.css || '', html: pick.html || '', cssMobile: pick.cssMobile || '',
    skeleton: pick.skeleton || null,
  };
  const text = JSON.stringify(data, null, 2);
  const slug = name.replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'theme';
  try {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slug + '.json';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
    showToast('已导出「' + name + '」。');
  } catch (e) {
    // 旧 WebView / 禁下载的壳会拦 Blob 下载：退回剪贴板，至少文本拿得到。
    try {
      navigator.clipboard.writeText(text);
      showToast('下载被拦，JSON 已复制到剪贴板。');
    } catch (err) {
      showToast('导出失败：' + ((e && e.message) || e), 'warn');
      return null;
    }
  }
  return data;
}

function seedDefaultThemePacks() {
  const packs = Array.isArray(window.MYT_THEME_DEFAULTS) ? window.MYT_THEME_DEFAULTS : [];
  if (!packs.length) return 0;
  const cfg = readCustomTheme();
  const known = new Set(cfg.presets.map(item => item.id));
  const added = [];
  const bySlug = new Map();
  packs.forEach(pack => {
    const slug = String(pack && pack.slug || '').trim();
    const css = String(pack && pack.css || '');
    if (!slug || !css.trim()) return;
    bySlug.set(slug, pack);
    if (known.has('ct-pack-' + slug)) return;
    added.push({
      id: 'ct-pack-' + slug,
      name: String(pack.name || slug).trim().slice(0, 24),
      css,
      html: String(pack.html || ''),
      cssMobile: String(pack.cssMobile || ''),
      createdAt: Date.now(),
      builtin: true,
      
      scope: String(pack.scope || 'rail'),
      rev: String(pack.rev || ''),
      mobileOnly: !!pack.mobileOnly,
      skeleton: normalizePresetSkeleton(pack.skeleton),
    });
  });
  
  let refreshed = 0;
  cfg.presets.forEach(preset => {
    if (!preset.builtin) return;
    const pack = bySlug.get(preset.id.replace(/^ct-pack-/, ''));
    if (!pack) return;
    const css = String(pack.css || '');
    
    const scope = String(pack.scope || 'rail');
    const rev = String(pack.rev || '');
    let changed = false;
    if (scope !== preset.scope) { preset.scope = scope; changed = true; }
    if (!!pack.mobileOnly !== !!preset.mobileOnly) { preset.mobileOnly = !!pack.mobileOnly; changed = true; }
    
    if (css.trim() && (css !== preset.css || rev !== preset.rev)) {
      preset.css = css;
      preset.html = String(pack.html || '');
      preset.name = String(pack.name || preset.name).trim().slice(0, 24) || preset.name;
      preset.rev = rev;
      changed = true;
    }
    // 手机层也随包存在本地：预热脚本在 themes-defaults.js 之前跑，
    // 拿不到包里那份 cssMobile，只能读卡片上存好的副本。
    const packMobile = String(pack.cssMobile || '');
    if (packMobile !== String(preset.cssMobile || '')) {
      preset.cssMobile = packMobile;
      changed = true;
    }
    if (changed) refreshed += 1;
  });
  
  const liveIds = new Set(packs.map(pack => 'ct-pack-' + String(pack.slug || '').trim()));
  const dropped = cfg.presets.filter(preset => preset.builtin && !liveIds.has(preset.id)).map(preset => preset.id);
  const keptPresets = cfg.presets.filter(preset => preset.builtin ? liveIds.has(preset.id) : true);
  
  if (dropped.includes(themeId())) setTheme(lastBuiltin, true);
  
  const orderIdx = new Map(packs.map((pack, i) => ['ct-pack-' + String(pack.slug || '').trim(), i]));
  const rank = preset => (orderIdx.has(preset.id) ? orderIdx.get(preset.id) : Infinity);
  const merged = [...keptPresets, ...added];
  const ordered = merged.filter(p => p.builtin).sort((a, b) => rank(a) - rank(b))
    .concat(merged.filter(p => !p.builtin));
  const orderChanged = ordered.some((p, i) => p !== cfg.presets[i]) || ordered.length !== cfg.presets.length;
  if (!added.length && !refreshed && !dropped.length && !orderChanged) {
    try { localStorage.setItem(DEFAULT_PACKS_KEY, '1'); } catch (e) {}
    return 0;
  }
  const next = {
    ...cfg,
    presets: ordered,
    enabled: cfg.enabled,
    updatedAt: Date.now(),
  };
  writeCustomTheme(next);
  try { localStorage.setItem(DEFAULT_PACKS_KEY, '1'); } catch (e) {}
  renderCustomThemeGrid();
  return added.length + refreshed;
}
// 「结构」区：一个骨架 id + 一段区域覆盖 JSON。返回 null 表示不改结构，
// 返回 undefined 表示输入坏了（已经弹过提示，调用方直接放弃保存）。
function readSkeletonFields() {
  const id = String(($('ctSkel') && $('ctSkel').value) || 'base');
  const raw = String(($('ctRegions') && $('ctRegions').value) || '').trim();
  const regions = {};
  if (raw) {
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('应该是 {\"区域\": \"HTML\"} 这样的对象');
      const unknown = Object.keys(obj).filter(key => SKELETON_REGIONS.indexOf(key) < 0);
      if (unknown.length) throw new Error('没有这个区域：' + unknown.join('、'));
      SKELETON_REGIONS.forEach(name => {
        if (typeof obj[name] === 'string' && obj[name].trim()) regions[name] = obj[name];
      });
    } catch (e) {
      showToast('结构覆盖写错了：' + (e && e.message ? e.message : e), 'warn');
      return undefined;
    }
  }
  return normalizePresetSkeleton({ id, regions }) || null;
}
function writeSkeletonFields(spec) {
  const norm = normalizePresetSkeleton(spec);
  if ($('ctSkel')) $('ctSkel').value = norm ? norm.id : 'base';
  if ($('ctRegions')) {
    $('ctRegions').value = norm && Object.keys(norm.regions).length ? JSON.stringify(norm.regions, null, 2) : '';
  }
  // 局部变量别叫 state：和模块状态同名会被 check_layers 当成直写模块状态（state.x = …）。
  const stateEl = $('ctSkelState');
  if (stateEl) {
    const id = norm ? norm.id : 'base';
    const labels = { base: '默认结构 base', a: '变体 a', b: '变体 b', c: '变体 c' };
    const count = norm ? Object.keys(norm.regions).length : 0;
    stateEl.textContent = (labels[id] || id) + (count ? ' · ' + count + ' 个区域' : '');
  }
  // 卡里带了非默认结构时直接摊开，否则用户会以为结构没存进去。
  const fold = $('ctSkelFold');
  if (fold && norm && (norm.id !== 'base' || Object.keys(norm.regions).length)) fold.open = true;
}
function bindCustomThemeEditor() {
  const apply = enable => {
    const cfg = readCustomTheme();
    const current = themeId();
    const css = $('ctCss')?.value || '';
    const html = $('ctHtml')?.value || '';
    const cssMobile = $('ctCssMobile')?.value || '';
    const skel = readSkeletonFields();
    if (skel === undefined) return;
    const preset = activePackForTheme(cfg, current);
    
    if (preset) {
      if (enable) {
        const presets = cfg.presets.map(item => item.id === preset.id
          ? { ...item, css, html, cssMobile, skeleton: skel } : item);
        writeCustomTheme({ ...cfg, enabled: true, presets, updatedAt: Date.now() });
        setTheme(preset.id);
        showToast('已更新「' + preset.name + '」。');
      } else {
        try { writeCustomTheme({ ...cfg, enabled: false, activeId: '' }); } catch (e) {}
        setTheme(lastBuiltin);
        showToast('已回到' + packScopeLabel(lastBuiltin) + '。');
      }
      renderCustomThemeGrid();
      return;
    }
    if (!enable) {
      // 停用要连开关一起关掉，否则会停在「已启用但没有样式」的半启用态。
      try { writeCustomTheme({ ...cfg, enabled: false, activeId: '' }); } catch (e) {}
      if ($('ctCss')) $('ctCss').value = '';
      if ($('ctHtml')) $('ctHtml').value = '';
      if ($('ctCssMobile')) $('ctCssMobile').value = '';
      applyCustomTheme();
      showToast('当前是' + packScopeLabel(current) + '，没有自定义样式。');
      return;
    }
    if (!css.trim() && !html.trim() && !cssMobile.trim() && !skel) {
      showToast('先写点 CSS / HTML，或者选一个结构，再保存。', 'warn');
      return;
    }
    const name = (($('ctName')?.value || '').trim() || (packScopeLabel(current) + '自写稿')).slice(0, 24);
    const card = {
      id: newCustomPresetId(), name, css, html, cssMobile,
      createdAt: Date.now(), builtin: false, scope: String(current), skeleton: skel,
    };
    writeCustomTheme({ ...cfg, enabled: true, presets: [...cfg.presets, card], updatedAt: Date.now() });
    if ($('ctName')) $('ctName').value = '';
    setTheme(card.id);
    renderCustomThemeGrid();
    showToast('已存成「' + card.name + '」并切了过去。');
  };
  if ($('ctApply')) $('ctApply').onclick = () => apply(true);
  if ($('ctDisable')) $('ctDisable').onclick = () => apply(false);
  const grid = $('themeGrid');
  if (grid) {
    grid.addEventListener('click', event => {
      const remove = event.target.closest('[data-custom-remove]');
      if (remove) {
        event.preventDefault();
        event.stopPropagation();
        removeCustomThemePreset(remove.dataset.customRemove);
        return;
      }
      const add = event.target.closest('[data-custom-add]');
      if (add) {
        event.preventDefault();
        saveCustomThemePreset($('ctName')?.value || '');
        return;
      }
      const card = event.target.closest('[data-custom-preset]');
      if (card) {
        event.preventDefault();
        applyCustomThemePreset(card.dataset.customPreset);
      }
    });
  }
  if ($('ctTemplate')) $('ctTemplate').onclick = () => {
    if ($('ctCss')) $('ctCss').value = ':root{\n  --accent:#d7a35a;\n  --accent2:#8fb3ff;\n  --bg:#0b1018;\n  --panel:#111927;\n  --panel2:#0f1724;\n}\n\n/* 首页横幅 */\n.my-banner{\n  padding:18px 22px;border:1px solid var(--line);border-radius:12px;\n  background:var(--panel);color:var(--ink);font:600 14px/1.7 var(--sans);\n}';
    if ($('ctHtml')) $('ctHtml').value = '<div class="my-banner">今天想听点什么？<span style="color:var(--muted)">在下面挑一集，或从上次停下的地方继续。</span></div>';
    showToast('模板已填入，点「保存并应用」生效。');
  };
  if ($('ctCopy')) $('ctCopy').onclick = () => {
    const cfg = readCustomTheme();
    const picked = themeStyle(cfg, themeId());
    navigator.clipboard.writeText(JSON.stringify({ css: picked.css, html: picked.html, skeleton: picked.skeletonSpec || null }, null, 2))
      .then(() => showToast('本档配置已复制，可存成 .json 或发给别人。'))
      .catch(() => showToast('复制失败。', 'warn'));
  };
  if ($('ctExport')) $('ctExport').onclick = () => exportCustomTheme();
  if ($('ctImport')) $('ctImport').onclick = () => $('ctImportFile')?.click();
  if ($('ctImportFile')) $('ctImportFile').onchange = () => {
    const input = $('ctImportFile');
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importCustomTheme(String(reader.result || ''), file.name);
      input.value = '';
    };
    reader.onerror = () => showToast('读文件失败。', 'warn');
    reader.readAsText(file);
  };
  if ($('ctReset')) $('ctReset').onclick = () => {
    if (!confirm('恢复默认会清空这段自定义 CSS 和 HTML，以及你自己存的主题卡（默认主题保留），继续？')) return;
    
    const keep = readCustomTheme().presets.filter(item => item.builtin);
    const next = { css: '', html: '', enabled: false, updatedAt: Date.now(), presets: keep, activeId: '' };
    writeCustomTheme(next);
    if ($('ctCss')) $('ctCss').value = '';
    if ($('ctHtml')) $('ctHtml').value = '';
    if ($('ctName')) $('ctName').value = '';
    writeSkeletonFields(null);
    applyCustomTheme(next);
    renderCustomThemeGrid();
    showToast('已恢复默认主题（七套随包主题保留）。');
  };
}

function lockTheme() {
  const el = document.documentElement;
  el.dataset.themeLocked = '1';
  const note = $('themeNote');
  if (note) note.textContent = '内置主题固定为「报纸」；自定义主题只保存在本机，不会同步到桌面。';
  const cfg = readCustomTheme();
  const current = themeId();
  // 旧版本可能选过别的内置主题/随包主题：回到随包主题；自定义主题保持不动。
  if (!lockedThemeAllows(current)) {
    if (current.indexOf('ct-pack-') === 0 && cfg.activeId === current) {
      // 清掉指向内置包的 activeId，避免 applyCustomTheme 继续把它注入回来。
      try { writeCustomTheme({ ...cfg, activeId: '' }); } catch (e) {}
    }
    setTheme(LOCKED_THEME, false);
    // 把旧的内置主题选择归一，避免每次冷启动先闪一下旧配色。
    if (current) { try { localStorage.setItem('myt-theme', LOCKED_THEME); } catch (e) {} }
  } else {
    try { applyCustomTheme(); } catch (e) {}
  }
  try { closeThemePop(); } catch (e) {}
}

async function bootCustomTheme() {
  // 能力表决定这套端有没有主题切换；没水合完就按「有」走，避免桌面被误锁。
  try { await loadPlatformCaps(); } catch (e) {}
  if (themeSwitchOff()) { lockTheme(); return; }
  try { seedDefaultThemePacks(); } catch (e) { console.warn('seed theme packs failed', e); }
  try { renderThemePopPacks(); } catch (e) { console.warn('render theme packs failed', e); }
  
  try {
    const saved = String(localStorage.getItem('myt-theme') || '');
    if (saved.indexOf('ct-pack-') === 0 && themeId() !== saved) {
      const cfg = readCustomTheme();
      if (cfg.presets.some(item => item.id === saved && item.css)) setTheme(saved, false);
    }
  } catch (e) { console.warn('restore theme pack failed', e); }
  try { applyCustomTheme(); } catch (e) { console.warn('apply custom theme failed', e); }
  
  whenIdle(() => { try { applyCustomTheme(); } catch (e) {} });
}
if (typeof queueMicrotask === 'function') queueMicrotask(bootCustomTheme);
else setTimeout(bootCustomTheme, 0);

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootCustomTheme, { once: true });
window.addEventListener('load', bootCustomTheme, { once: true });
setTimeout(bootCustomTheme, 1000);
bindCustomThemeEditor();
function isDegraded() { return document.hidden || !document.hasFocus(); }


function settleAnimations() {
  if (typeof document.getAnimations !== 'function') return;
  document.getAnimations().forEach((a) => {
    try {
      const timing = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming();
      if (!timing || timing.iterations === Infinity || !isFinite(timing.iterations)) return;
      if (a.playState === 'finished' || a.playState === 'idle') return;
      a.finish();
    } catch (e) {}
  });
}

function sync() {
  const idle = isDegraded();
  const wasIdle = document.documentElement.classList.contains('decor-idle');
  document.documentElement.classList.toggle('decor-idle', idle);
  if (idle && !wasIdle) settleAnimations();
}

document.addEventListener('visibilitychange', sync);
window.addEventListener('blur', sync);
window.addEventListener('focus', sync);
sync();


(function motionIntro() {
  const root = document.documentElement;
  root.classList.add('motion-intro');
  setTimeout(() => root.classList.remove('motion-intro'), 1200);
})();


(function bindFoliaQuietChrome() {
  
  const IDLE = 10000;
  let timer = 0;
  let navHover = false;
  let searchHover = false;
  let seenFolia = false;
  const isFolia = () => document.documentElement.dataset.theme === 'ct-pack-folia-poster';
  const sideEl = () => document.querySelector('.sidebar');
  const searchEl = () => document.querySelector('#page-home .ledger-search');
  const inside = (el, e, px, py) => {
    if (!el || !e) return false;
    const r = el.getBoundingClientRect();
    return e.clientX >= r.left - px && e.clientX <= r.right + px
      && e.clientY >= r.top - py && e.clientY <= r.bottom + py;
  };
  const searchFocused = () => {
    const el = searchEl();
    const active = document.activeElement;
    return !!(el && active && el.contains(active) && active.matches(':focus-visible'));
  };
  
  const navFocused = () => {
    const el = sideEl();
    const active = document.activeElement;
    return !!(el && active && el.contains(active) && active.matches(':focus-visible'));
  };
  const railHintEl = () => {
    let el = document.querySelector('.rail-hint');
    if (!el) {
      el = document.createElement('div');
      el.className = 'rail-hint';
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
    }
    return el;
  };
  const setRailHint = (on) => {
    const el = railHintEl();
    if (el.classList.contains('is-on') === !!on) return;
    el.classList.toggle('is-on', !!on);
  };
  // 静置态只落在侧栏和搜索条自己身上。以前挂 body，鼠标每碰一次底栏都要把整棵树
  // （含 144 张海报卡）的样式重算一遍，展开/收起固定要付 100ms 的 long task。
  const navIdle = () => !!sideEl()?.classList.contains('is-idle');
  const showNav = () => { sideEl()?.classList.remove('is-idle'); setRailHint(false); };
  const showSearch = () => searchEl()?.classList.remove('is-idle');
  const clearIdle = () => { showNav(); showSearch(); };
  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    if (!isFolia()) {
      clearIdle();
      navHover = false;
      searchHover = false;
      return;
    }
    timer = setTimeout(() => {
      timer = 0;
      if (!isFolia()) return;
      const collapsed = document.body.classList.contains('nav-collapsed');
      const navQuiet = !navHover && !navFocused() && !collapsed;
      if (navQuiet) sideEl()?.classList.add('is-idle');
      setRailHint(navQuiet && document.body.classList.contains('on-home'));
      if (!searchHover && !searchFocused()) searchEl()?.classList.add('is-idle');
    }, IDLE);
  };
  const onMove = (e) => {
    if (!isFolia()) return;
    
    arm();
    const side = sideEl();
    const search = searchEl();
    const edgeRail = e.clientX <= 8;
    const onSide = inside(side, e, 8, 8);
    const onSearch = inside(search, e, 18, 18);
    const onHome = document.body.classList.contains('on-home');
    const railShown = !navIdle();
    
    const wantRail = edgeRail || (onSide && (!onHome || railShown));
    if (!document.body.classList.contains('nav-collapsed') && wantRail) {
      showNav();
      navHover = true;
      arm();
    } else {
      navHover = false;
    }
    if (onSearch) {
      showSearch();
      searchHover = true;
      arm();
    } else {
      searchHover = false;
    }
  };
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (!isFolia()) return;
    const onHome = document.body.classList.contains('on-home');
    const railHit = e.clientX <= 8 || (inside(sideEl(), e, 8, 8) && (!onHome || !navIdle()));
    
    if (!document.body.classList.contains('nav-collapsed') && railHit) { showNav(); navHover = true; arm(); }
    if (inside(searchEl(), e, 18, 18)) { showSearch(); searchHover = true; arm(); }
  }, true);
  document.addEventListener('focusin', (e) => {
    if (!isFolia()) return;
    if (sideEl()?.contains(e.target)) { showNav(); arm(); }
    if (searchEl()?.contains(e.target)) { showSearch(); arm(); }
  }, true);
  document.addEventListener('keydown', () => {
    if (!isFolia()) return;
    showNav();
    showSearch();
    arm();
  }, true);
  
  const syncTheme = () => {
    if (isFolia()) {
      if (!seenFolia) { seenFolia = true; arm(); }
    } else if (seenFolia) {
      seenFolia = false;
      if (timer) clearTimeout(timer);
      timer = 0;
      navHover = false;
      searchHover = false;
      clearIdle();
    }
  };
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  syncTheme();
})();

/* ---------- color-mix 回退（Android WebView ≤ 110） ----------
   color-mix() 从 Chromium 111 才有；模拟器（MuMu Android 12）跑的是 110，
   CSS 里 28 处半透明/混色会整条失效——收听模式的选中卡因此掉回纯黑描边、
   当前句高亮变全透明。这里在主题变化后把派生色算进 CSS 变量，样式统一取 var()，
   老 WebView 也能拿到正确的颜色；新 WebView 得到同样的值，不改变效果。 */
let mixProbe = null;
let mixCtx;
function mixCanvas() {
  if (mixCtx !== undefined) return mixCtx;
  try { mixCtx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); }
  catch (err) { mixCtx = null; }
  return mixCtx;
}
function cssRgb(value, fallback) {
  const ctx = mixCanvas();
  const text = String(value || '').trim();
  if (!ctx || !text) return fallback;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0)';
  ctx.fillStyle = text;
  ctx.fillRect(0, 0, 1, 1);
  const data = ctx.getImageData(0, 0, 1, 1).data;
  if (!data[3]) return fallback;
  return [data[0], data[1], data[2]];
}
// 自定义属性可能是 var() 链或 color(srgb …)，先落到一个探针的 color 上取计算值。
function themeColor(name, fallback) {
  if (!document.body) return fallback;
  if (!mixProbe) {
    mixProbe = document.createElement('span');
    mixProbe.setAttribute('aria-hidden', 'true');
    mixProbe.style.cssText = 'position:absolute;left:-9999px;top:0;width:0;height:0;pointer-events:none';
    document.body.appendChild(mixProbe);
  }
  mixProbe.style.color = '';
  mixProbe.style.color = 'var(' + name + ')';
  return cssRgb(getComputedStyle(mixProbe).color, fallback);
}
function paintMixVars() {
  const root = document.documentElement;
  const accent = themeColor('--accent', [217, 68, 43]);
  const onSurface = themeColor('--on-surface', [23, 23, 26]);
  const ink = themeColor('--ink', accent);
  const bg = themeColor('--bg', [245, 242, 234]);
  const accentActive = themeColor('--accent-active', accent);
  const danger = themeColor('--danger', [179, 38, 30]);
  const surface1 = themeColor('--surface-1', [255, 255, 255]);
  const surface2 = themeColor('--surface-2', [242, 240, 234]);
  const line = themeColor('--line', [239, 236, 228]);
  const mix = (a, b, weight) => a.map((v, i) => Math.round(v * weight + b[i] * (1 - weight)));
  const put = (name, value) => root.style.setProperty(name, value);
  put('--accent-rgb', accent.join(', '));
  put('--on-surface-rgb', onSurface.join(', '));
  put('--ink-rgb', ink.join(', '));
  put('--bg-rgb', bg.join(', '));
  put('--accent-active-rgb', accentActive.join(', '));
  put('--danger-rgb', danger.join(', '));
  put('--mix-accent-line-42', 'rgb(' + mix(accent, line, .42).join(', ') + ')');
  put('--mix-accent-line-40', 'rgb(' + mix(accent, line, .4).join(', ') + ')');
  put('--mix-accent-surface1-6', 'rgb(' + mix(accent, surface1, .06).join(', ') + ')');
  put('--mix-on-surface-surface2-6', 'rgb(' + mix(onSurface, surface2, .06).join(', ') + ')');
  put('--mix-danger-surface1-14', 'rgb(' + mix(danger, surface1, .14).join(', ') + ')');
  put('--mix-danger-line-34', 'rgb(' + mix(danger, line, .34).join(', ') + ')');
}
if (document.body) paintMixVars();
else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintMixVars, { once: true });
// 主题、主题包、深浅色都会改这些令牌，属性一变就重算一帧。
new MutationObserver(() => requestAnimationFrame(paintMixVars))
  .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-theme-pack', 'data-scheme', 'data-ui'] });
if (typeof matchMedia === 'function') {
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintMixVars); } catch (err) {}
}

export {
  CUSTOM_THEME_KEY, LIGHT_THEMES, REMOVED_THEME_FALLBACK, applyCustomTheme, applyCustomThemePreset,
  bindCustomThemeEditor, customPreviewColor, customThemeActiveName, exportCustomTheme, importCustomTheme, isDegraded,
  lastDark, lastLight, newCustomPresetId, normalizeCustomTheme, readCustomTheme,
  renderCustomThemeGrid, sanitizeCustomHtml, saveCustomThemePreset, seedDefaultThemePacks,
  setTheme, sync, syncCustomThemeEditor, themeBase, themeBtns, themeId, themeIsLight, themePacks,
  themeSkeleton, writeCustomTheme,
  SKELETON_REGIONS, SKELETON_IDS, normalizePresetSkeleton, presetSkeletonSignature, currentSkeletonSignature,
};
registerLayer('13-theme', {
  sync, isDegraded, CUSTOM_THEME_KEY, LIGHT_THEMES, REMOVED_THEME_FALLBACK,
  normalizeCustomTheme, readCustomTheme, writeCustomTheme, sanitizeCustomHtml,
  customPreviewColor, customThemeActiveName, newCustomPresetId,
  setTheme, applyCustomTheme, applyCustomThemePreset, renderCustomThemeGrid,
  syncCustomThemeEditor, bindCustomThemeEditor, seedDefaultThemePacks,
  importCustomTheme, exportCustomTheme, saveCustomThemePreset, themeBtns,
  themeId, themeBase, themeIsLight, themeSkeleton, themePacks,
  SKELETON_REGIONS, SKELETON_IDS, normalizePresetSkeleton, presetSkeletonSignature, currentSkeletonSignature,
});



