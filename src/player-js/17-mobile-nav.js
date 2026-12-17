// 导航组件层：底栏（可配置 4 槽 + 固定「更多」）、底部 sheet、设置页的底栏配置。
//
// 为什么单开一层：原来导航散在三处——底栏是骨架里的静态 5 个 button、次级目的地藏在
// 桌面侧栏 aside 里、手机靠 body.mobile-more 把一个 320px 宽的抽屉从左滑出来。
// 那套在手机上等于把桌面导航硬塞进窄屏，分组也读不出来（20 项一样紧）。
// 现在收敛成一份 NAV_DESTS 描述，底栏和 sheet 都由它渲染，顺序/可见性只由配置决定。
import { $ } from './00-runtime.js';
import { esc, showToast } from './01-theme-reader-shell.js';
import { layerObject, lazyFn, registerLayer } from './00-layers.js';
import { cssDurationMs, detentAfter, fingerVelocity, motionSpringStop, motionTranslateSpring } from './19-motion-physics.js';

const BOTTOM_KEY = 'myt-bottom-nav';
// 底栏固定五项（2026-12 重构）：一级页就是这五个，不再允许用户改槽位。
// 其余目的地仍然可达：我的页「全部功能」打开 sheet，或者走设置/详情页。
const BOTTOM_DEFAULT = ['home', 'library', 'radio', 'discover', 'me'];
const BOTTOM_SLOTS = BOTTOM_DEFAULT.length;

const moduleOn = lazyFn('05-transport-transcript-nav', 'moduleOn');
const moduleRoutes = layerObject('05-transport-transcript-nav', 'MODULE_ROUTES');

// 目的地描述：id 必须同时是 route 名（data-route 由 10 的全局委派处理）。
const NAV_DESTS = [
  { id: 'home', label: '首页', icon: 'i-home' },
  { id: 'library', label: '播客', icon: 'i-library' },
  { id: 'discover', label: '发现', icon: 'i-spark' },
  { id: 'radio', label: '电台', icon: 'i-radio' },
  { id: 'me', label: '我的', icon: 'i-user' },
  { id: 'search', label: '搜索', icon: 'i-search' },
  { id: 'inbox', label: '收件箱', icon: 'i-inbox' },
  { id: 'queue', label: '队列', icon: 'i-queue' },
  { id: 'history', label: '历史', icon: 'i-history' },
  { id: 'favorites', label: '收藏', icon: 'i-star' },
  { id: 'bookmarks', label: '书签', icon: 'i-bookmark' },
  { id: 'notes', label: '笔记', icon: 'i-note' },
  { id: 'stats', label: '统计', icon: 'i-chart' },
  { id: 'local', label: '本地文件', icon: 'i-folder' },
  { id: 'downloads', label: '下载', icon: 'i-download' },
  { id: 'listening', label: '收听模式', icon: 'i-headphones' },
  { id: 'settings', label: '设置', icon: 'i-settings' },
];

// sheet 里除插件外的分组
const SHEET_GROUPS = [
  { title: '收听', ids: ['inbox', 'queue', 'history', 'favorites', 'bookmarks', 'notes', 'stats'] },
  { title: '资料与工具', ids: ['radio', 'local', 'downloads', 'listening', 'settings'] },
];

function navDest(id) {
  for (const dest of NAV_DESTS) if (dest.id === id) return dest;
  return null;
}

function destAllowed(id) {
  const moduleKey = moduleRoutes[id];
  if (!moduleKey) return true;
  try { return moduleOn(moduleKey) !== false; } catch (err) { return true; }
}

function navIcon(dest) {
  return '<span aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#' + dest.icon + '"/></svg></span>';
}

/* ---------- 底栏（固定五项） ---------- */

function bottomSlotIds() {
  // 旧版本存过自定义槽位，这里不再读：配置作废，顺序按产品定义走。
  return BOTTOM_DEFAULT.filter(id => navDest(id));
}

function saveBottomSlots() {}
function resetBottomSlots() {
  try { localStorage.removeItem(BOTTOM_KEY); } catch (err) {}
  renderBottomNav();
}

function renderBottomNav() {
  const nav = $('mobileNav');
  if (!nav) return;
  const ids = bottomSlotIds().filter(destAllowed);
  const html = ids.map(id => {
    const dest = navDest(id);
    return '<button data-route="' + dest.id + '" aria-label="' + esc(dest.label) + '">' +
      navIcon(dest) + '<em>' + esc(dest.label) + '</em>' +
      (dest.id === 'home' ? '<span class="nav-badge" id="navHomeBadge" hidden></span>' : '') +
      '</button>';
  }).join('');
  nav.innerHTML = html;
  syncMoreActive();
}

/* 二级页没有自己的底栏项，靠顶栏标题显示位置；底栏只在一级页高亮。 */
function currentRouteName() {
  return String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'home';
}

function syncMoreActive() {
  const nav = $('mobileNav');
  if (!nav) return;
  const page = currentRouteName();
  // 设置页自己不需要「设置」入口：同页重复，且点它没有任何反馈。
  const settingsBtn = $('settingsTopBtn');
  if (settingsBtn) settingsBtn.style.display = page === 'settings' ? 'none' : '';
  nav.querySelectorAll('button[data-route]').forEach(btn => {
    const on = btn.dataset.route === page;
    btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

/* ---------- 底部 sheet ---------- */

function sheetRow(dest) {
  return '<button data-route="' + dest.id + '">' +
    '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#' + dest.icon + '"/></svg>' +
    esc(dest.label) + '</button>';
}

function sheetHTML() {
  /* 高频设置（速度 / 主题 / 下载）在「更多」面板顶部给一排直达：
     原来改一次要「顶栏设置 → 设置页 → 芯片 → 开关」四步，现在两步。
     不把它们塞进底栏槽位——底栏是目的地，不是设置开关。 */
  const quick =
    '<div class="msheet-quick">' +
      '<button type="button" data-quick="speed">播放速度</button>' +
      '<button type="button" data-quick="theme">主题</button>' +
      '<button type="button" data-quick="downloads">下载</button>' +
    '</div>';
  const groups = SHEET_GROUPS.map(group => {
    const rows = group.ids.map(navDest).filter(dest => dest && destAllowed(dest.id)).map(sheetRow).join('');
    if (!rows) return '';
    return '<div class="msheet-group"><div class="msheet-gtitle">' + esc(group.title) + '</div>' +
      '<nav class="nav">' + rows + '</nav></div>';
  }).join('');
  const pluginNav = $('pluginNav');
  const pluginRows = pluginNav && pluginNav.children.length
    ? Array.from(pluginNav.children).map(node => node.outerHTML).join('')
    : '';
  return quick + groups +
    (pluginRows
      ? '<div class="msheet-group"><div class="msheet-gtitle">插件</div><nav class="nav">' + pluginRows + '</nav></div>'
      : '') +
    '<div class="msheet-group"><button class="msheet-add" type="button" data-action="add-feed">＋ 添加 RSS</button></div>';
}

function ensureSheet() {
  let el = $('msheet');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'msheet';
  el.className = 'msheet';
  el.hidden = true;
  el.innerHTML =
    '<div class="msheet-scrim" data-msheet-close></div>' +
    '<div class="msheet-panel" role="dialog" aria-modal="true" aria-labelledby="msheetTitle">' +
      '<div class="msheet-handle" aria-hidden="true"></div>' +
      '<div class="msheet-head"><h2 id="msheetTitle">全部功能</h2>' +
      '<button class="msheet-close" type="button" data-msheet-close aria-label="关闭">✕</button></div>' +
      '<div class="msheet-body" id="msheetBody"></div>' +
    '</div>';
  document.body.appendChild(el);
  const panel = el.querySelector('.msheet-panel');
  el.addEventListener('click', event => {
    if (event.target.closest('[data-msheet-close]')) { closeMoreSheet(); return; }
    const quick = event.target.closest('[data-quick]');
    if (quick) { openQuickSetting(quick.dataset.quick); closeMoreSheet(); return; }
    if (event.target.closest('[data-route],[data-action],[data-plugin-page]')) closeMoreSheet();
  });
  bindSheetDrag(panel, el.querySelector('.msheet-handle'));
  return el;
}

// 只有顶部抓手可拖：面板正文要能正常上下滚动。
// 位移走 CSS 的 translate（样式表只过渡 transform），松手交给 19-motion-physics 的弹簧。
// 三档（2026-12）：全开 / 半开 / 只露标题，档位由 19 的 detentAfter 纯函数判定，
// 这里只负责量高度和搬运 translate；往下一甩仍然直接关（和系统 bottom sheet 一致）。
const SHEET_DETENTS = [0, 0.34, 0.62];

function sheetDetentHeights(panel) {
  const h = panel.getBoundingClientRect().height || 0;
  return SHEET_DETENTS.map(ratio => Math.round(h * ratio));
}

function bindSheetDrag(panel, handle) {
  let startY = 0;
  let dy = 0;
  let active = false;
  let samples = [];
  const track = event => {
    samples.push({ y: event.clientY, t: event.timeStamp || Date.now() });
    if (samples.length > 12) samples.shift();
  };
  handle.addEventListener('pointerdown', event => {
    active = true;
    startY = event.clientY;
    dy = 0;
    samples = [];
    track(event);
    motionSpringStop(panel);
    panel.classList.add('dragging');
    if (handle.setPointerCapture) { try { handle.setPointerCapture(event.pointerId); } catch (e) {} }
  });
  handle.addEventListener('pointermove', event => {
    if (!active) return;
    // 当前档位的偏移 + 这次拖的距离 = 面板的实际位置；别让面板被拖到屏幕之外。
    const base = sheetDetentHeights(panel)[Number(panel.dataset.detent) || 0] || 0;
    dy = Math.max(-base, event.clientY - startY);
    track(event);
    panel.classList.add('dragging');
    panel.style.translate = '0 ' + (base + dy) + 'px';
  });
  const settle = () => {
    if (!active) return;
    active = false;
    panel.classList.remove('dragging');
    panel.style.transform = '';
    const velocity = fingerVelocity(samples);
    const heights = sheetDetentHeights(panel);
    const from = Number(panel.dataset.detent) || 0;
    const verdict = detentAfter({ detent: from, dy, velocity, heights });
    if (verdict.close) {
      // 关闭仍走原来那条路径（transform 回 102%），translate 留着一起滑出去，
      // hidden 之后再清，避免面板在收起途中被弹回一截。
      closeMoreSheet();
      return;
    }
    panel.dataset.detent = String(verdict.detent);
    const to = heights[verdict.detent] || 0;
    motionTranslateSpring(panel, { from: dy, to, velocity });
  };
  handle.addEventListener('pointerup', settle);
  handle.addEventListener('pointercancel', () => {
    if (!active) return;
    active = false;
    panel.classList.remove('dragging');
    panel.style.transform = '';
    const to = sheetDetentHeights(panel)[Number(panel.dataset.detent) || 0] || 0;
    motionTranslateSpring(panel, { from: dy, to });
  });
}

function openMoreSheet() {
  const el = ensureSheet();
  const body = el.querySelector('#msheetBody');
  if (body) body.innerHTML = sheetHTML();
  el.hidden = false;
  // 面板本身不滚，滚的是里面的 body；上次停在插件组的话再打开会从中间开始，先归零。
  const panel = el.querySelector('.msheet-panel');
  if (panel) {
    panel.scrollTop = 0;
    motionSpringStop(panel);
    // 上次是甩下去的，translate 还留在旧位移上；不清就会一打开就是半开状态。
    panel.style.translate = '';
    panel.dataset.detent = '0';
  }
  if (body) body.scrollTop = 0;
  requestAnimationFrame(() => {
    document.body.classList.add('msheet-open');
    el.querySelector('[data-mobile-more]')?.setAttribute('aria-expanded', 'true');
    const more = $('mobileMoreBtn');
    if (more) more.setAttribute('aria-expanded', 'true');
  });
}

function closeMoreSheet() {
  const el = $('msheet');
  if (!el || el.hidden) return;
  document.body.classList.remove('msheet-open');
  const more = $('mobileMoreBtn');
  if (more) more.setAttribute('aria-expanded', 'false');
  const panel = el.querySelector('.msheet-panel');
  if (!panel) { el.hidden = true; return; }
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    panel.removeEventListener('transitionend', onEnd);
    clearTimeout(timer);
    if (document.body.classList.contains('msheet-open')) return;
    el.hidden = true;
    motionSpringStop(panel);
    panel.style.translate = '';
  };
  // 收起靠 .msheet-panel 的 transform 过渡，事件到了就收尾；拿不到事件按 --dur-2 兜底，
  // 不再写死 320 —— 那个数字只是以前拍的 300 + 20，token 一改就失配。
  const onEnd = event => {
    if (event.target === panel && event.propertyName === 'transform') finish();
  };
  panel.addEventListener('transitionend', onEnd);
  const timer = setTimeout(finish, cssDurationMs('--dur-2', 300, panel) + 80);
}

/* ---------- 设置页：底栏说明（固定五项，不再可配） ---------- */

function renderNavSlots() {
  const box = $('navSlotList');
  if (!box) return;
  box.innerHTML = '<p class="smalltext nav-slot-fixed">手机底栏固定五项：首页 / 播客 / 电台 / 发现 / 我的。' +
    '其他页面从「我的 → 全部功能」进入。</p>';
}

function bindNavSlots() {
  const reset = $('navSlotsReset');
  if (reset) reset.hidden = true;
}

/* ---------- 设置页：手机一次只显示一组（顶部芯片就是切换器） ----------
   12 个分组全摊在一页里要滚很久；芯片因此从"锚点跳转"升级成真正的标签页，
   同一时刻只有 .settings-pane.active 可见，其余由 CSS 隐藏。
   切换沿用桌面那套 openSettingsPane：点隐藏的 #settingsMenu 按钮即可，
   连插件里「字幕与阅读设置」这种深链也会被同一条路径激活。 */

const SETTINGS_PANE_NAMES = {
  play: '播放设置', modules: '模块开关', nav: '底栏', sidebar: '侧边栏', study: 'AI 接口',
  models: '模型管理', plugins: '插件', reader: '文字稿与字幕', theme: '外观与主题',
  auto: '订阅自动化', rss: 'RSS 与订阅', data: '数据管理', about: '关于',
};
/* 一级列表每行右侧那行灰字：回答「点进去能干什么」，不是重复分组名。 */
const SETTINGS_PANE_SUMMARY = {
  play: '速度 · 连播 · 睡眠 · 跳过片头',
  modules: '逐项开关页面与功能',
  nav: '底栏五项与侧栏入口',
  sidebar: '侧栏分组与显示顺序',
  study: '模型接口、密钥与缓存',
  models: '本地 ASR / 翻译模型',
  plugins: '内置插件与第三方插件',
  reader: '字号 · 行距 · 双语 · 翻译',
  theme: '主题、壁纸与强调色',
  auto: '定时刷新与收件箱',
  rss: '订阅管理、OPML 进出、代理',
  data: '导出、导入、清除本地数据',
  about: '版本与项目信息',
};


let settingsPaneObserver = null;

function paneKeyOf(pane) {
  return String(pane && pane.id || '').replace(/^pane-/, '');
}

function syncSettingsChips(page, key) {
  if (!page) return;
  const active = key || paneKeyOf(page.querySelector('.settings-pane.active'));
  page.querySelectorAll('[data-settings-anchor]').forEach(chip => {
    const on = chip.dataset.settingsAnchor === active;
    chip.classList.toggle('active', on);
    chip.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

function ensureActivePane(page) {
  if (page.querySelector('.settings-pane.active')) return;
  const first = page.querySelector('.settings-pane');
  if (!first) return;
  first.classList.add('active');
  const menu = $('settingsMenu');
  const key = paneKeyOf(first);
  if (menu) menu.querySelectorAll('[data-pane]').forEach(btn => btn.classList.toggle('active', btn.dataset.pane === key));
}

/* 「更多」面板顶部的快捷入口：下载直接路由，速度/主题落到对应设置分组。
   设置页可能是刚切过去、还没渲染完，所以最多重试几次等 #page-settings 出现，
   而不是写死一个 100ms 的等待。 */
function openQuickSetting(kind) {
  if (kind === 'downloads') { location.hash = '#/downloads'; return; }
  const key = kind === 'theme' ? 'theme' : 'play';
  const apply = attempt => {
    const page = $('page-settings');
    if (page) { switchSettingsPane(page, key); return; }
    if (attempt < 6) setTimeout(() => apply(attempt + 1), 80);
  };
  if (location.hash !== '#/settings') location.hash = '#/settings';
  apply(0);
}

function switchSettingsPane(page, key) {  /* 先把芯片状态摆好再切组：openSettingsPane 里会挂插件设置面板，插件没就位时它可能抛错，
     抛在这一步之后芯片就停在上一组了。分组名本身还写在面板顶部（.settings-gtitle），
     芯片条横向可滑，所以不强行把它滚到中间（WebView2 上横向赋值会被切组重排冲掉）。 */
  syncSettingsChips(page, key);
  const menu = $('settingsMenu');
  const btn = menu && menu.querySelector('[data-pane="' + key + '"]');
  if (btn) {
    try { btn.click(); } catch (err) {
      page.querySelectorAll('.settings-pane').forEach(pane => pane.classList.toggle('active', pane.id === 'pane-' + key));
    }
  } else {
    page.querySelectorAll('.settings-pane').forEach(pane => pane.classList.toggle('active', pane.id === 'pane-' + key));
  }
  syncSettingsChips(page);
  centerActiveChip(page, key);
  setSettingsMode(page, key);
  /* 只把页面自身的滚动容器顶到开头。早先这里用 page.scrollIntoView({block:'start'})，
     它会把所有能滚的祖先都滚一遍：挂载容器（.app 的父元素）overflow:hidden 但程序化可滚，
     底栏药丸在流里把它撑到 2114px，于是 scrollIntoView 把挂载容器滚了 80px —— 正好是一个顶栏的高度，
     整个外壳被顶上去，切完分组顶栏消失（模拟器实测 .app rect.top 从 0 变 -80）。
     真机同主题没复现是因为那边挂载容器没内容溢出、滚不动，但这属于「碰巧安全」，这里一并压掉。
     instant 是关键：smooth 会在复位之后继续跑动画，又把挂载容器滚回去。 */
  if (page.scrollIntoView) {
    try { page.scrollIntoView({ block: 'start', behavior: 'instant' }); }
    catch (err) { page.scrollIntoView({ block: 'start' }); }
    const mount = document.querySelector('.app') && document.querySelector('.app').parentElement;
    if (mount && mount.scrollTop) mount.scrollTop = 0;
    try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
    catch (err) { window.scrollTo(0, 0); }
  }
}

/* 芯片条横向滚动：切组会重排面板，切完那一拍设 scrollLeft 会被布局改写回 0，
   所以在下一帧和稍后再各摆一次（幂等，不带动画）。 */
function centerActiveChip(page, key) {
  const place = () => {
    const anchors = page.querySelector('.settings-anchors');
    const chip = page.querySelector('[data-settings-anchor="' + key + '"]');
    if (!anchors || !chip) return;
    const scrollable = anchors.scrollWidth > anchors.clientWidth + 1;
    anchors.classList.toggle('is-scroll', scrollable);
    if (!scrollable) return;
    anchors.scrollLeft = Math.max(0, chip.offsetLeft - (anchors.clientWidth - chip.offsetWidth) / 2);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(place);
  setTimeout(place, 260);
}

function observeSettingsPanes(page) {
  const menu = $('settingsMenu');
  if (!menu || settingsPaneObserver) return;
  if (typeof MutationObserver !== 'function') return;
  settingsPaneObserver = new MutationObserver(() => syncSettingsChips(page));
  settingsPaneObserver.observe(menu, { subtree: true, attributes: true, attributeFilter: ['class'] });
}

function paintSettingsMobile() {
  const page = $('page-settings');
  if (!page) return;
  const panes = Array.from(page.querySelectorAll('.settings-pane'));
  if (!panes.length) return;
  panes.forEach(pane => {
    if (pane.querySelector(':scope > .settings-gtitle')) return;
    const key = pane.id.replace(/^pane-/, '');
    const name = SETTINGS_PANE_NAMES[key];
    if (!name) return;
    if (pane.querySelector(':scope > .section-title')) return;
    const title = document.createElement('div');
    title.className = 'settings-gtitle';
    title.textContent = name;
    pane.prepend(title);
  });
  let anchors = page.querySelector('.settings-anchors');
  if (!anchors) {
    anchors = document.createElement('div');
    anchors.className = 'settings-anchors';
    anchors.setAttribute('role', 'tablist');
    anchors.innerHTML = panes.map(pane => {
      const key = paneKeyOf(pane);
      return '<button type="button" role="tab" aria-selected="false" data-settings-anchor="' + key + '">' +
        '<b>' + esc(SETTINGS_PANE_NAMES[key] || key) + '</b>' +
        '<small>' + esc(SETTINGS_PANE_SUMMARY[key] || '') + '</small>' +
        '<i aria-hidden="true">›</i></button>';
    }).join('');
    const layout = page.querySelector('.settings-layout');
    if (layout) layout.parentNode.insertBefore(anchors, layout);
    else page.appendChild(anchors);
    anchors.onclick = event => {
      const chip = event.target.closest('[data-settings-anchor]');
      if (!chip) return;
      // 一级列表点进去 → 二级页：列表收起、面板单独显示、顶部留返回条。
      switchSettingsPane(page, chip.dataset.settingsAnchor);
      setSettingsMode(page, chip.dataset.settingsAnchor);
    };
  }
  ensureSettingsBack(page);
  // 每次重新进入设置页都先回到一级列表；从主题入口/插件深链进来的分组由
  // switchSettingsPane 在这之后自己打开。
  // 例外：用户已经在某个分组里（data-mt-pane 有值）时重绘（改主题、改速度会触发
  // myt:settings），不能把他弹回列表——保留当前分组。
  setSettingsMode(page, page.dataset.mtPane || '');
  ensureActivePane(page);
  syncSettingsChips(page);
  observeSettingsPanes(page);
}

/* ---------- 设置两级：列表 ↔ 分组 ----------
   手机设置从「芯片标签页」改成「一级列表 + 二级页」：一屏就是 13 个分组，
   点一行进去看内容，返回条把用户送回列表；系统返回键也走同一层。 */
function ensureSettingsBack(page) {
  let bar = page.querySelector('.settings-backbar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'settings-backbar';
    bar.hidden = true;
    bar.innerHTML = '<button type="button" data-settings-back aria-label="返回设置列表">‹ 返回设置列表</button>';
    const layout = page.querySelector('.settings-layout');
    if (layout && layout.parentNode) layout.parentNode.insertBefore(bar, layout);
    else page.appendChild(bar);
    /* 整条都能点：按钮是 inline-flex（只有文字那么宽），真机上点条带右侧空白
       （实测 (180,111) 命中 .settings-backbar 而不是里面的 button）完全没反应，
       用户以为「返回设置列表」是死键。 */
    bar.onclick = () => setSettingsMode(page, '');
  }
  return bar;
}

function setSettingsMode(page, key) {
  if (!page) return;
  // 桌面那边会把「文字稿/AI/模型」在没有字幕插件时改落到「插件」分组；
  // 手机列表要跟着显示真正打开的那一组，否则点哪都是插件页、返回条却写着别的名字。
  const actual = key ? (paneKeyOf(page.querySelector('.settings-pane.active')) || key) : '';
  if (actual) page.dataset.mtPane = String(actual);
  else delete page.dataset.mtPane;
  const bar = page.querySelector('.settings-backbar');
  if (bar) bar.hidden = !actual;
  const list = page.querySelector('.settings-anchors');
  if (list) list.hidden = !!actual;
  // 二级页里顶部不再重复分组名（返回条已说明「在哪、怎么退」）
  page.querySelectorAll('.settings-pane').forEach(pane => {
    const t = pane.querySelector(':scope > .settings-gtitle');
    if (t) t.hidden = !!actual;
  });
  if (actual) {
    try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (err) { window.scrollTo(0, 0); }
    try { page.scrollIntoView({ block: 'start', behavior: 'instant' }); } catch (err) {}
  }
  /* 21 的水芯片条与图标行在这里接管：17 只管「哪一组是活」，视觉归移动壳。 */
  try { document.dispatchEvent(new CustomEvent('myt:settings-mode', { detail: { key: actual || '' } })); } catch (err) {}
}

/* 同一页再次进入（比如从首页主题入口）时回到列表态；深链点开的具体分组由
   switchSettingsPane 自己设置 data-mt-pane，所以这里只处理没有目标分组的情况。 */
function resetSettingsMode() {
  const page = $('page-settings');
  if (!page) return;
  ensureSettingsBack(page);
  if (!page.dataset.mtPane) setSettingsMode(page, '');
}

/* ---------- 安卓系统返回键 ---------- */

/* Kotlin 侧（MainActivity.onBackPressedDispatcher）把按键交给 window.__mtAndroidBack()，
   只有页面返回 false 才真的退出应用。所以这里必须把「一层一层的后退」自己走完。

   顺序按用户预期排：先收弹层（sheet / 抽屉 / 详情 / 词卡 / 查找条 / 主题弹层 / 更多面板），
   再是播放页退回来源页，最后是普通路由后退；栈空了才让 Kotlin 退应用。
   以前按返回在任何页面都是直接杀进程，播客库→节目→单集进三层后按返回等于清空浏览位置。 */
const OVERLAY_IDS = ['dockSheet', 'drawer', 'details', 'typeSheet', 'chapterSheet', 'studySheet',
  'wordPanel', 'findBar', 'selTools', 'themePop', 'coverStage', 'clipNowPop'];
/* 阅读页的剧集栏 / 笔记栏不是独立元素，靠 body 上的 reader-*-open 开合（09 setRailOpen），
   不在这里收掉的话，按返回会带着整条侧栏退页，回来还在。 */
const RAIL_NAMES = ['series', 'notes'];

function openRails() {
  return RAIL_NAMES.filter(name => document.body.classList.contains('reader-' + name + '-open'));
}

function overlayOpen() {
  const ids = OVERLAY_IDS.filter(id => {
    const el = $(id);
    if (!el) return false;
    if (el.tagName === 'DIALOG') return !!el.open;
    if (el.hidden) return false;
    return el.classList.contains('on') || el.classList.contains('active');
  });
  if ($('msheet') && !$('msheet').hidden) ids.push('msheet');
  return ids;
}

function closeTopOverlay() {
  /* cover-tint 的底栏长按菜单也是一层（position:fixed 的 popover，只在主题包里存在）。
     返回键 / Esc 必须先收它，不能因为 overlayOpen 里没有它就一路退到上一页。 */
  const ctMenu = document.getElementById('mtCtMenu');
  if (ctMenu && !ctMenu.hidden) {
    const ct = window.__mtCoverTint;
    if (ct && typeof ct.closeDockMenu === 'function') { ct.closeDockMenu(); return true; }
  }
  /* 手机壳自己画的浮层（分享 / 睡眠 / 榜单 / 台详情 / 直播 / 笔记 / 添加电台）
     都不在 OVERLAY_IDS 里：以前按返回会退页，浮层还留在 body 上。
     21 的 mtCloseTopSheet 按原型顺序一次收一层。 */
  if (lazyCloseShellSheet() === true) return true;
  const ids = overlayOpen();
  if (!ids.length) {
    const rails = openRails();
    if (!rails.length) return false;
    lazySetRailOpen(rails[0], false);
    return true;
  }
  // 一次只收一层：用户连按返回时才逐层退，不会一次清光。
  const id = ids[ids.length - 1];
  try {
    if (id === 'msheet') { closeMoreSheet(); return true; }
    if (id === 'themePop') { lazyCloseThemePop(); return true; }
    if (id === 'chapterSheet') { lazyToggleChapterSheet(false); return true; }
    if (id === 'studySheet') { lazyCloseStudySheet(); return true; }
    if (id === 'wordPanel') { lazyCloseWordPanel(); return true; }
    if (id === 'findBar') { lazyCloseFind(); return true; }
    if (id === 'selTools') { lazyHideSelTools(); return true; }
    if (id === 'coverStage') { const stage = $('coverStage'); if (stage && stage.open) stage.close(); return true; }
    if (id === 'clipNowPop') { lazyMotionLeave($('clipNowPop')); return true; }
    // dockSheet / drawer / details / typeSheet 有一组现成的关门函数
    if (id === 'typeSheet') { lazyCloseTypeSheet(false); return true; }
    lazyCloseOverlays(false);
    return true;
  } catch (err) { return false; }
}

/* 路由后退：自己记一层栈，不靠 history.length。
   仓库是 hash 路由，history.back() 在 Tauri 首帧可能退到 about:blank；而且「有没有上一页」
   history.length 在应用内不可靠。这里只记「页面级」跳转，设置页切分组不算。 */
const backStack = [];
let backSeenHash = location.hash || '#/home';
let backSuppress = 0;
function recordBackEntry() {
  const now = location.hash || '#/home';
  if (now === backSeenHash) return;
  if (backSuppress > 0) { backSuppress -= 1; backSeenHash = now; return; }
  const prev = backSeenHash;
  backSeenHash = now;
  if (!prev || prev === now) return;
  if (backStack[backStack.length - 1] !== prev) backStack.push(prev);
  if (backStack.length > 24) backStack.shift();
}
function goBackRoute() {
  const prev = backStack.pop();
  if (!prev || prev === location.hash) return false;
  backSuppress += 1;
  backSeenHash = location.hash;
  location.hash = prev;
  return true;
}

/** 返回键总入口：返回 true 表示「页面处理了」，false 才让系统退应用。 */
function handleAndroidBack() {
  try {
    // 阅读层是叠在播放页之上的模态层，不进路由（hash 仍是 #/player/…）。
    // 以前返回键只看 player-open，阅读层原样留着 → 按一下「什么都没发生」，看着像卡死。
    if (document.body.classList.contains('reader-open')) {
      lazySetReaderMode?.(false);
      return true;
    }
    // 设置二级页：先退回一级列表，再谈退页面。
    const settingsPage = $('page-settings');
    if (settingsPage && settingsPage.dataset.mtPane) { setSettingsMode(settingsPage, ''); return true; }
    if (closeTopOverlay()) return true;
    // 播放页（body.player-open）先退出到上一页，音频继续在底栏走。
    if (document.body.classList.contains('player-open')) {
      if (!goBackRoute()) location.hash = '#/home';
      return true;
    }
    return goBackRoute();
  } catch (err) {
    // 这里的异常不能传出去：Kotlin 只认 "true"，false 会直接退应用。
    // 宁可这次返回键被吞掉，也不能因为页面脚本的问题把进程杀掉。
    try { console.warn('[back] 返回键处理异常', err); } catch (e) {}
    return true;
  }
}

// 弹层关闭函数都住在别的层，走 lazyFn 取，避免 17 反向 import 05/10。
const lazyCloseOverlays = lazyFn('01-theme-reader-shell', 'closeOverlays');
const lazyCloseTypeSheet = lazyFn('01-theme-reader-shell', 'closeTypeSheet');
const lazyToggleChapterSheet = lazyFn('05-transport-transcript-nav', 'toggleChapterSheet');
const lazyCloseStudySheet = lazyFn('08-study-ai', 'closeStudySheet');
const lazyCloseWordPanel = lazyFn('05-transport-transcript-nav', 'closeWordPanel');
const lazyCloseFind = lazyFn('05-transport-transcript-nav', 'closeFind');
const lazyHideSelTools = lazyFn('05-transport-transcript-nav', 'hideSelTools');
const lazyCloseThemePop = lazyFn('10-desktop-bridge-tail', 'closeThemePop');
const lazyMotionLeave = lazyFn('11-motion', 'motionLeave');
const lazySetRailOpen = lazyFn('09-player-integration', 'setRailOpen');
const lazySetReaderMode = lazyFn('21-mobile-shell', 'mtSetReaderMode');
const lazyCloseShellSheet = lazyFn('21-mobile-shell', 'mtCloseTopSheet');

/* ---------- 挂载 ---------- */

/* 外壳挂载容器一次都不该滚。它是 overflow:hidden 的「假视口」，可程序的 scrollIntoView /
   scrollTo 在 overflow:hidden 上照样生效：主题包把底栏药丸摆成流内元素后内容溢出到 2114px，
   任意一处 scrollIntoView（切设置分组、电台条居中……）都能把它顶掉一个顶栏的高度，
   表现就是顶栏连同标题一起消失（模拟器实测 .app rect.top 0 → -80）。
   这里钉死：谁滚就立刻归零，代价只有一次赋值。 */
function lockShellScroll() {
  const mount = $('shellMount');
  if (!mount) return;
  const clamp = () => {
    if (mount.scrollTop) mount.scrollTop = 0;
    if (mount.scrollLeft) mount.scrollLeft = 0;
  };
  clamp();
  mount.addEventListener('scroll', clamp, { passive: true });
  window.addEventListener('resize', clamp);
}

function initMobileNav() {
  const boot = () => {
    lockShellScroll();
    renderBottomNav();
    renderNavSlots();
    bindNavSlots();
    paintSettingsMobile();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot, { once: true });
  document.addEventListener('myt:settings', () => { renderNavSlots(); bindNavSlots(); paintSettingsMobile(); });
  document.addEventListener('myt:open-sheet', () => openMoreSheet());
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    /* 键盘用户：Esc 与安卓返回同一套「先收最上层浮层」，不因为没这条路就退页。 */
    closeTopOverlay();
  });
  // 外接键盘（平板/安卓盒子）：第一次按键给一次映射提示，之后不再打扰。
  let keyHinted = false;
  try { keyHinted = sessionStorage.getItem('myt-key-hint') === '1'; } catch (e) {}
  document.addEventListener('keydown', event => {
    if (keyHinted) return;
    if (event.target && event.target.closest && event.target.closest('input, textarea, [contenteditable="true"]')) return;
    const codes = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyJ', 'KeyK', 'KeyM', 'Slash'];
    // 安卓外接键盘/系统注入的按键可能没有 code，用 key 兜一层。
    const keys = [' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'j', 'J', 'k', 'K', 'm', 'M', '/'];
    if (!codes.includes(event.code) && !keys.includes(event.key)) return;
    keyHinted = true;
    try { sessionStorage.setItem('myt-key-hint', '1'); } catch (e) {}
    showToast('⌨ 空格 播放/暂停 · ←→ −15/+30s · ↑↓ 逐句 · M 静音 · / 搜本集', 7000);
  });
  // applyRoute 先跑、这里补一刀：让「更多」在二级页亮起来。
  window.addEventListener('hashchange', () => setTimeout(syncMoreActive, 0));
  // 返回键：Kotlin 侧 evaluateJavascript 调 window.__mtAndroidBack()，
  // 只有它返回 false（没有可退的层了）系统才真的退应用。
  window.__mtAndroidBack = handleAndroidBack;
  // hashchange 只在 window 上派发、不冒泡到 document，这里必须挂 window。
  window.addEventListener('hashchange', recordBackEntry);
  // 手机顶栏那颗「侧栏」图标原来拉开桌面抽屉，现在同样开 sheet。
  const railBtn = $('sidebarToggle');
  if (railBtn) railBtn.onclick = () => openMoreSheet();
}

registerLayer('17-mobile-nav', {
  switchSettingsPane, setSettingsMode, NAV_DESTS, BOTTOM_KEY, bottomSlotIds, closeMoreSheet, handleAndroidBack, initMobileNav, navDest,
  openMoreSheet, recordBackEntry, renderBottomNav, renderNavSlots, resetBottomSlots,
});
export {
  switchSettingsPane, setSettingsMode, NAV_DESTS, BOTTOM_KEY, bottomSlotIds, closeMoreSheet, handleAndroidBack, initMobileNav, navDest,
  openMoreSheet, recordBackEntry, renderBottomNav, renderNavSlots, resetBottomSlots,
};


