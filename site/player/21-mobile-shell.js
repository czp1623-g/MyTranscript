// 手机外壳（2026-12 重构）：一级页大标题、二级页返回栏、我的页计数。
//
// 为什么单开一层：顶栏/底栏原来只是「桌面顶栏 + 四个槽位」，一级页和详情页长得一样，
// 手机上分不出「我在浏览」还是「我在某一集里」。现在按页面层级切两种壳：
//   一级页（首页/播客/电台/发现/我的）顶栏整条不显示，页面自己出大标题；
//   二级页（详情/设置/队列…）顶栏变成「返回 + 页面名」，标题就是来路。
// 只改手机：桌面一行不动，靠 html[data-ui="mobile"] 和 data-mt-layout 两个开关。

import { $, audio, state } from './00-runtime.js';
import { readJSON, writeJSON } from './15-store.js';
import { app, navigate, readAllProgress, episodesOf, playTarget, notifyPlayTargetFailure, showByKey, seekBy, isPlayed, isSubscribed, catalogLatest, offlineEntries, downloadInfo, fmtBytes, applyRate, toggleFavorite, isFavorite, downloadEpisode, copyPlain, routeHash, NOTE_KEY } from './05-transport-transcript-nav.js';
import { esc, fmt, showToast, applyCustomTheme } from './01-theme-reader-shell.js';
import { reader as mtReaderPrefs, applyReader as mtApplyReader, rebuildCues as mtRebuildCues, paint as mtPaintTranscript } from './01-theme-reader-shell.js';
import { lazyFn, layerObject, registerLayer } from './00-layers.js';
import { mtCoverIn, mtCoverOut, mtRouteApplied, mtTakePlayerOrigin } from './22-mobile-motion.js';

const THEME_NAMES = layerObject('05-transport-transcript-nav', 'THEME_NAMES');

const coverHTML = lazyFn('06-catalog-feeds-search', 'coverHTML');
const showCategoryText = lazyFn('07-routes-pages', 'showCategoryText');
const categoryLabel = lazyFn('07-routes-pages', 'categoryLabel');

const PRIMARY = ['home', 'library', 'radio', 'discover', 'me'];
/* 原型首页日期是「12月5日 周六」（短格式），不是「星期六」 */
const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const openMoreSheet = lazyFn('17-mobile-nav', 'openMoreSheet');

function isMobile() {
  return document.documentElement.dataset.ui === 'mobile';
}

// 路由 hash 的片段是 encodeURIComponent 过的（slug 里可能有 %、/、中文）。
// 直接 split 拿到的是编码态，`99%-invisible` 这类 slug 会查不到节目，页面只剩空壳。
function mtHashArgs() {
  const raw = String(location.hash || '').replace(/^#\/?/, '').split('?')[0];
  return raw.split('/').filter(Boolean).map(part => {
    try { return decodeURIComponent(part); } catch (err) { return part; }
  });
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

const mtIcon = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + name + '"/></svg>';
const mtIb = (attr, icon, label) =>
  '<button class="mt-ib" type="button" ' + attr + ' aria-label="' + label + '" title="' + label + '">' + mtIcon(icon) + '</button>';

/* 一级页大标题（原型 topBig）：52px 行（左页面名、右动作）+ 28px 标题 + 13px 副标题。
   一级页共用这一块，二级页走 navbar 形态（返回键 + 标题）。 */
function paintHomeHead(page) {
  const pageName = page || (String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'home');
  const barTitle = $('mtHomeBarTitle');
  const date = $('mtHomeDate');
  const title = $('mtHomeGreet');
  const actions = $('mtHomeActions');
  const now = new Date();
  const today = (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + WEEKDAY[now.getDay()];

  const HEADS = {
    home: { title: '首页', sub: today },
    library: { title: '播客', sub: app.subs.length + ' 个订阅' },
    radio: { title: '电台', sub: (app.stations?.length || 0) + ' 个台' },
    discover: { title: '发现', sub: '全网播客与本站精选' },
    // 「我的」原型没有副标题，统计都在本月卡里，这里留空；空副标题整行收掉。
    me: { title: '我的', sub: '' },
  };
  const head = HEADS[pageName] || HEADS.home;
  if (barTitle) barTitle.textContent = head.title;
  if (title) title.textContent = head.title;
  if (date) {
    date.textContent = head.sub;
    date.parentElement.hidden = !head.sub;
  }

  if (actions) {
    if (pageName === 'home') {
      actions.innerHTML = mtIb('data-route="search"', 'i-search', '搜索');
    } else if (pageName === 'library') {
      actions.innerHTML =
        mtIb('data-libview="' + (libView === 'grid' ? 'list' : 'grid') + '"',
          libView === 'grid' ? 'i-list' : 'i-grid', libView === 'grid' ? '列表视图' : '网格视图') +
        mtIb('data-mtadd="1"', 'i-plus', '添加播客');
    } else if (pageName === 'radio') {
      actions.innerHTML = mtIb('data-route="search"', 'i-search', '搜索') + mtIb('data-mtadd="1"', 'i-plus', '添加电台');
    } else if (pageName === 'me') {
      actions.innerHTML = mtIb('data-route="settings"', 'i-settings', '设置');
    } else {
      actions.innerHTML = '';
    }
  }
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

/* ---------- 首页内容（1:1 对齐原型 home()） ----------
   原型结构：继续收听横滑 hero → 今日新单集 rows → 接下来播放 qcard 横滑
   → 本周收听 week → 为你推荐 rec 横滑。分区间距/字号全部照 screens.css 抄。 */

/* 推荐位「换一批」的游标：点一次往后挪 5 个，到末尾绕回。 */
let homeRecOffset = 0;
/* 播客库视图状态（原型 S.libView / S.libChip） */
let libView = 'grid';
let libChip = 'all';
/* 列表页分段：历史（全部/今天/本周）、收藏（全部/节目/单集）、收件箱（全部/未听/有文字稿） */
let histChip = 'all';
let favChip = 'all';
let inboxChip = 'all';
let libQuery = '';

const MP_CHEV = '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.6 14.8 12 9.2 18.4"/></svg>';
const MP_PLAY = '<svg class="mp-ic play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 5.8v12.4L19.2 12z"/></svg>';
const MP_PAUSE = '<svg class="mp-ic play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.6h2.8v12.8H8.2zM13 5.6h2.8v12.8H13z"/></svg>';
const MP_REFRESH = '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.4a6.6 6.6 0 1 0 6.2 8.6"/><path d="M12.4 2.6v3.4h-3.4"/></svg>';
/* 原型 ic('sort')：两列六点的拖拽把手 */
const MP_SORT = '<svg class="mp-ic" viewBox="0 0 16 24" aria-hidden="true">' +
  '<circle cx="5" cy="6" r="1.35"/><circle cx="11" cy="6" r="1.35"/>' +
  '<circle cx="5" cy="12" r="1.35"/><circle cx="11" cy="12" r="1.35"/>' +
  '<circle cx="5" cy="18" r="1.35"/><circle cx="11" cy="18" r="1.35"/></svg>';

/* 原型 durText：分钟、小时两级，不显示秒。 */
function mpDur(sec) {
  const n = Number(sec) || 0;
  if (!n) return '';
  const m = Math.round(n / 60);
  if (m <= 90) return m + ' 分钟';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h + ' 小时' + (r ? ' ' + r + ' 分' : '');
}

/* 原型 ep.ago：今天/昨天/N 天前/N 个月前，粗粒度就够。 */
function mpAgo(dateStr) {
  const at = Date.parse(dateStr || '');
  if (!at) return '';
  const diff = Date.now() - at;
  if (diff < 0) return '刚刚';
  const h = diff / 3600000;
  if (h < 1) return '刚刚';
  if (h < 24) return Math.round(h) + ' 小时前';
  const d = Math.floor(h / 24);
  if (d === 1) return '昨天';
  if (d < 30) return d + ' 天前';
  return Math.round(d / 30) + ' 个月前';
}

function mpRow(item) {
  const show = item.show || { slug: item.key, name: item.show || item.key, key: item.key };
  const key = item.key || show.slug;
  const epId = item.ep || item.id || '';
  const meta = [
    esc(show.name || item.show || ''),
    esc(mpDur(item.duration)),
    esc(mpAgo(item.date)),
  ].filter(Boolean).join('<i class="mp-dot"></i>');
  return '<div class="mp-row" data-open-episode data-key="' + esc(key) + '" data-ep="' + esc(epId) + '">' +
    coverHTML(show, 'mp-art', 96) +
    '<div class="mp-row-main"><span class="mp-row-t">' + esc(item.title || '(无标题)') + '</span>' +
    '<span class="mp-row-s">' + meta + '</span></div>' +
    '<span class="mp-row-play" data-play-episode data-key="' + esc(key) + '" data-ep="' + esc(epId) +
      '" aria-label="播放" role="button">' + MP_PLAY + '</span></div>';
}

function paintHomeMobile() {
  if (!isMobile()) return;
  // 主题首页注入晚于本函数首跑（13 的 boot 在 07 路由之后）：它写完 customHomeMount
  // 会发 myt:custom-home，这里重画一次，「主题接管首页」的判断才会生效。
  if (!paintHomeMobile.__ctBound) {
    paintHomeMobile.__ctBound = true;
    document.addEventListener('myt:custom-home', () => {
      if (isMobile() && mtHashArgs()[0] === 'home') paintHomeMobile();
    });
  }
  const page = $('page-home');
  if (!page) return;
  // 主题自带首页（customHomeMount 有内容）时不接管，避免和主题打架。
  const custom = $('customHomeMount');
  const themed = !!custom && !custom.hidden && custom.childElementCount > 0;
  page.classList.toggle('mt-themed-home', themed);
  let host = $('mtHomeBody');
  if (themed) { if (host) host.hidden = true; return; }
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtHomeBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const progress = readAllProgress() || {};
  const continuing = Object.entries(progress).map(([progressId, rec]) => {
    const key = rec.key || progressId.split(':')[0];
    const epId = progressId.slice(key.length + 1).replace(/^:/, '');
    const target = playTarget(key, epId);
    if (!target.ok) return null;
    return { key, epId, rec, show: target.show };
  }).filter(Boolean)
    .filter(item => Number(item.rec.t) > 5 && (!item.rec.d || Number(item.rec.t) < Number(item.rec.d) - 30))
    .sort((a, b) => (Number(b.rec.at) || 0) - (Number(a.rec.at) || 0))
    .slice(0, 8);

  const subs = app.subs.map(s => showByKey(s.key)).filter(Boolean);
  const recent = [];
  for (const show of subs) for (const ep of episodesOf(show).slice(0, 3)) recent.push({ show, ep });
  recent.sort((a, b) => (Date.parse(b.ep.date) || 0) - (Date.parse(a.ep.date) || 0));

  const queue = (app.queue || []).slice(0, 12);

  // 首次启动（一个订阅都没有）：原型 homeEmpty 只留一张三步引导卡 + 一段说明。
  if (!subs.length && !continuing.length) {
    host.innerHTML =
      '<section class="mp-sec first"><div class="mp-onboard">' +
        '<h2>你的播客还没有内容</h2><p>三步就能开始读播客。</p>' +
        '<div class="mp-steps">' +
          '<button type="button" class="mp-step" data-mt-onboard="builtin"><span class="mp-step-n">1</span>' +
            '<span class="mp-step-t"><b>导入内置精选源</b><small>14 个带双语文字稿的节目</small></span>' + MP_CHEV + '</button>' +
          '<button type="button" class="mp-step" data-mt-onboard="rss"><span class="mp-step-n">2</span>' +
            '<span class="mp-step-t"><b>通过 RSS 添加</b><small>粘贴任意播客的 RSS 地址</small></span>' + MP_CHEV + '</button>' +
          '<button type="button" class="mp-step" data-mt-onboard="discover"><span class="mp-step-n">3</span>' +
            '<span class="mp-step-t"><b>先去发现页逛逛</b><small>排行榜里挑一个感兴趣的</small></span>' + MP_CHEV + '</button>' +
        '</div></div></section>' +
      '<section class="mp-sec"><div class="mp-head"><h2>为什么是「读」播客</h2></div>' +
        '<div class="mp-note">每集都有逐词对齐的中英文字稿：点句子跳播、长按单词查词、在「笔记」页记下没懂的地方。手机上逐字稿不做文本选中（长按留给查词），笔记统一走「笔记」页「+」。</div></section>';
    return;
  }

  // 本周收听：最近 7 天（今天在右），按进度换算收听秒数
  const records = Object.entries(progress).map(([, rec]) => rec);
  const week = [];
  let maxDay = 1, weekTotal = 0;
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    const sec = records
      .filter(rec => Number(rec.at) >= d.getTime() && Number(rec.at) < next.getTime())
      .reduce((sum, rec) => sum + Math.min(Number(rec.t) || 0, Number(rec.d) || Number(rec.t) || 0), 0);
    week.push({ sec, label: ['日', '一', '二', '三', '四', '五', '六'][d.getDay()], on: i === 0 });
    maxDay = Math.max(maxDay, sec);
    weekTotal += sec;
  }
  // 连续收听：从今天（或昨天）往前数连续有记录的天数
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const day = week.length && i < 7 ? week[week.length - 1 - i] : null;
    let sec = 0;
    if (day) sec = day.sec;
    else {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
      const next = new Date(d); next.setDate(next.getDate() + 1);
      sec = records.filter(rec => Number(rec.at) >= d.getTime() && Number(rec.at) < next.getTime()).length;
    }
    if (!sec) { if (i === 0) continue; break; }
    streak += 1;
  }

  const recPool = (app.builtinShows || []).filter(show => show.feed && !app.subs.some(s => s.key === show.slug));
  const recs = recPool.length
    ? Array.from({ length: Math.min(5, recPool.length) }, (_, i) => recPool[(homeRecOffset + i) % recPool.length])
    : [];

  const secHead = (title, more) =>
    '<div class="mp-head"><h2>' + title + '</h2>' + (more || '') + '</div>';
  const moreLink = (label, route, icon) =>
    '<button type="button" class="mp-more" data-route="' + route + '">' + label + (icon || MP_CHEV) + '</button>';

  let html = '';

  // 1) 继续收听
  html += '<section class="mp-sec first">' + secHead('继续收听', moreLink('全部', 'history')) +
    (continuing.length
      ? '<div class="mp-hscroll">' + continuing.map(item => {
        const rec = item.rec;
        const pct = rec.d ? Math.min(100, Math.round((Number(rec.t) / Number(rec.d)) * 100)) : 0;
        const left = rec.d ? Math.max(1, Math.round((Number(rec.d) - Number(rec.t)) / 60)) : 0;
        return '<div class="mp-hero" data-open-episode data-key="' + esc(item.key) + '" data-ep="' + esc(item.epId) + '">' +
          '<div class="mp-hero-top">' + coverHTML(item.show, 'mp-hero-art', 256) +
          '<div class="mp-hero-txt"><span class="mp-hero-show">' + esc(item.show.name || rec.show || '') + '</span>' +
          '<div class="mp-hero-title">' + esc(rec.title || '') + '</div></div></div>' +
          '<div class="mp-hero-prog"><div class="mp-prog"><i style="width:' + pct + '%"></i></div>' +
          '<span>' + (left ? '剩 ' + left + ' 分钟' : '已听完') + '</span></div>' +
          '<div class="mp-hero-act">' +
          '<button type="button" class="mp-btn primary" data-play-episode data-key="' + esc(item.key) + '" data-ep="' + esc(item.epId) + '">' + MP_PLAY + '继续播放</button>' +
          '<button type="button" class="mp-btn soft" data-open-episode data-key="' + esc(item.key) + '" data-ep="' + esc(item.epId) + '">读文字稿</button>' +
          '</div></div>';
      }).join('') + '</div>'
      : '<p class="mp-empty">还没有收听记录；订阅后新单集会出现在这里。</p>') + '</section>';

  // 2) 今日新单集
  html += '<section class="mp-sec">' + secHead('今日新单集',
    app.inbox.length ? moreLink('收件箱 ' + app.inbox.length, 'inbox') : '') +
    (recent.length
      ? '<div class="mp-rows">' + recent.slice(0, 5).map(item => mpRow({
        key: item.show.slug, ep: item.ep.id, title: item.ep.title,
        show: item.show, date: item.ep.date, duration: item.ep.duration,
      })).join('') + '</div>'
      : '<p class="mp-empty">订阅节目的最近更新会出现在这里。</p>') + '</section>';

  // 3) 接下来播放
  html += '<section class="mp-sec">' + secHead('接下来播放',
    app.queue.length ? moreLink('队列 ' + app.queue.length, 'queue') : '') +
    (queue.length
      ? '<div class="mp-hscroll">' + queue.map(item => {
        const show = showByKey(item.key) || { slug: item.key, name: item.show, key: item.key };
        return '<button type="button" class="mp-qcard" data-open-episode data-key="' + esc(item.key) + '" data-ep="' + esc(item.ep) + '">' +
          coverHTML(show, 'mp-ql-art', 296) + '<span class="mp-q-t">' + esc(item.title || '(无标题)') + '</span>' +
          '<span class="mp-q-m">' + esc(mpDur(item.duration)) + '</span></button>';
      }).join('') + '</div>'
      : '<p class="mp-empty">队列是空的。在单集页点「加入队列」，或在播客页的单集行点「队列」。</p>') + '</section>';

  // 4) 本周收听
  const wh = Math.floor(weekTotal / 3600);
  const wm = Math.floor((weekTotal % 3600) / 60);
  html += '<section class="mp-sec">' + secHead('本周收听', weekTotal ? moreLink('详情', 'stats') : '') +
    (weekTotal
      ? '<div class="mp-week"><div class="mp-week-nums"><div class="mp-week-big">' + wh + '<small>小时</small>' + wm +
        '<small>分</small></div><div class="mp-week-sub">连续收听 ' + streak + ' 天</div></div>' +
        '<div class="mp-week-bars">' + week.map(d => '<div><i' + (d.sec ? ' class="on"' : ' data-zero="1"') +
          ' style="height:' + Math.max(3, Math.round(d.sec / maxDay * 34)) + 'px"></i><span' + (d.on ? ' class="today"' : '') + '>' + d.label + '</span></div>').join('') +
        '</div></div>'
      : '<p class="mp-empty">听过的单集会计入本周统计。</p>') + '</section>';

  // 5) 为你推荐
  html += '<section class="mp-sec">' + secHead('为你推荐',
    recs.length ? '<button type="button" class="mp-more mp-refresh">' + MP_REFRESH + '换一批</button>' : '') +
    (recs.length
      ? '<div class="mp-hscroll">' + recs.map(show =>
        '<div class="mp-rec"><div class="mp-rec-top">' + coverHTML(show, 'mp-rec-art', 128) +
        '<div class="mp-rec-txt"><div class="mp-rec-t">' + esc(show.name || show.slug) + '</div>' +
        '<div class="mp-rec-s">' + esc(showCategoryText(show, 2) || '内置节目') + '</div></div></div>' +
        (show.description ? '<div class="mp-rec-d">' + esc(show.description) + '</div>' : '') +
        '<div class="mp-rec-foot"><span>' + episodesOf(show).length + ' 集</span>' +
        mtSubBtn(show) + '</div></div>').join('') + '</div>'
      : '<p class="mp-empty">所有内置节目都已订阅。</p>') + '</section>';

  host.innerHTML = html;

  // 底栏首页角标 = 收件箱未读数（原型 nav 上的 .dot.num）
  const badge = $('navHomeBadge');
  if (badge) {
    const n = app.inbox.length;
    badge.hidden = n <= 0;
    badge.textContent = n > 99 ? '99+' : String(n);
  }
}

/* ---------- 发现（1:1 对齐原型 discover()） ----------
   field 搜索 → 分类 chips → 排行榜横卡（名次压在封面左下）→ 精选合集 → 本站目录。 */
/* 原型发现页首屏默认选中「科技」（黑底 chip），不是全未选中 */
let discChip = '科技';
/* 发现页搜索框的输入值：重绘（切 chip、订阅变化）时留住已输入的文字 */
let discQuery = '';

function mtCatalogPool() {
  const cat = Array.isArray(app.catalog) ? app.catalog : [];
  return cat.length ? cat : (app.builtinShows || []).filter(show => show.feed);
}

function mtShowCats(show) {
  // 目录里的分类是英文枚举，界面统一走 categoryLabel 翻成中文，别把 News 直接怼给人看。
  const raw = Array.isArray(show.categories) && show.categories.length ? show.categories : [];
  const labels = raw.map(value => categoryLabel(value)).filter(Boolean);
  if (labels.length) return labels;
  const text = showCategoryText(show, 2);
  return text ? text.split(/[·/、]/).map(s => s.trim()).filter(Boolean) : [];
}

function mtSubBtn(show, cls) {
  const on = app.subs.some(s => s.key === show.slug);
  return '<button type="button" class="' + (cls || 'mp-btn soft sm') + '" data-sub-toggle="' + esc(show.slug) + '">' +
    (on ? '✓ 已订阅' : '订阅') + '</button>';
}

function paintDiscoverMobile() {
  if (!isMobile()) return;
  const page = $('page-discover');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtDiscoverBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtDiscoverBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const pool = mtCatalogPool();
  const cats = ['科技', '设计', '心理', '历史', '犯罪', '商业', '科学', '音乐'];
  // 分类 chip 只做过滤；这一档没有节目时回落到全量，别把首屏清空
  const filtered = discChip ? pool.filter(show => mtShowCats(show).includes(discChip)) : pool;
  const chipPool = filtered.length ? filtered : pool;

  // 精选合集：按现有目录里出现最多的分类拼两张卡（真实数据，不写死文案）
  const catCount = new Map();
  for (const show of pool) for (const c of mtShowCats(show)) catCount.set(c, (catCount.get(c) || 0) + 1);
  const topCats = [...catCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  /* 合集简介：原型是人工写的一句话；这里只能拿首个节目的英文描述，
     所以按词边界切到 96 字再补省略号（直接 slice(0,80) 会在 "conn" 这种词中间断掉）。 */
  const collectCopy = text => {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '按顺序听完这一组，是理解这个门类最快的路。';
    if (raw.length <= 96) return raw;
    const head = raw.slice(0, 96);
    const cut = head.lastIndexOf(' ');
    return (cut > 40 ? head.slice(0, cut) : head).replace(/[,;:.\-–—]+$/, '') + '…';
  };
  const collects = topCats.map(([cat, count]) => {
    /* 整组都算进来：原来只取前 3 个节目算「共 N 集」，却写着「N 个节目」，
       和第二行的三张封面一起看就是三处对不上（4 个节目 / 3 张封面 / 只加了 3 个的集数）。
       封面横向排、超出就横滑，张数永远等于节目数。 */
    const inCat = pool.filter(show => mtShowCats(show).includes(cat)).slice(0, 12);
    const eps = inCat.reduce((sum, show) => sum + (Number(show.episode_count) || episodesOf(show).length), 0);
    return '<div class="mp-collect"><div class="mp-collect-h">' + coverHTML(inCat[0], 'mp-collect-art', 112) +
      '<div><div class="mp-collect-t">' + esc(cat) + '精选</div>' +
      '<div class="mp-collect-s">' + count + ' 个节目 · 共 ' + eps + ' 集</div></div></div>' +
      '<div class="mp-collect-b">' + esc(collectCopy(inCat[0]?.description)) + '</div>' +
      '<div class="mp-collect-row">' + inCat.map(show =>
        '<button type="button" class="mp-collect-cell" data-open-podcast="' + esc(show.slug) + '">' +
        coverHTML(show, 'mp-collect-thumb', 112) + '</button>').join('') + '</div></div>';
  }).join('');

  const catalogRows = chipPool.slice(0, 4).map(show =>
    '<div class="mp-row">' + coverHTML(show, 'mp-art', 112) +
    '<div class="mp-row-main" data-open-podcast="' + esc(show.slug) + '"><span class="mp-row-t">' + esc(show.name || show.slug) + '</span>' +
    '<span class="mp-row-s">' + esc((show.description || mtShowMeta(show)).slice(0, 30)) + '</span></div>' +
    '<span class="mp-row-act">' + mtSubBtn(show) + '</span></div>').join('');

  host.innerHTML =
    '<div class="mlib-search"><div class="mp-field">' + MP_SEARCH +
      '<input id="mtDiscQ" placeholder="搜索全网播客、节目、主题" autocomplete="off" enterkeyhint="search" value="' + esc(discQuery) + '"></div></div>' +
    '<div class="mp-chips">' + cats.map(c =>
      '<button type="button" class="mp-chip' + (discChip === c ? ' on' : '') + '" data-discchip="' + esc(c) + '">' + c + '</button>'
    ).join('') + '</div>' +
    '<section class="mp-sec mp-charts-sec">' + mtChartSectionHTML() + '</section>' +
    (collects ? '<section class="mp-sec"><div class="mp-head"><h2>精选合集</h2></div>' + collects + '</section>' : '') +
    (catalogRows ? '<section class="mp-sec"><div class="mp-head"><h2>本站目录</h2>' +
      '<span class="mp-sub">' + chipPool.length + ' 个节目 · 全部有双语文字稿</span></div>' +
      '<div class="mp-rows">' + catalogRows + '</div></section>' : '');

  // 搜索框原来是可以打字、但回车什么都不发生（原型那边同样是假输入框）。
  // 这里接到真搜索：回车 / 软键盘「搜索」→ #/search/<关键词>，07 会渲染结果。
  const discQ = $('mtDiscQ');
  if (discQ) {
    const go = () => {
      const q = String(discQ.value || '').trim();
      if (!q) return;
      discQuery = q;
      mtSaveRecent(q);
      navigate('search', [q]);
    };
    discQ.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === 'Go' || event.keyCode === 13) { event.preventDefault(); go(); }
    });
    discQ.addEventListener('search', go);
  }
  mtChartPull();
}

/* ---------- 排行榜：真榜单（Apple 前 50），不是「拿本站目录凑 8 张」 ----------
   用户报「排行榜点击是其他页面」：榜单标题右侧那颗按钮原来是 data-route="search"，
   点了直接落到搜索页。这里把它接成真正的榜单：标题按 app.chart 的当前地区/分类，
   横滑卡取榜单前 8，点标题开「排行榜」浮层（地区 + 分类 + 前 50，行内可直接订阅）。
   浏览器 / 离线取不到榜单时回落到本站目录（首屏不留空），标题也随之写「本站」。 */
const CHART_STORES = layerObject('06-catalog-feeds-search', 'CHART_STORES');
const loadChart = lazyFn('06-catalog-feeds-search', 'loadChart');
const setChartStorefront = lazyFn('06-catalog-feeds-search', 'setChartStorefront');
const setChartCategory = lazyFn('06-catalog-feeds-search', 'setChartCategory');
const chartSupported = lazyFn('06-catalog-feeds-search', 'chartSupported');
const onlineRowHTML = lazyFn('06-catalog-feeds-search', 'onlineRowHTML');
const ensureChartCategories = lazyFn('06-catalog-feeds-search', 'ensureChartCategories');
const findBuiltinForTitle = lazyFn('06-catalog-feeds-search', 'findBuiltinForTitle');
const subscribedShowForFeed = lazyFn('06-catalog-feeds-search', 'subscribedShowForFeed');

function mtChartStoreName(id) {
  const stores = CHART_STORES || [];
  for (let i = 0; i < stores.length; i += 1) if (stores[i][0] === id) return stores[i][1];
  return id || '中国大陆';
}

function mtChartCategoryName() {
  const chart = app.chart || {};
  if (!chart.category) return '总榜';
  const hit = (chart.categories || []).find(cat => cat.id === chart.category);
  return (hit ? hit.name : '分类') + '榜';
}

/* 榜单条目只有一个 feedUrl（还没订阅），按钮交给 10 的委托（data-online-*）。 */
function mtChartRowAction(row, cls) {
  const c = cls || 'mp-btn soft sm';
  const builtin = findBuiltinForTitle(row.title, app.builtinShows);
  if (builtin) return '<button type="button" class="' + c + '" data-online-builtin="' + esc(builtin.slug) + '">打开</button>';
  const sub = subscribedShowForFeed(row.feedUrl);
  if (sub) return '<button type="button" class="' + c + '" data-online-open="' + esc(sub.slug) + '">已订阅</button>';
  if (row.feedUrl) return '<button type="button" class="' + c + '" data-online-subscribe="' + esc(row.feedUrl) + '">订阅</button>';
  return '<span class="mp-chart-only">仅榜单</span>';
}

function mtChartCard(row, rank) {
  const show = { key: row.feedUrl || row.appleId || '', name: row.title || '', artwork: row.image };
  const hitAttr = row.feedUrl ? ' data-online-detail="' + esc(row.feedUrl) + '"' : '';
  return '<div class="mp-chart">' +
    '<button type="button" class="mp-chart-hit"' + hitAttr + '>' +
      coverHTML(show, 'mp-chart-art', 300) +
      '<span class="mp-rank">' + rank + '</span></button>' +
    '<div class="mp-chart-name">' + esc(row.title || '') + '</div>' +
    '<div class="mp-chart-host">' + esc(row.author || row.genre || '播客') + '</div>' +
    '<div class="mp-chart-sub">' + mtChartRowAction(row) + '</div></div>';
}

/* 回落：没有榜单数据时按本站目录的集数排（原来那一版），卡片照旧进节目页。 */
function mtLocalChartTop() {
  const count = show => Number(show.episode_count) || episodesOf(show).length;
  return mtCatalogPool().slice().sort((a, b) => count(b) - count(a)).slice(0, 8);
}
function mtLocalChartCards() {
  return mtLocalChartTop().map((show, i) =>
      '<div class="mp-chart">' +
        '<button type="button" class="mp-chart-hit" data-open-podcast="' + esc(show.slug) + '">' +
          coverHTML(show, 'mp-chart-art', 300) +
          '<span class="mp-rank">' + (i + 1) + '</span></button>' +
        '<div class="mp-chart-name">' + esc(show.name || show.slug) + '</div>' +
        '<div class="mp-chart-host">' + esc(mtShowCats(show)[0] || '播客') + '</div>' +
        '<div class="mp-chart-sub">' + mtSubBtn(show) + '</div>' +
      '</div>').join('');
}

/* 同一批 8 档，竖排版本：浮层里没有真榜单数据时用它补齐，
   页面上摆的是这 8 张、浮层里就得是这 8 档，不能一句「还没有数据」把页面上的东西吃掉。 */
function mtLocalChartRows() {
  return mtLocalChartTop().map(show => mtListRow('data-open-podcast="' + esc(show.slug) + '"', show,
    show.name || show.slug,
    [mtShowCats(show)[0] || '播客', (Number(show.episode_count) || episodesOf(show).length) + ' 集'])).join('');
}

function mtChartSectionHTML() {
  const chart = app.chart || {};
  const rows = Array.isArray(chart.rows) ? chart.rows.slice(0, 8) : [];
  const cards = rows.length ? rows.map((row, i) => mtChartCard(row, row.rank || i + 1)).join('') : mtLocalChartCards();
  const label = rows.length ? mtChartStoreName(chart.storefront) + ' · ' + mtChartCategoryName() : '本站 · 按集数';
  return '<div class="mp-head"><h2>排行榜</h2>' +
    '<button type="button" class="mp-more" data-mtchart="open">' + esc(label) + MP_CHEV + '</button></div>' +
    (cards ? '<div class="mp-hscroll mp-charts">' + cards + '</div>' : '<p class="mp-empty">没有可排行的节目。</p>');
}

/* 只在发现页原地重画榜单这一节：整页重画会把搜索框里正在输的字抹掉。 */
function mtRepaintChartSection() {
  const sec = $('mtDiscoverBody')?.querySelector('.mp-charts-sec');
  if (!sec) return;
  sec.innerHTML = mtChartSectionHTML();
  if ($('mtChartSheet')) mtChartSheetPaint();
}

let mtChartPulling = false;
function mtChartPull() {
  if (mtChartPulling) return;
  const chart = app.chart;
  if (!chart || chart.rows.length || chart.loading) return;
  let ok = false;
  try { ok = !!chartSupported(); } catch (err) { ok = false; }
  if (!ok) return;
  mtChartPulling = true;
  Promise.resolve(loadChart(false)).catch(() => {}).then(() => {
    mtChartPulling = false;
    if (mtHashArgs()[0] === 'discover') mtRepaintChartSection();
  });
}

let mtChartWatchTimer = 0;
function mtChartWatch() {
  if (mtChartWatchTimer) { clearInterval(mtChartWatchTimer); mtChartWatchTimer = 0; }
  /* 已经取完就不用等：直接把发现页那一节按新口径重画一遍 */
  if (!(app.chart || {}).loading) { mtRepaintChartSection(); return; }
  mtChartWatchTimer = setInterval(() => {
    if ($('mtChartSheet')) mtChartSheetPaint();
    if (!(app.chart || {}).loading) {
      /* 换地区 / 换分类取完数：发现页那一节（标题 + 横滑 8 张）也得跟着换，
         否则浮层写着「美国 · 总榜」、页面还挂着「中国大陆 · 总榜」的旧卡片。
         浮层关得早时这一支也得跑：取数还在路上，关掉就没人重画页面了。 */
      mtRepaintChartSection();
      clearInterval(mtChartWatchTimer);
      mtChartWatchTimer = 0;
    }
  }, 400);
}

function mtChartSheetPaint() {
  const sheet = $('mtChartSheet');
  if (!sheet) return;
  const chart = app.chart || {};
  const meta = $('mtChartMeta');
  if (meta) {
    const at = Number(chart.at) || 0;
    meta.textContent = mtChartStoreName(chart.storefront) + ' · ' + mtChartCategoryName() +
      (at ? ' · ' + new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + ' 更新' : '');
  }
  const regions = $('mtChartRegions');
  if (regions) {
    const stores = CHART_STORES || [];
    let html = '';
    for (let i = 0; i < stores.length; i += 1) {
      const [id, name] = stores[i];
      html += '<button type="button" class="mp-chip' + (chart.storefront === id ? ' on' : '') +
        '" data-mtchart-region="' + esc(id) + '">' + esc(name) + '</button>';
    }
    regions.innerHTML = html;
  }
  const cats = $('mtChartCats');
  if (cats) {
    cats.innerHTML = '<button type="button" class="mp-chip' + (chart.category ? '' : ' on') +
      '" data-mtchart-cat="">总榜</button>' +
      (chart.categories || []).map(cat => '<button type="button" class="mp-chip' +
        (chart.category === cat.id ? ' on' : '') + '" data-mtchart-cat="' + esc(cat.id) + '">' + esc(cat.name) + '</button>').join('');
  }
  const list = $('mtChartList');
  if (!list) return;
  if (chart.loading) { list.innerHTML = '<div class="mp-empty">' + esc(chart.stage || '正在读取榜单…') + '</div>'; return; }
  /* 没数据 / 取不到时：页面上摆的是「本站 · 按集数」那 8 张卡，浮层里就得是同一批，
     否则点标题进来看到「这个榜单还没有数据」，页面上明明有 8 张，像两页对不上。 */
  const localFallback = () => {
    const rows = mtLocalChartRows();
    return rows ? '<div class="mt-chart-subhead">下面是本站按集数排的前八档（点一下进节目）</div>' +
      '<div class="mp-lrows">' + rows + '</div>' : '';
  };
  if (chart.error) {
    list.innerHTML = '<div class="mp-empty">' + esc(chart.error) +
      '<button type="button" class="mp-btn soft sm" data-mtchart-retry>重试</button></div>' + localFallback();
    return;
  }
  if (!chart.rows.length) {
    list.innerHTML = '<div class="mp-empty">' + esc(mtChartStoreName(chart.storefront) + ' · ' + mtChartCategoryName()) +
      ' 暂时没有返回数据（离线或被榜单接口限流时常见）。' +
      '<button type="button" class="mp-btn soft sm" data-mtchart-retry>重试</button></div>' + localFallback();
    return;
  }
  list.innerHTML = chart.rows.map(row => onlineRowHTML(row, row.rank)).join('');
}

function mtChartSheetOpen(open) {
  const page = $('page-discover');
  if (!page) return;
  let sheet = $('mtChartSheet');
  if (!open) {
    if (!sheet) return;
    sheet.classList.remove('on');
    if (mtChartWatchTimer) { clearInterval(mtChartWatchTimer); mtChartWatchTimer = 0; }
    if (sheet.__mtChartState) {
      document.removeEventListener('myt:state-change', sheet.__mtChartState);
      sheet.__mtChartState = null;
    }
    mtRepaintChartSection();
    /* 关得早、榜单还在路上：接着盯到取完，否则页面停在回落卡片上。 */
    if ((app.chart || {}).loading) mtChartWatch();
    setTimeout(() => { if (sheet && !sheet.classList.contains('on')) sheet.remove(); }, 260);
    return;
  }
  if (sheet) return;
  sheet = document.createElement('div');
  sheet.id = 'mtChartSheet';
  sheet.className = 'mt-chart-sheet';
  sheet.innerHTML =
    '<div class="mt-chart-scrim" data-mtchart-close></div>' +
    '<div class="mt-chart-panel" role="dialog" aria-label="排行榜">' +
      '<span class="mt-chart-grab"></span>' +
      '<div class="mt-chart-head"><h3>排行榜</h3><span class="mt-chart-meta" id="mtChartMeta"></span>' +
        '<button type="button" class="mt-chart-x" data-mtchart-close aria-label="关闭">✕</button></div>' +
      '<div class="mp-chips" id="mtChartRegions"></div>' +
      '<div class="mp-chips" id="mtChartCats"></div>' +
      '<div class="mt-chart-list" id="mtChartList"></div>' +
    '</div>';
  /* 挂在 body 上而不是 page-discover：手机样式表有
     `#page-discover > *:not(#mtDiscoverBody) { display:none !important }`，
     挂在页面里会被整块隐藏（实测浮层 h=0、点了像没反应）。 */
  document.body.appendChild(sheet);
  sheet.addEventListener('click', event => {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-mtchart-close]')) { mtChartSheetOpen(false); return; }
    const region = target.closest('[data-mtchart-region]');
    if (region) {
      const id = region.dataset.mtchartRegion;
      if (id && id !== (app.chart || {}).storefront) setChartStorefront(id);
      mtChartSheetPaint();
      mtChartWatch();
      return;
    }
    const cat = target.closest('[data-mtchart-cat]');
    if (cat) {
      const id = cat.dataset.mtchartCat || '';
      if (id !== ((app.chart || {}).category || '')) setChartCategory(id);
      mtChartSheetPaint();
      mtChartWatch();
      return;
    }
    if (target.closest('[data-mtchart-retry]')) { loadChart(true); mtChartSheetPaint(); mtChartWatch(); }
  });
  requestAnimationFrame(() => sheet.classList.add('on'));
  /* 订阅 / 取消订阅走的是 10 的委托（data-online-subscribe 等），它成功后派发
     myt:state-change；不跟着重画的话，浮层里那一行的按钮会一直停在「订阅」。 */
  sheet.__mtChartState = () => { if ($('mtChartSheet')) mtChartSheetPaint(); };
  document.addEventListener('myt:state-change', sheet.__mtChartState);
  try { ensureChartCategories(); } catch (err) {}
  if (!(app.chart || {}).rows.length && !(app.chart || {}).loading) loadChart(false);
  mtChartSheetPaint();
  mtChartWatch();
}

/* ---------- 播客库（1:1 对齐原型 library()） ----------
   搜索 field → 4 个 chip → 两列封面网格（右上未读角标）+ 名称/集数；
   列表视图是 56 封面 + 名称/集数 + ›。 */
const MP_BACK = mtIcon('i-back');
const MP_SEARCH = '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.6" cy="10.6" r="6.4"/><path d="M15.4 15.4 20 20"/></svg>';

function mtUnread(show) {
  // 「未读」按收件箱算：只有真正新到、还没点开过的单集才画角标。
  return app.inbox.filter(item => item.showKey === show.slug).length;
}

function mtShowMeta(show) {
  const eps = episodesOf(show).length;
  const unread = mtUnread(show);
  // 0 集的节目什么都不标：以前会写「0 集 · 已听完」，读起来像在自相矛盾。
  if (!eps) return '0 集';
  return eps + ' 集' + (unread ? ' · ' + unread + ' 集未读' : ' · 已听完');
}

function paintLibraryMobile() {
  if (!isMobile()) return;
  const page = $('page-library');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtLibraryBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtLibraryBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const query = libQuery.trim().toLowerCase();
  let list = app.subs.map(s => showByKey(s.key)).filter(Boolean);
  if (libChip === 'unread') list = list.filter(show => mtUnread(show) > 0);
  if (libChip === 'recent') list = list.slice().sort((a, b) => {
    const at = show => Date.parse(catalogLatest(show)[0]?.date || '') || 0;
    return at(b) - at(a);
  });
  // 「按分类」：原型是按主分类归并，这里等价成「按分类名 + 节目名」排序
  // （没有分组标题时，排序比什么都不做更接近原型的阅读顺序）。
  if (libChip === 'cat') list = list.slice().sort((a, b) => {
    const ka = (mtShowCats(a)[0] || '') + '\u0000' + (a.name || '');
    const kb = (mtShowCats(b)[0] || '') + '\u0000' + (b.name || '');
    return ka.localeCompare(kb, 'zh-Hans-CN');
  });
  const filtered = query
    ? list.filter(show => (show.name + ' ' + (show.description || '')).toLowerCase().includes(query))
    : list;

  const chips = [['all', '全部'], ['recent', '最近更新'], ['unread', '有未读'], ['cat', '按分类']];

  let html = '<div class="mlib-search"><div class="mp-field">' + MP_SEARCH +
    '<input id="mtLibQ" placeholder="在我的播客中搜索" autocomplete="off" value="' + esc(libQuery) + '"></div></div>' +
    '<div class="mp-chips">' + chips.map(c =>
      '<button type="button" class="mp-chip' + (libChip === c[0] ? ' on' : '') + '" data-libchip="' + c[0] + '">' + c[1] + '</button>'
    ).join('') + '</div>';

  if (!filtered.length) {
    html += '<p class="mp-empty" style="padding:12px 20px">' +
      (query ? '没有匹配的播客。' : '还没有订阅；去发现页挑几个节目。') + '</p>';
  } else if (libView === 'grid') {
    html += '<div class="mp-pgrid">' + filtered.map(show => {
      const unread = mtUnread(show);
      return '<button type="button" class="mp-pcell" data-open-podcast="' + esc(show.slug) + '">' +
        '<div class="mp-cell-wrap">' + coverHTML(show, 'mp-cell-art', 320) +
        (unread ? '<span class="mp-cell-badge">' + (unread > 99 ? '99+' : unread) + '</span>' : '') + '</div>' +
        '<div class="mp-pname">' + esc(show.name || show.slug) + '</div>' +
        '<div class="mp-pmeta">' + esc(mtShowMeta(show)) + '</div></button>';
    }).join('') + '</div>';
  } else {
    html += '<div class="mp-rows">' + filtered.map(show =>
      '<div class="mp-row" data-open-podcast="' + esc(show.slug) + '">' +
      coverHTML(show, 'mp-art', 112) +
      '<div class="mp-row-main"><span class="mp-row-t">' + esc(show.name || show.slug) + '</span>' +
      '<span class="mp-row-s">' + esc(mtShowMeta(show)) + '</span></div>' +
      '<span class="mp-rowsep">' + MP_CHEV + '</span></div>').join('') + '</div>';
  }

  host.innerHTML = html;
  // 边输入边筛：只隐藏不匹配的单元，不重排 DOM，输入焦点不丢。
  const input = $('mtLibQ');
  if (input) {
    input.addEventListener('input', () => {
      libQuery = input.value;
      const q = libQuery.trim().toLowerCase();
      host.querySelectorAll('.mp-pcell').forEach(cell => {
        const name = cell.querySelector('.mp-pname')?.textContent || '';
        cell.hidden = !!q && !name.toLowerCase().includes(q);
      });
    });
  }
}

/* 电台页的原型版式（正在直播 hero + 台列表）要等 20-radio 暴露目录数据后再接，
   这里先不改旧版式，只保证 syncMobileShell 不炸。 */

/* ---------- 播放器封面页（对齐原型 playerCover：大封面 + 进度 + 三键 + 快捷芯片） ----------
   只为手机做：桌面播放器/字幕区在手机播放态整体让位，这一层直接读 state + audio，
   控制都转发给底部原有按钮（#play / #prevEpBtn / #nextEpBtn / #back），不重造播放逻辑。 */
let mtPcBound = false;
let mtPcClassObserver = null;
let mtPcHideTimer = 0;

function mtPlayerShowInfo() {
  const show = state.show || {};
  return {
    title: state.current?.title || '(无标题)',
    show: show.name || '',
    key: show.slug || '',
  };
}

function mtPlayerSync() {
  const el = $('mtPlayerCover');
  if (!el) return;
  const open = document.body.classList.contains('player-open') && isMobile();
  if (!open) {
    /* 收起：整页 240ms 加速滑出 + 封面飞回药丸（原型 detent10 / cover FLIP），
       播完再 hidden —— 直接 hidden 会把退场动画一起吞掉。 */
    if (el.dataset.opened) {
      el.dataset.opened = '';
      el.hidden = false;
      el.classList.remove('mt-pv-in');
      el.classList.add('mt-pv-out');
      mtCoverOut($('mtPcArt'));
      document.body.classList.add('mt-mini-back');
      clearTimeout(mtPcHideTimer);
      mtPcHideTimer = setTimeout(() => {
        if (document.body.classList.contains('player-open')) return;
        el.hidden = true;
        el.classList.remove('mt-pv-out');
        document.body.classList.remove('mt-mini-back');
      }, 260);
    } else if (!el.classList.contains('mt-pv-out')) {
      el.hidden = true;
    }
    return;
  }
  el.hidden = false;
  if (!el.dataset.opened) {
    el.dataset.opened = '1';
    clearTimeout(mtPcHideTimer);
    document.body.classList.remove('mt-mini-back');
    el.classList.remove('mt-pv-out');
    /* 整页从下方滑入（原型 mPvIn 420ms 减速），封面单独从药丸那张长过来（FLIP 420ms）。 */
    el.classList.add('mt-pv-in');
    setTimeout(() => el.classList.remove('mt-pv-in'), 560);
    mtCoverIn($('mtPcArt'));
  }
  const info = mtPlayerShowInfo();
  const title = $('mtPcTitle');
  const sub = $('mtPcShow');
  if (title) title.textContent = info.title;
  if (sub) sub.textContent = info.show;
  const art = $('mtPcArt');
  if (art && art.dataset.key !== info.key + '|' + (state.current?.id || '')) {
    art.dataset.key = info.key + '|' + (state.current?.id || '');
    art.innerHTML = '';
    if (state.show) art.innerHTML = coverHTML(state.show, 'mt-pc-art', 320);
    art.classList.toggle('is-live', !!state.stream);
  }
  // 音频元素由 00-runtime 创建，不在 DOM 里（$('audio') 恒为 null）：必须用运行时导出的 audio，
  // 否则进度条不动、播放键永远显示「播放」——看起来就是「按钮全都没反应」。
  const media = audio;
  const dur = Number(media?.duration) || Number(state.current?.duration) || 0;
  const cur = Number(media?.currentTime) || 0;
  const pct = dur ? Math.min(100, (cur / dur) * 100) : 0;
  const fill = $('mtPcFill');
  if (fill) fill.style.width = pct + '%';
  const knob = $('mtPcKnob');
  if (knob) knob.style.left = pct + '%';
  const curEl = $('mtPcCur');
  if (curEl) curEl.textContent = fmt(cur);
  const leftEl = $('mtPcLeft');
  if (leftEl) leftEl.textContent = dur ? '−' + fmt(Math.max(0, dur - cur)) : '—';
  const toggle = $('mtPcPlay');
  const playing = !!(media && !media.paused && !media.ended);
  if (toggle) toggle.classList.toggle('playing', playing);
  el.classList.toggle('is-playing', playing);
}

function mtEnsurePlayerCover() {
  if (!isMobile()) return;
  let el = $('mtPlayerCover');
  if (el) return;
  el = document.createElement('div');
  el.id = 'mtPlayerCover';
  el.className = 'mt-pcover';
  el.hidden = true;
  el.innerHTML =
    '<div class="mt-pc-grab"><button type="button" class="mt-pc-close" data-mtpc-close aria-label="收起播放器">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10.5 12 15.5 17 10.5"/></svg></button>' +
      '<span class="mt-pc-kicker">正在播放</span>' +
      '<button type="button" class="mt-pc-more" data-mtpc-more aria-label="更多">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></svg></button></div>' +
    '<div id="customPlayerMount" class="ct-zone-mount" hidden></div>' +
    '<div class="mt-pc-artbox" id="mtPcArt"></div>' +
    '<h2 id="mtPcTitle">—</h2>' +
    '<div class="mt-pc-show" id="mtPcShow"></div>' +
    '<div class="mt-pc-seek" data-mtpc-seek><div class="mt-pc-track"><i id="mtPcFill"></i><span id="mtPcKnob" class="mt-pc-knob"></span></div>' +
      '<div class="mt-pc-times"><span class="num" id="mtPcCur">—</span><span class="num" id="mtPcLeft">—</span></div></div>' +
    '<div class="mt-pc-ctl">' +
      '<button type="button" class="mt-pc-btn" data-mtpc-prev aria-label="上一集">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M18 6l-8 6 8 6z"/></svg></button>' +
      '<button type="button" class="mt-pc-btn skip" data-mtpc-back aria-label="后退 15 秒">−15″</button>' +
      '<button type="button" class="mt-pc-play" id="mtPcPlay" data-mtpc-toggle aria-label="播放/暂停">' +
        '<svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.6 19 12 8.2 18.4z"/></svg>' +
        '<svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1.4"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.4"/></svg></button>' +
      '<button type="button" class="mt-pc-btn skip" data-mtpc-forward aria-label="前进 30 秒">+30″</button>' +
      '<button type="button" class="mt-pc-btn" data-mtpc-next aria-label="下一集">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M6 6l8 6-8 6z"/></svg></button>' +
    '</div>' +
    '<div class="mt-pc-chips">' +
      [['rate', 'i-speed', '速度'], ['sleep', 'i-sleep', '睡眠'], ['chapter', 'i-chapter', '章节'],
       ['queue', 'i-queue', '队列'], ['translate', 'i-translate', '译文'], ['download', 'i-download', '下载'],
       ['share', 'i-share', '分享'], ['star', 'i-star', '收藏']].map(([key, icon, label]) =>
        '<button type="button" class="mp-chip icon" data-mtpc-action="' + key + '">' + mtIcon(icon) + '<span>' + label + '</span></button>').join('') +
    '</div>';
  document.body.appendChild(el);
  // 播放器是持久节点：它建出来之前 applyCustomTheme() 里取不到 #customPlayerMount，
  // 所以建好立刻补一次，已经在用的自定义主题才不会等到下次切换才出现。
  applyCustomTheme();

  // 遮罩显隐只认 body.player-open，但摘掉这个类的是路由渲染（异步、时机不受我们控制，
  // 实测在慢设备上会晚于 close handler 里那三次 setTimeout 同步），遮罩就留在最上层。
  // 监听 body class 里 player-open 的翻转作为兜底，任何来源的开关都能同步到。
  if (!mtPcClassObserver) {
    let wasOpen = document.body.classList.contains('player-open');
    mtPcClassObserver = new MutationObserver(() => {
      const nowOpen = document.body.classList.contains('player-open');
      if (nowOpen === wasOpen) return;
      wasOpen = nowOpen;
      mtPlayerSync();
    });
    mtPcClassObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  const click = id => { const btn = $(id); if (btn) btn.click(); };
  el.addEventListener('click', event => {
    if (event.target.closest('[data-mtpc-close]')) {
      /* 收起播放器 = 回到它盖住的那一页。
         原来一律 goBack()：从单集页返回播放器再收起时 pageTrail 已空，会落到首页；
         现在 22 在「进播放器」那一刻记下了脚下 hash，这里直接替换当前历史项再重新路由，
         连按返回也不会再弹回播放器。 */
      const origin = mtTakePlayerOrigin();
      if (origin) {
        try {
          history.replaceState(null, '', origin);
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        } catch (err) {
          goBack();
        }
      } else {
        goBack();
      }
      // 播放页遮罩的显隐由 mtPlayerSync 读 body.player-open 决定，而 goBack 只改路由、
      // 渲染是异步的：只调 goBack 时遮罩会留在最上层（模拟器实测点「收起」后整页还是播放器）。
      mtPlayerSync();
      setTimeout(mtPlayerSync, 60);
      setTimeout(mtPlayerSync, 260);
      return;
    }
    // 封面即入口：点封面/标题进阅读页（原型靠上滑，这里补一个单指可达的动作）。
    if (event.target.closest('#mtPcArt') || event.target.closest('#mtPcTitle')) { mtSetReaderMode(true); return; }
    if (event.target.closest('[data-mtpc-prev]')) { click('prevEpBtn'); return; }
    if (event.target.closest('[data-mtpc-next]')) { click('nextEpBtn'); return; }
    if (event.target.closest('[data-mtpc-toggle]')) { click('play'); return; }
    if (event.target.closest('[data-mtpc-back]')) { click('back'); return; }
    if (event.target.closest('[data-mtpc-forward]')) { click('forward'); return; }
    const action = event.target.closest('[data-mtpc-action]');
    if (action) {
      try { mtPcAction(action.dataset.mtpcAction, action); } catch (err) { console.error(err); }
      return;
    }
    if (event.target.closest('[data-mtpc-more]')) { mtPcAction('more'); }
  });

  const bar = el.querySelector('[data-mtpc-seek]');
  if (bar && !mtPcBound) {
    mtPcBound = true;
    const seek = ev => {
      const media = audio;
      if (!media || !Number.isFinite(media.duration)) return;
      const rect = bar.getBoundingClientRect();
      const pct = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      media.currentTime = pct * media.duration;
      mtPlayerSync();
    };
    bar.addEventListener('pointerdown', ev => {
      seek(ev);
      /* 拖拽时关掉进度条 1s linear 的追赶，否则手指走、填充在后面爬 */
      document.body.classList.add('mt-seek-drag');
      const move = e2 => seek(e2);
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        document.body.classList.remove('mt-seek-drag');
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up, { once: true });
    });
  }
  if (audio && !audio.dataset.mtPc) {
    audio.dataset.mtPc = '1';
    ['timeupdate', 'play', 'pause', 'durationchange', 'loadedmetadata'].forEach(name =>
      audio.addEventListener(name, () => { if (document.body.classList.contains('player-open')) mtPlayerSync(); }));
  }
}

/* ---------- 播放页那排芯片：每颗都接到真动作 ----------
   原先一律 click('dockToolsBtn') / click('dockRateBtn')：那是桌面 dock 的按钮，
   手机端整块被 CSS 藏起来，点了等于没点（用户看到的就是「所有按钮都无效」）。
   现在直接调 05 的能力；速度和睡眠用覆盖层自己的小面板，不再依赖桌面 sheet。 */
function mtPcCurrent() {
  const show = state.show;
  const ep = state.current;
  if (!show || !ep) return null;
  return { show, ep, slug: show.slug || show.key || '' };
}

function mtPcSheet(title, rows) {
  const host = $('mtPlayerCover');
  if (!host) return;
  const old = $('mtPcSheet');
  if (old) old.remove();
  const sheet = document.createElement('div');
  sheet.id = 'mtPcSheet';
  sheet.className = 'mt-pcs';
  sheet.innerHTML = '<div class="mt-pcs-scrim" data-pcs-close></div>' +
    '<div class="mt-pcs-panel"><h3>' + esc(title) + '</h3>' +
    rows.map((row, i) => '<button type="button" class="mt-pcs-row' + (row.on ? ' on' : '') + '" data-pcs="' + i + '">' +
      '<span>' + esc(row.label) + '</span>' + (row.on ? '<i>当前</i>' : '') + '</button>').join('') +
    '</div>';
  host.appendChild(sheet);
  /* 关闭先播 240ms 退场再摘节点（原型 mSheetOut）；直接 remove 会让浮层瞬间消失 */
  const closeSheet = () => {
    if (sheet.classList.contains('mt-pcs-out')) return;
    sheet.classList.add('mt-pcs-out');
    setTimeout(() => sheet.remove(), 240);
  };
  sheet.addEventListener('click', event => {
    if (event.target.closest('[data-pcs-close]')) { closeSheet(); return; }
    const rowEl = event.target.closest('[data-pcs]');
    if (!rowEl) return;
    const row = rows[Number(rowEl.dataset.pcs)];
    closeSheet();
    if (row && row.run) { try { row.run(); } catch (err) { console.error(err); } }
  });
}

const MT_PC_RATES = [0.8, 1, 1.2, 1.5, 1.8, 2];

function mtPcAction(kind) {
  const cur = mtPcCurrent();
  const toEp = () => {
    if (!cur) { showToast('还没有正在播放的单集', 1600); return; }
    navigate('episode/' + encodeURIComponent(cur.slug) + '/' + encodeURIComponent(cur.ep.id));
  };
  if (kind === 'more') { toEp(); return; }
  /* 章节 / 队列：原型（pv-cover 的 .chips）里都是**盖在播放器上的浮层**，
     点了不该把人踢回单集页 / 队列页——原来这两颗 chip 直接 navigate 走，播放页当场关掉，
     只能靠迷你条回去（模拟器实测）。 */
  if (kind === 'chapter') {
    if (!cur) { showToast('还没有正在播放的单集', 1600); return; }
    const chapters = Array.isArray(cur.ep.chapters) ? cur.ep.chapters : [];
    if (!chapters.length) { showToast('这一集没有章节数据', 1600); return; }
    const now = Number(audio && audio.currentTime) || 0;
    let curIdx = 0;
    chapters.forEach((chapter, i) => { if (now + 0.5 >= Number(chapter.start || chapter.t || 0)) curIdx = i; });
    mtPcSheet('章节', chapters.map((chapter, i) => {
      const at = Math.max(0, Number(chapter.start || chapter.t || 0) || 0);
      return {
        label: fmt(at) + '  ' + (chapter.title || chapter.name || ('第 ' + (i + 1) + ' 章')),
        on: i === curIdx,
        run: () => {
          try { audio.currentTime = Math.min(at, Number.isFinite(audio.duration) ? audio.duration : at); } catch (err) {}
          mtPlayerSync();
        },
      };
    }));
    return;
  }
  if (kind === 'queue') {
    const items = Array.isArray(app.queue) ? app.queue : [];
    if (!items.length) { showToast('队列是空的。在单集页点「加入队列」，或在播客页的单集行点「队列」', 1600); return; }
    mtPcSheet('接下来播放（' + items.length + '）', items.slice(0, 20).map(item => ({
      label: item.title || item.ep || '(无标题)',
      run: () => {
        // 和队列页的行走同一条 playTarget：失败要说话，别让点了像没反应
        const target = playTarget(item.key, item.ep);
        if (!target || !target.ok) { notifyPlayTargetFailure(target || {}); return; }
        mtPlayerSync();
      },
    })));
    return;
  }
  if (kind === 'rate') {
    const now = Number(audio && audio.playbackRate) || 1;
    mtPcSheet('播放速度', MT_PC_RATES.map(rate => ({
      label: (Math.round(rate * 100) / 100) + '×',
      on: Math.abs(now - rate) < 0.01,
      run: () => { applyRate(rate); showToast('播放速度 ' + rate + '×', 1600); },
    })));
    return;
  }
  if (kind === 'sleep') {
    const quick = [['15', '15 分钟'], ['30', '30 分钟'], ['45', '45 分钟'], ['60', '60 分钟'], ['end', '本集结束'], ['off', '关闭睡眠定时']];
    mtPcSheet('睡眠定时', quick.map(([value, label]) => ({
      label,
      run: () => {
        // 真入口有两处：设置页「睡眠定时」那排 chip（#sleepOptions [data-sleep]），以及
        // 桌面 dock 的循环键（手机端被 CSS 藏掉）。旧路径找的 [data-sleep-quick] 在整套
        // 标记里根本不存在 —— 点了只会弹「入口不可用」，睡眠芯片等于空响（门禁实测）。
        const chip = document.querySelector('[data-sleep-quick="' + value + '"]')
          || document.querySelector('#sleepOptions [data-sleep="' + value + '"]');
        if (chip) { chip.click(); return; }
        const setSleep = lazyFn('10-desktop-bridge-tail', 'setSleep');
        if (typeof setSleep === 'function') { setSleep(value); return; }
        showToast('睡眠定时入口不可用', 1600);
      },
    })));
    return;
  }
  if (!cur) { showToast('还没有正在播放的单集', 1600); return; }
  if (kind === 'translate') { mtSetReaderMode(true); return; }
  if (kind === 'download') {
    Promise.resolve(downloadEpisode(cur.show, cur.ep))
      .then(() => showToast('已开始下载', 1600))
      .catch(() => showToast('下载失败', 1600));
    return;
  }
  if (kind === 'share') {
    const link = location.origin + location.pathname + '#/episode/' + encodeURIComponent(cur.slug) + '/' + encodeURIComponent(cur.ep.id);
    Promise.resolve(copyPlain(link))
      .then(() => showToast('链接已复制', 1600))
      .catch(() => showToast('复制失败', 1600));
    return;
  }
  if (kind === 'star') {
    const on = toggleFavorite(cur.slug, cur.ep.id);
    const label = document.querySelector('[data-mtpc-action="star"] span');
    if (label) label.textContent = on ? '已收藏' : '收藏';
    showToast(on ? '已加入收藏' : '已取消收藏', 1600);
  }
}

// 二级页/首页里那些「重绘就换节点」的按钮，统一用 document 级代理（只绑一次）。
/* 「添加播客」的唯一入口还是桌面侧栏那颗按钮，手机大标题里的 ＋ 只是
   同一动作的第二个门脸；找不到入口就什么也不做，别让点击变成空响。 */
function mtOpenAddFeed() {
  const add = document.querySelector('[data-action="add-feed"], #sidebarAdd, [data-add-feed]');
  if (add) add.click();
  return !!add;
}

function mtBindSectionDelegates() {
  if (!document.body.dataset.mtReadEp) {
    document.body.dataset.mtReadEp = '1';
    // 捕获阶段：单集页里别的模块会在冒泡阶段 stopPropagation，冒泡监听收不到这一下。
    document.addEventListener('click', event => {
      if (event.target.closest('[data-read-episode]')) mtOpenReaderForCurrentEpisode();
    }, true);
  }
  // 首页空态的三步引导：1/2 都走「添加 RSS」，3 去发现页。
  // 绑定标记不能写成 data-mt-onboard —— body 上挂了这个属性后，closest() 会让
  // 页面上任何一次点击都命中 body，于是点底栏也会弹「添加播客」。
  if (!document.body.dataset.mtOnboardBound) {
    document.body.dataset.mtOnboardBound = '1';
    document.addEventListener('click', event => {
      const step = event.target.closest('[data-mt-onboard]');
      if (!step || step === document.body) return;
      const kind = step.dataset.mtOnboard;
      if (kind === 'discover') { try { navigate('discover'); } catch (err) {} return; }
      if (kind !== 'builtin' && kind !== 'rss') return;
      mtOpenAddFeed();
    });
  }
  // 大标题右侧的 ＋（播客库、电台）：和空态引导第 2 步是同一个动作。
  // 原来只画了图标没接动作，点了没反应。
  if (!document.body.dataset.mtAddBound) {
    document.body.dataset.mtAddBound = '1';
    document.addEventListener('click', event => {
      if (!event.target.closest('[data-mtadd]')) return;
      mtOpenAddFeed();
    });
  }
  // 「画了但没人接」的控件统一在这里收口（2026-12-06 第七轮清单）。
  // 这些按钮所在的 host 会被 07 的 renderXxx 整块 innerHTML 重写，挂在 host 上的监听器
  // 会跟着节点一起消失（节目页就是这么整页点不动的）；一律 document 级委托 + 一次注册。
  if (!document.body.dataset.mtPageCtl) {
    document.body.dataset.mtPageCtl = '1';
    document.addEventListener('click', event => {
      const el = event.target;
      if (!el || !el.closest) return;
      const libChipBtn = el.closest('[data-libchip]');
      if (libChipBtn) { libChip = libChipBtn.dataset.libchip; paintLibraryMobile(); return; }
      const libViewBtn = el.closest('[data-libview]');
      if (libViewBtn) {
        libView = libViewBtn.dataset.libview === 'list' ? 'list' : 'grid';
        paintHomeHead('library');
        paintLibraryMobile();
        return;
      }
      const discChipBtn = el.closest('[data-discchip]');
      if (discChipBtn) { discChip = discChipBtn.dataset.discchip; paintDiscoverMobile(); return; }
      /* 排行榜标题右侧那颗：以前写死 data-route="search"，一点就落到搜索页
         （用户报「排行榜点击是其他页面」）。现在开榜单浮层，不换页。 */
      if (el.closest('[data-mtchart="open"]')) { mtChartSheetOpen(true); return; }
      /* 「去启用文字稿模块」这类直达某组设置的按钮：先换页再等设置页长出那一组。 */
      const paneGo = el.closest('[data-mt-pane]');
      if (paneGo) { mtGotoSettingsPane(paneGo.dataset.mtPane); return; }
      const podMore = el.closest('.mp-podmore');
      if (podMore) {
        const body = podMore.closest('.mt-home-body');
        const desc = body && body.querySelector('.mp-poddesc');
        if (desc) { desc.textContent = String(showByKey(mtHashArgs()[1])?.description || ''); podMore.remove(); }
        return;
      }
      const podFilter = el.closest('[data-pod-filter]');
      if (podFilter) {
        app.epFilter = podFilter.dataset.podFilter;
        paintPodcastMobile();
        return;
      }
      if (el.closest('[data-pod-play]')) { mtPlayLatestOfShow(); return; }
      const chap = el.closest('[data-mtchap]');
      if (chap) { mtSeekChapter(chap); return; }
      const day = el.closest('[data-stday]');
      if (day) { mtStatsDay(day); }
    });
  }
  mtBindQueueDrag();
}

/* 节目页「最新一集」：playTarget 只验「还在不在」，真正起播是 10 的 playEpisode。 */
function mtPlayLatestOfShow() {
  const slug = mtHashArgs()[1] || '';
  const show = showByKey(slug);
  const ep = show && episodesOf(show)[0];
  if (!ep) { showToast('这档节目还没有单集。'); return; }
  const target = playTarget(slug, ep.id);
  if (!target.ok) { notifyPlayTargetFailure(target); return; }
  try {
    const start = lazyFn('10-desktop-bridge-tail', 'playEpisode');
    if (start) start(slug, ep.id);
  } catch (err) {}
}

/* 单集页章节行：同一集直接跳，别的集先起播再落到该时间点。
   不用 05 的 seekChapter(i)：它读的是 state.chapters，只在「正在播这一集」时才有值。 */
function mtSeekChapter(btn) {
  const parts = mtHashArgs();
  const slug = parts[1] || '';
  const epId = parts.slice(2).join('/');
  const start = Math.max(0, Number(btn.dataset.mtchapStart) || 0);
  const cur = state.current || {};
  const curShow = state.show || {};
  const same = String(cur.id || '') === epId && String(curShow.slug || '') === slug;
  if (same) {
    try { audio.currentTime = start; audio.play().catch(() => {}); } catch (err) {}
    return;
  }
  const target = playTarget(slug, epId);
  if (!target.ok) { notifyPlayTargetFailure(target); return; }
  try {
    const play = lazyFn('10-desktop-bridge-tail', 'playEpisode');
    if (play) play(slug, epId, start);
  } catch (err) {}
}

/* 统计页「点一天看明细」：这一天的收听记录按时间倒序列出来。 */
function mtStatsDay(btn) {
  const ts = Number(btn.dataset.stday) || 0;
  const host = btn.closest('.mt-home-body') || document;
  const week = btn.closest('.st-week');
  let box = host.querySelector('#mtStDay');
  const same = box && !box.hidden && box.dataset.day === String(ts);
  host.querySelectorAll('.st-day.sel').forEach(el => el.classList.remove('sel'));
  if (!box) {
    box = document.createElement('div');
    box.id = 'mtStDay';
    box.className = 'st-detail';
    (week && week.parentElement ? week.parentElement : host).appendChild(box);
  }
  if (same) { box.hidden = true; box.dataset.day = ''; return; }
  const all = readAllProgress();
  const rows = Object.entries(all)
    .map(([key, rec]) => Object.assign({ key }, rec))
    .filter(rec => Number(rec.at) >= ts && Number(rec.at) < ts + 86400000)
    .sort((a, b) => Number(b.at) - Number(a.at));
  const d = new Date(ts);
  box.dataset.day = String(ts);
  box.hidden = false;
  btn.classList.add('sel');
  box.innerHTML = '<div class="st-detail-h">' + (d.getMonth() + 1) + '月' + d.getDate() + '日 · ' +
    (rows.length ? rows.length + ' 条记录' : '没有记录') + '</div>' +
    (rows.length ? rows.slice(0, 8).map(rec =>
      '<div class="st-detail-row"><span class="st-detail-t">' + esc(rec.title || '（无标题）') + '</span>' +
      '<span class="st-detail-s">' + esc(rec.show || rec.key || '') + '</span>' +
      '<span class="st-detail-h2">' + Math.max(1, Math.round((Number(rec.t) || 0) / 60)) + ' 分钟</span></div>').join('')
      : '<div class="mp-empty" style="padding:10px 0">这一天没有收听记录。</div>');
}

/* 队列拖动重排：拖的是 DOM，松手时才按 DOM 顺序回写 app.queue 并持久化，
   中途不重绘（重绘会把正在拖的节点换掉，pointermove 就断了）。 */
function mtBindQueueDrag() {
  if (document.body.dataset.mtQdrag) return;
  document.body.dataset.mtQdrag = '1';
  document.addEventListener('pointerdown', event => {
    const handle = event.target.closest ? event.target.closest('.mp-qdrag') : null;
    if (!handle) return;
    const row = handle.closest('.mp-qrow');
    /* 每行外面还套着 .mp-swipe（左滑露「移除」用），移动的必须是这层壳，不是行本身。
       其他页面（单集章节等）的 .mp-qrow 没有这层壳，不参与拖动重排。 */
    const cell = row && row.parentElement && row.parentElement.classList.contains('mp-swipe') ? row.parentElement : null;
    const host = cell && cell.parentElement;
    if (!cell || !host) return;
    event.preventDefault();
    const cells = () => [...host.children].filter(el => el.classList.contains('mp-swipe'));
    const rows = () => [...host.querySelectorAll('.mp-qrow')];
    let moved = false;
    row.classList.add('is-dragging');
    const move = ev => {
      moved = true;
      const y = ev.clientY;
      let before = null;
      for (const other of cells()) {
        if (other === cell) continue;
        const box = other.getBoundingClientRect();
        if (y < box.top + box.height / 2) { before = other; break; }
      }
      if (before) host.insertBefore(cell, before);
      else host.appendChild(cell);
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      row.classList.remove('is-dragging');
      if (!moved) return;
      const queue = Array.isArray(app.queue) ? app.queue.slice() : [];
      const next = rows().map(el => queue[Number(el.dataset.qidx)]).filter(Boolean);
      if (next.length === queue.length) {
        app.queue = next;
        try { const save = lazyFn('07-routes-pages', 'saveQueue'); if (save) save(); } catch (err) {}
      }
      paintQueueMobile();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  });
}

function mtBindPlayerCover() {
  mtEnsurePlayerCover();
  mtPlayerSync();
  mtBindReader();
}

/* ---------- 单集页（1:1 对齐原型 episode()） ----------
   居中大封面 130 + 标题 + 元信息 + 播放/读文字稿 + 四个小 chip + 章节白卡。 */
function paintEpisodeMobile() {
  if (!isMobile()) return;
  const view = $('episodeView');
  if (!view) return;
  const parts = mtHashArgs();
  const slug = parts[1] || '';
  const epId = parts.slice(2).join('/');
  const show = showByKey(slug);
  if (!show) return;
  const ep = episodesOf(show).find(item => item.id === epId);
  if (!ep) return;
  view.classList.add('mt-native');
  let host = $('mtEpisodeBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtEpisodeBody';
    host.className = 'mt-home-body';
    view.appendChild(host);
  }
  host.hidden = false;

  let date = '';
  if (ep.date) {
    const d = new Date(ep.date);
    if (!isNaN(d.getTime())) date = (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  const dur = mpDur(ep.duration);
  const chapters = Array.isArray(ep.chapters) ? ep.chapters : [];
  const fav = isFavorite(show.slug, ep.id);
  // 节目说明：原型 ep-sec「节目说明」卡，正文取 feed 里的 description（去标签后原样排）
  const shownotes = String(ep.description || ep.summary || show.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  // 文字稿预览：有 transcript 才渲染骨架，正文异步取回来再填（原型 3 句 + 读全文）
  const hasTx = !!(ep.transcript && ep.transcript.url);

  host.innerHTML =
    '<div class="mp-eph">' + coverHTML(show, 'mp-epart', 128) + '</div>' +
    '<h1 class="mp-ephead">' + esc(ep.title || '(无标题)') + '</h1>' +
    '<div class="mp-epsub">' + esc([show.name, date, dur, chapters.length ? chapters.length + ' 章' : ''].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="mp-epbig">' +
      '<button type="button" class="mp-btn big primary" data-play-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + MP_PLAY + '播放</button>' +
      '<button type="button" class="mp-btn big soft" data-read-episode="1">' + MP_BOOKTXT + '读文字稿</button>' +
    '</div>' +
    '<div class="mp-epchips">' +
      '<button type="button" class="mp-chip" data-queue-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + mtRdIcon('queue') + '加入队列</button>' +
      /* 「加入列表」走 10 层的 data-list-episode → addToPlaylistDialog（手机上是底部浮层）：
         收听模式页的「播放列表」小节文案指向这颗按钮，桌面的「＋ 列表」在手机壳里没有，
         空态写「＋ 列表」就是又一处文案说的事界面上没有。 */
      '<button type="button" class="mp-chip" data-list-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + mtRdIcon('list') + '加入列表</button>' +
      '<button type="button" class="mp-chip" data-offline-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + mtRdIcon('download') + '下载</button>' +
      '<button type="button" class="mp-chip" data-fav-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + mtRdIcon('star') + (fav ? '已收藏' : '收藏') + '</button>' +
      '<button type="button" class="mp-chip" data-copy-link data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + mtRdIcon('share') + '分享</button>' +
    '</div>' +
    (true ? '<section class="mp-sec mp-sec-pad"><div class="mp-head"><h2>章节</h2></div>' +
      '<div class="mp-chapters">' + (chapters.length ? chapters.map((chapter, index) => {
        const at = Math.max(0, Math.round(Number(chapter.start || chapter.t || 0) || 0));
        // 原型是 <button data-act="seek">：点一下跳到该时间点。原来是 <div>，永远点不动。
        return '<button type="button" class="mp-chap" data-mtchap="' + index + '" data-mtchap-start="' + at + '">' +
          '<span class="mp-chap-num">' + (index + 1) + '</span>' +
          '<span class="mp-chap-name">' + esc(chapter.title || chapter.name || '') + '</span>' +
          '<span class="mp-chap-time">' + esc(fmt(at) || '0:00') + '</span></button>';
      }).join('')
        : '<div class="mp-chap empty"><span class="mp-chap-name">这一集没有标注章节</span></div>') +
      '</div></section>' : '') +
    (hasTx ? '<section class="mp-sec mp-sec-pad" id="mtEpTx"><div class="mp-head"><h2>文字稿</h2>' +
      '<button type="button" class="mp-more" data-read-episode="1">读全文</button></div>' +
      '<div class="mp-tx" id="mtEpTxBody"></div></section>' : '') +
    (shownotes ? '<section class="mp-sec mp-sec-pad"><div class="mp-head"><h2>节目说明</h2></div>' +
      '<div class="mp-shownotes">' + esc(shownotes) + '</div></section>' : '');

  if (hasTx) {
    try {
      const load = lazyFn('05-transport-transcript-nav', 'readTranscriptDoc');
      Promise.resolve(load ? load(show, ep) : null).then(res => {
        const body = host.querySelector('#mtEpTxBody');
        if (!body) return;
        const segs = (res && res.doc && Array.isArray(res.doc.segments) ? res.doc.segments : [])
          .filter(seg => seg && (seg.text || seg.en));
        if (!segs.length) { const sec = body.closest('.mp-sec'); if (sec) sec.remove(); return; }
        body.innerHTML = segs.slice(0, 3).map(seg =>
          '<div class="mp-txline"><div class="mp-txq">' + esc(seg.en || seg.text || '') + '</div>' +
          (seg.zh ? '<div class="mp-txzh">' + esc(seg.zh) + '</div>' : '') + '</div>').join('');
      }).catch(() => {});
    } catch (err) {}
  }
}

const MP_BOOKTXT = '<svg class="mp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h6a3 3 0 0 1 3 3v10a2 2 0 0 0-2-2H4z"/><path d="M20 5.5h-6a3 3 0 0 0-3 3v10a2 2 0 0 1 2-2h7z"/></svg>';

function bindEpisodeMobile(host) {
  // 改由 document 级代理绑定（见 initMobileShell）：单集页每次重绘会换掉 host 节点，
  // 挂在 host 上的监听器会跟着丢，点「读文字稿」就只剩默认行为。
  if (host) host.dataset.mtEpisodeBound = '1';
}

function mtOpenReaderForCurrentEpisode() {
  const parts = mtHashArgs();
  const slug = parts[1] || '';
  const epId = parts.slice(2).join('/');
  // 先校验再起播：playTarget 只验「这一集还在不在」，真正切集是 playEpisode。
  // 以前只调 playTarget 就开 reader，结果打开的永远是上一集（朗读的是别的节目）。
  const target = playTarget(slug, epId);
  if (!target.ok) { notifyPlayTargetFailure(target); return; }
  try {
    const start = lazyFn('10-desktop-bridge-tail', 'playEpisode');
    if (start) start(slug, epId);
  } catch (err) {}
  mtSetReaderMode(true);
}

/* ---------- 节目页（1:1 对齐原型 podcast()） ----------
   封面 96 + 名称/分类/两个主按钮 → 简介收三段 + 展开 → chips → 单集白卡列表。 */
/* 原型节目页元信息是「主播 · 更新频率」（.ph-m）；本地源没有主播时退回分类 + 集数。 */
function podMetaLine(show) {
  const bits = [];
  if (show.author) bits.push(String(show.author).trim());
  if (show.frequency) bits.push(show.frequency);
  if (!bits.length) {
    const cat = mtShowCats(show)[0];
    if (cat) bits.push(cat);
    if (show.episode_count) bits.push(show.episode_count + ' 集');
  }
  return bits.join(' · ') || '播客';
}

function episodeCardHTML(show, ep) {
  const rec = readAllProgress()[show.slug + ':' + ep.id];
  const pct = rec && rec.d ? Math.min(100, Math.round((rec.t / rec.d) * 100)) : 0;
  const played = isPlayed(show.slug, ep.id);
  const offline = app.offline && app.offline.get(offlineKeyGuess(show, ep));
  let date = '';
  if (ep.date) {
    const d = new Date(ep.date);
    if (!isNaN(d.getTime())) date = (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  return '<article class="mp-epcard" data-open-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' +
    '<div class="mp-epmeta">' + esc([date, mpDur(ep.duration || (rec && rec.d))].filter(Boolean).join(' · ')) + '</div>' +
    '<h3 class="mp-eptitle">' + esc(ep.title || '(无标题)') + '</h3>' +
    '<div class="mp-epbadges">' +
      (ep.transcript || ep.hasTranscript ? '<span class="mp-badge">有文字稿</span>' : '') +
      (offline ? '<span class="mp-badge">已下载</span>' : '') +
      (played ? '<span class="mp-badge">已听完</span>' : '') +
    '</div>' +
    (pct ? '<div class="mp-epprog"><i style="width:' + pct + '%"></i></div>' : '') +
    '<div class="mp-epacts">' +
      '<button type="button" class="mp-epbtn play" data-play-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">' + MP_PLAY + '播放</button>' +
      '<button type="button" class="mp-epbtn soft" data-queue-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '">队列</button>' +
      '<button type="button" class="mp-epmore" data-open-episode data-key="' + esc(show.slug) + '" data-ep="' + esc(ep.id) + '" aria-label="更多">···</button>' +
    '</div></article>';
}

function offlineKeyGuess(show, ep) {
  try {
    const fn = lazyFn('05-transport-transcript-nav', 'offlineKeyOf');
    return fn ? fn(show, ep) : '';
  } catch (err) { return ''; }
}

function paintPodcastMobile() {
  if (!isMobile()) return;
  const view = $('podcastView');
  if (!view) return;
  const slug = mtHashArgs()[1] || '';
  const show = showByKey(slug);

  if (!show) return;
  view.classList.add('mt-native');
  let host = $('mtPodcastBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtPodcastBody';
    host.className = 'mt-home-body';
    view.appendChild(host);
  }
  host.hidden = false;

  const subscribed = isSubscribed(show.slug);
  let episodes = episodesOf(show);
  const filter = app.epFilter || 'all';
  const q = '';
  if (filter === 'unplayed') episodes = episodes.filter(ep => !isPlayed(show.slug, ep.id));
  if (filter === 'played') episodes = episodes.filter(ep => isPlayed(show.slug, ep.id));
  if (filter === 'offline') episodes = episodes.filter(ep => app.offline && app.offline.get(offlineKeyGuess(show, ep)));
  const desc = String(show.description || '').trim();
  const shownDesc = desc.length > 120 ? desc.slice(0, 120) + '…' : desc;

  host.innerHTML =
    '<div class="mp-podhead">' +
      coverHTML(show, 'mp-podart', 104) +
      '<div class="mp-podtext"><h2>' + esc(show.name || '') + '</h2>' +
        '<div class="mp-podmeta">' + esc(podMetaLine(show)) + '</div>' +
        '<div class="mp-podacts">' +
          '<button type="button" class="mp-btn primary" data-pod-play>' + MP_PLAY + '最新一集</button>' +
          '<button type="button" class="mp-btn soft' + (subscribed ? ' on' : '') + '" data-sub-toggle="' + esc(show.slug) + '">' + (subscribed ? '已订阅' : '订阅') + '</button>' +
        '</div></div>' +
    '</div>' +
    (desc ? '<p class="mp-poddesc">' + esc(shownDesc) + '</p>' + (desc.length > 120 ? '<button type="button" class="mp-podmore">展开</button>' : '') : '') +
    '<div class="mp-chips mp-podchips">' +
      [['all', '最新'], ['earliest', '最早'], ['unplayed', '未听'], ['offline', '已下载']].map(([key, label]) =>
        '<button type="button" class="mp-chip' + (filter === key ? ' on' : '') + '" data-pod-filter="' + key + '">' + label + '</button>').join('') +
      '<button type="button" class="mp-chip icon" data-route="search" aria-label="搜索">' + MP_SEARCH + '</button>' +
    '</div>' +
    '<div class="mp-eplist">' + (episodes.length ? episodes.map(ep => episodeCardHTML(show, ep)).join('') : '<div class="mp-empty">这档节目还没有单集。</div>') + '</div>';

  host.dataset.build = slug + '|' + app.epFilter;
}

/* 节目页的点击不再挂在这里：07 的 renderPodcast() 会把 #mtPodcastBody 整块 innerHTML
   重写，旧 host 带着监听器一起被丢掉（整页按钮点不动就是这么来的）。
   现在统一由 mtBindSectionDelegates() 的 document 委托接手。 */

/* ---------- 阅读页（原型 reader：收起行 + 分段 + 句级正文 + 浮起控制条） ----------
   正文仍由字幕内核写 #transcript（不复制一份渲染），这里只补手机端的壳：
   顶部收起行 / 五个分段 / 面板（笔记、书签、生词、章节）。 */
const MT_RD_TABS = [['text', '文字稿'], ['notes', '笔记'], ['marks', '书签'], ['vocab', '生词'], ['series', '章节']];
let mtReaderTab = 'text';
let mtReaderOpen = false;

function mtRdIcon(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
}

function mtRdCurrentEpisode() {
  const cur = state.current || {};
  const show = state.show || {};
  return { cur, show };
}

/* ---------- 收藏当前句（书签） ----------
   书签页的文案一直写着「在句子上点 ☆ 收藏当前句」，但手机阅读页从来没有这个入口：
   桌面那条 `<button data-rail-action="bookmark">` 在手机被 CSS 整块藏掉，于是书签
   列表只能看、没法新增（页面文案指向的是不存在的按钮）。这里按**眼前这一句**取：
   JSON 文字稿和实时 ASR 是两份句表，state.cues 里未必是屏幕上那句。 */
const MT_BOOKMARK_KEY = layerObject('05-transport-transcript-nav', 'BOOKMARK_KEY');

function mtRdCueInfo() {
  const node = document.querySelector('#transcript .cue.active') || document.querySelector('#transcript .cue');
  if (node) {
    const en = node.querySelector('span[lang="en"]') || node.querySelector('.cue-text');
    const zh = node.querySelector('.zh, .cue-zh');
    const stamp = node.querySelector('.stamp');
    let t = -1;
    const m = stamp ? /(\d+):(\d+)/.exec(stamp.textContent || '') : null;
    if (m) t = Number(m[1]) * 60 + Number(m[2]);
    if (t < 0 && node.dataset && node.dataset.t !== undefined) t = Math.round(Number(node.dataset.t) || 0);
    if (t < 0) t = Math.round(Number(audio && audio.currentTime) || 0);
    return { text: en ? en.textContent.trim() : '', zh: zh ? zh.textContent.trim() : '', t };
  }
  const cue = (state.cues || [])[state.activeCue] || (state.cues || [])[0];
  if (!cue) return null;
  return { text: cue.text || '', zh: cue.zh || '', t: Math.round((Number(cue.start) || 0) + (Number(state.offset) || 0)) };
}

function mtRdBookmarkAt(info) {
  const show = state.show;
  const ep = state.current;
  if (!show || !ep || !info) return false;
  return (app.bookmarks || []).some(item => item.key === show.slug && item.ep === ep.id && Math.abs(Number(item.t) - info.t) <= 2);
}

function mtRdToggleBookmark() {
  const show = state.show;
  const ep = state.current;
  if (!show || !ep) { showToast('先播放一集。', 1600); return false; }
  const info = mtRdCueInfo();
  if (!info || !info.text) { showToast('当前没有可收藏的句子。', 1600); return false; }
  const id = show.slug + '|' + ep.id + '|' + info.t;
  const index = (app.bookmarks || []).findIndex(item => item.id === id);
  if (index >= 0) {
    app.bookmarks.splice(index, 1);
    writeJSON(MT_BOOKMARK_KEY, app.bookmarks);
    showToast('已移除书签。', 1600);
    return false;
  }
  app.bookmarks.unshift({
    id, key: show.slug, ep: ep.id, show: show.name || '', title: ep.title || '',
    t: info.t, en: info.text, zh: info.zh || '', at: Date.now(),
  });
  writeJSON(MT_BOOKMARK_KEY, app.bookmarks);
  showToast('已收藏当前句。', 1600);
  return true;
}

function mtReaderEnsure() {
  const reader = document.querySelector('.reader');
  if (!reader) return null;
  let chrome = $('mtReaderChrome');
  if (chrome) return chrome;
  chrome = document.createElement('div');
  chrome.id = 'mtReaderChrome';
  chrome.className = 'mt-rd';
  chrome.innerHTML =
    '<div class="mt-rd-top">' +
      '<button type="button" class="mt-rd-ib" data-rd-collapse aria-label="收起阅读页">' + mtRdIcon('chev-d') + '</button>' +
      '<div class="mt-rd-title" id="mtRdTitle"></div>' +
      '<button type="button" class="mt-rd-ib" data-rd-find aria-label="查找">' + mtRdIcon('search') + '</button>' +
      '<button type="button" class="mt-rd-ib" data-rd-type aria-label="阅读设置">' + mtRdIcon('aa') + '</button>' +
      '<button type="button" class="mt-rd-ib" data-rd-more aria-label="更多">' + mtRdIcon('more') + '</button>' +
    '</div>' +
    '<div class="mt-rd-tabs">' + MT_RD_TABS.map(item =>
      '<button type="button" class="mt-rd-tab' + (mtReaderTab === item[0] ? ' on' : '') + '" data-rd-tab="' + item[0] + '">' + item[1] + '</button>').join('') + '</div>' +
    '<div class="mt-rd-panel" id="mtRdPanel" hidden></div>';
  reader.insertBefore(chrome, reader.firstChild);
  chrome.addEventListener('click', mtReaderClick);
  return chrome;
}

function mtReaderClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.rdCollapse !== undefined) { mtSetReaderMode(false); return; }
  if (button.dataset.rdFind !== undefined) { mtRdSheetOpen('find'); return; }
  if (button.dataset.rdType !== undefined) { mtRdSheetOpen('type'); return; }
  if (button.dataset.rdMore !== undefined) { mtRdSheetOpen('more'); return; }
  /* 面板空态里的出口（「去开启插件」）：阅读层是叠加层，不先收起会盖住设置页。 */
  if (button.dataset.mtPane) {
    event.stopPropagation();
    mtSetReaderMode(false);
    mtGotoSettingsPane(button.dataset.mtPane);
    return;
  }
  if (button.dataset.rdTab) { mtReaderTab = button.dataset.rdTab; mtReaderPaint(); return; }
  if (button.dataset.rdSeek !== undefined) {
    const target = Number(button.dataset.rdSeek) || 0;
    const el = document.getElementById('audio');
    const now = el ? Number(el.currentTime) || 0 : 0;
    try { seekBy(target - now); } catch (err) {}
    return;
  }
}

/* ---------- 阅读页顶栏三颗按钮 → 手机端底部浮层（原型 reader 的 find / type / more） ----------
   旧实现三条路全废：🔍 调 lazyFn('05-transcript-nav', …)，模块 id 少一个 ‑transport‑，
   永远排在被等队列里 → 点了没反应；Aa 直接 navigate('settings') 把阅读页关掉；
   ⋯ 去点桌面 dock 的 #dockToolsBtn —— 打开的是桌面「播放工具」13 块瓦片（原型里根本没有），
   而且那次点击还会继续冒泡到 document 的「点外部关闭」监听上，面板当场又关掉。
   现在三颗都开本页自己的 sheet：标题 + 分组行，动作全接真能力。 */
const MT_RD_SERIF = '"Iowan Old Style","Palatino Linotype",Georgia,"Songti SC","Noto Serif SC",serif';
const MT_RD_SANS = '-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
const MT_RD_TYPE_KEY = 'myt-rd-type';
const MT_RD_TYPE_DEFAULT = { fs: 17, lh: 1.55, serif: true, zoom: true };
let mtRdSheetEl = null;
let mtRdType = null;

function mtRdTypeState() {
  if (mtRdType) return mtRdType;
  mtRdType = { ...MT_RD_TYPE_DEFAULT };
  try {
    const saved = readJSON(MT_RD_TYPE_KEY, null);
    if (saved && typeof saved === 'object') {
      if (Number.isFinite(Number(saved.fs))) mtRdType.fs = Math.min(24, Math.max(14, Number(saved.fs)));
      if (Number.isFinite(Number(saved.lh))) mtRdType.lh = Math.min(2.1, Math.max(1.3, Number(saved.lh)));
      if (typeof saved.serif === 'boolean') mtRdType.serif = saved.serif;
      if (typeof saved.zoom === 'boolean') mtRdType.zoom = saved.zoom;
    }
  } catch (err) {}
  return mtRdType;
}

/* 排版偏好落在 .reader 上（不是 :root）：只改这一层，壳层和其它页面的 --serif 不受影响。 */
function mtRdTypeApply(persist) {
  const cfg = mtRdTypeState();
  const reader = document.querySelector('.reader');
  const host = reader || document.documentElement;
  host.style.setProperty('--mt-rd-fs', cfg.fs + 'px');
  host.style.setProperty('--mt-rd-fs-on', (cfg.zoom ? cfg.fs + 2 : cfg.fs) + 'px');
  host.style.setProperty('--mt-rd-lh', String(cfg.lh));
  host.style.setProperty('--serif', cfg.serif ? MT_RD_SERIF : MT_RD_SANS);
  if (persist) writeJSON(MT_RD_TYPE_KEY, cfg);
}

function mtRdSheetClose() {
  if (!mtRdSheetEl) return;
  const sheet = mtRdSheetEl;
  mtRdSheetEl = null;
  /* 进场走关键帧，退场先播 mt-sht-out 再摘节点（和 mt-pcs 同一套节奏） */
  sheet.classList.add('mt-sht-out');
  setTimeout(() => sheet.remove(), 260);
}

function mtRdSheetHost(title, body) {
  mtRdSheetClose();
  const sheet = document.createElement('div');
  sheet.className = 'mt-sht';
  sheet.innerHTML =
    '<div class="mt-sht-scrim" data-mt-sht-close></div>' +
    '<div class="mt-sht-panel" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="mt-sht-grab"></div>' +
      '<div class="mt-sht-head"><h3>' + esc(title) + '</h3>' +
        '<button type="button" class="mt-sht-x" data-mt-sht-close aria-label="关闭">' + mtRdIcon('close') + '</button></div>' +
      '<div class="mt-sht-body">' + body + '</div>' +
    '</div>';
  document.body.appendChild(sheet);
  mtRdSheetEl = sheet;
  sheet.addEventListener('click', event => {
    if (event.target.closest('[data-mt-sht-close]')) mtRdSheetClose();
  });
  return sheet;
}

function mtRdSheetRows(rows) {
  return '<div class="mt-sht-list">' + rows.map((row, i) =>
    '<button type="button" class="mt-sht-row' + (row.on ? ' on' : '') + '" data-mt-sht-row="' + i + '">' +
      '<span class="mt-sht-ic">' + row.icon + '</span>' +
      '<span class="mt-sht-grow"><span class="mt-sht-t">' + esc(row.label) + '</span>' +
        (row.sub ? '<span class="mt-sht-m">' + esc(row.sub) + '</span>' : '') + '</span>' +
      (row.value ? '<span class="mt-sht-v">' + esc(row.value) + '</span>' : '') +
    '</button>').join('') + '</div>';
}

function mtRdSheetBindRows(sheet, rows) {
  sheet.addEventListener('click', event => {
    const el = event.target.closest('[data-mt-sht-row]');
    if (!el) return;
    const row = rows[Number(el.dataset.mtShtRow)];
    if (!row) return;
    if (!row.keepOpen) mtRdSheetClose();
    if (row.run) { try { row.run(); } catch (err) { console.error(err); } }
  });
}

const MT_RD_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.2 5.2L20 6.6"/></svg>';

/* 译文档位：both / en / zh 写回 reader.lang（桌面设置页、#dockLangBtn、插件 api.setLang 共用一条偏好），
   然后照阔原生流程重建句表并重画——切到「仅中文」时内核会把句子换成译文、丢掉词级时间戳，
   切回「双语」时再把 zh 挂回英文句下面，这两步只能走 merge，不能只加 CSS 类。 */
function mtRdSetLang(value) {
  const next = ['both', 'en', 'zh'].includes(String(value)) ? String(value) : 'both';
  if (String(mtReaderPrefs.lang) === next) return;
  mtReaderPrefs.lang = next;
  try { mtApplyReader(true); } catch (err) {}
  try {
    if (state.vtt) mtRebuildCues();
    else lazyFn('12-subtitle', 'renderCues')?.();
  } catch (err) { console.error(err); }
  /* 重画后当前句的高亮/滚动要补回来（renderCues 会把 active 清掉） */
  setTimeout(() => { try { mtPaintTranscript(true); } catch (err) {} }, 40);
  showToast(next === 'both' ? '已显示双语' : next === 'zh' ? '只显示中文' : '只显示英文', 1400);
}


function mtRdSheetOpen(kind) {
  if (!isMobile()) return;
  if (kind === 'find') {
    const sheet = mtRdSheetHost('页内查找',
      '<div class="mt-sht-field"><span class="mt-sht-fic">' + mtRdIcon('search') + '</span>' +
      '<input id="mtRdFindInput" type="search" placeholder="在本集文字稿里搜…" autocomplete="off" spellcheck="false" aria-label="在本集文字稿里搜索">' +
      '<span class="mt-sht-cnt" id="mtRdFindCount">—</span></div>' +
      '<div class="mt-sht-list" id="mtRdFindList"><div class="mt-sht-empty">输入关键词，在本集文字稿里查找。</div></div>');
    const input = sheet.querySelector('#mtRdFindInput');
    if (input) {
      input.addEventListener('input', () => mtRdFindPaint(sheet, input.value));
      setTimeout(() => { try { input.focus(); } catch (err) {} }, 260);
    }
    return;
  }
  if (kind === 'type') {
    const cfg = mtRdTypeState();
    const seg = (key, items) => '<div class="mt-sht-seg" data-mt-seg="' + key + '">' + items.map(([value, label]) =>
      '<button type="button" data-mt-seg-v="' + value + '"' + (String(cfg[key]) === String(value) ? ' class="on"' : '') + '>' + label + '</button>').join('') + '</div>';
    /* 译文：原型「译文显示」sheet 的三种读法（并排 / 点按 / 只读英文），
       这里收成三档写入 reader.lang（桌面设置页与 #dockLangBtn 读的是同一条偏好）。 */
    const lang = String(mtReaderPrefs.lang || 'both');
    const hasZh = !!state.zhVtt || (state.cues || []).some(cue => cue && cue.zh);
    const langSeg = '<div class="mt-sht-seg" data-mt-seg="lang">' + [['both', '双语'], ['en', '仅英文'], ['zh', '仅中文']].map(([value, label]) =>
      '<button type="button" data-mt-seg-v="' + value + '"' + (lang === value ? ' class="on"' : '') +
      (value === 'zh' && !hasZh ? ' disabled' : '') + '>' + label + '</button>').join('') + '</div>';
    const sheet = mtRdSheetHost('排版',
      '<div class="mt-sht-opt"><div class="mt-sht-ot"><b>译文</b><span>' + (hasZh ? '英文与中文怎么排' : '这一集还没有中文文字稿') + '</span></div>' + langSeg + '</div>' +
      '<div class="mt-sht-range"><div class="mt-sht-rt"><span>英文字号</span><b id="mtRdFsOut">' + cfg.fs + '</b></div>' +
        '<input id="mtRdFs" type="range" min="14" max="24" step="1" value="' + cfg.fs + '" aria-label="英文字号">' +
        '<div class="mt-sht-ticks"><span>14</span><span>16</span><span>18</span><span>20</span><span>22</span><span>24</span></div></div>' +
      '<div class="mt-sht-opt"><div class="mt-sht-ot"><b>英文字体</b></div>' + seg('serif', [['true', '衬线'], ['false', '无衬线']]) + '</div>' +
      '<div class="mt-sht-opt"><div class="mt-sht-ot"><b>行距</b></div>' + seg('lh', [['1.4', '紧'], ['1.55', '标准'], ['1.9', '松']]) + '</div>' +
      '<div class="mt-sht-opt"><div class="mt-sht-ot"><b>当前句放大</b><span>读到的那一句放大并加竖条</span></div>' +
        '<button type="button" class="mt-sht-sw' + (cfg.zoom ? ' on' : '') + '" id="mtRdZoom" role="switch" aria-checked="' + (cfg.zoom ? 'true' : 'false') + '"><i></i></button></div>');
    const range = sheet.querySelector('#mtRdFs');
    if (range) {
      range.addEventListener('input', () => {
        const cfg2 = mtRdTypeState();
        cfg2.fs = Number(range.value) || MT_RD_TYPE_DEFAULT.fs;
        const out = sheet.querySelector('#mtRdFsOut');
        if (out) out.textContent = cfg2.fs;
        mtRdTypeApply(true);
      });
    }
    sheet.addEventListener('click', event => {
      const btn = event.target.closest('[data-mt-seg-v]');
      if (btn) {
        const key = btn.closest('[data-mt-seg]').dataset.mtSeg;
        if (key === 'lang') {
          if (btn.disabled) { showToast('这一集还没有中文文字稿', 1600); return; }
          mtRdSetLang(btn.dataset.mtSegV);
          btn.closest('[data-mt-seg]').querySelectorAll('button').forEach(node => node.classList.toggle('on', node === btn));
          return;
        }
        const cfg2 = mtRdTypeState();
        cfg2[key] = key === 'serif' ? btn.dataset.mtSegV === 'true' : Number(btn.dataset.mtSegV);
        btn.closest('[data-mt-seg]').querySelectorAll('button').forEach(node => node.classList.toggle('on', node === btn));
        mtRdTypeApply(true);
        return;
      }
      const sw = event.target.closest('#mtRdZoom');
      if (sw) {
        const cfg2 = mtRdTypeState();
        cfg2.zoom = !cfg2.zoom;
        sw.classList.toggle('on', cfg2.zoom);
        sw.setAttribute('aria-checked', String(cfg2.zoom));
        mtRdTypeApply(true);
      }
    });
    return;
  }
  /* more：原谅型里这一屏是 分享 / 下载 / 收藏 / 标记已听 / 加入队列 / 查看单集 / 节目信息。
     每一条都接到已有能力；拿不到当前单集时给一句 toast，不做假行。 */
  const parts = mtHashArgs();
  const slug = parts[1] || '';
  const epId = parts.slice(2).join('/');
  const show = showByKey(slug) || state.show;
  const ep = state.current && state.current.id === epId ? state.current : (show ? episodesOf(show).find(item => item.id === epId) : null);
  if (!show || !ep) { showToast('这一集的信息还没加载好', 1600); return; }
  const favOn = isFavorite(show.slug || slug, epId);
  const cueInfo = mtRdCueInfo();
  const bookmarked = mtRdBookmarkAt(cueInfo);
  const rows = [
    /* 原型这一行是「分享」。桌面那版 shareCurrentCue 是 canvas 画 1080 图再 <a download>，
       Android WebView 里没有 DownloadListener，blob 下载静默失败却照旧弹「分享图已保存」——
       点了像没反应（用户这轮就是在数这种假按钮）。手机端改成复制当前句，粘到哪都能用。 */
    { icon: mtRdIcon('share'), label: '复制当前句', sub: '英文 + 中文 + 本集链接',
      run: () => {
        /* 先在眼前这份文字稿里取（JSON 文字稿和实时 ASR 是两份句表，state.cues 未必是屏幕上那句），
           取不到再退回 state.cues。 */
        const node = document.querySelector('#transcript .cue.active');
        const en = node ? (node.querySelector('span[lang="en"]') || node.querySelector('.cue-text')) : null;
        const zh = node ? node.querySelector('.zh, .cue-zh') : null;
        const cue = (state.cues || [])[state.activeCue];
        const text = en ? [en.textContent.replace(/句级|官网/g, '').trim(), zh ? zh.textContent.trim() : ''].filter(Boolean).join('\n')
          : (cue ? [cue.text, cue.zh].filter(Boolean).join('\n') : '');
        if (!text) { showToast('先播放到一句再复制。', 1600); return; }
        Promise.resolve(copyPlain(text + '\n' + location.href)).then(ok => showToast(ok ? '已复制当前句' : '复制失败，长按句子手动选取', 2000));
      } },
    { icon: mtRdIcon('bookmark'), label: bookmarked ? '移除当前句书签' : '收藏当前句', sub: '书签页按句跳回来', value: bookmarked ? '已收藏' : '',
      run: () => mtRdToggleBookmark() },
    { icon: mtRdIcon('download'), label: '下载到本地',
      sub: ep.offline || ep.local || slug === 'local-files' ? '本集就是本地文件' : '离线缓存这一集',
      run: () => {
        if (ep.offline || ep.local || slug === 'local-files') { showToast('这一集已经在本地了', 1600); return; }
        Promise.resolve(downloadEpisode(show, ep)).then(() => showToast('已开始下载', 1600)).catch(() => showToast('下载失败', 1600));
      } },
    { icon: mtRdIcon('star'), label: favOn ? '取消收藏' : '收藏这一集', value: favOn ? '已收藏' : '',
      run: () => { try { toggleFavorite(show.slug || slug, epId); showToast(favOn ? '已取消收藏' : '已收藏', 1600); } catch (err) {} } },
    { icon: MT_RD_CHECK, label: isPlayed(slug, epId) ? '取消已听' : '标记已听', value: isPlayed(slug, epId) ? '已听' : '',
      run: () => lazyFn('05-transport-transcript-nav', 'markCurrentPlayed')?.() },
    { icon: mtRdIcon('queue'), label: '加入播放队列', sub: '排在当前队列末尾',
      run: () => lazyFn('07-routes-pages', 'addToQueue')?.(show, ep) },
    { icon: mtRdIcon('slide'), label: '查看单集', run: () => navigate('episode/' + encodeURIComponent(show.slug || slug) + '/' + encodeURIComponent(epId)) },
    { icon: mtRdIcon('info'), label: '节目信息', run: () => navigate('podcast/' + encodeURIComponent(show.slug || slug)) },
  ];
  const sheet = mtRdSheetHost('更多', mtRdSheetRows(rows));
  mtRdSheetBindRows(sheet, rows);
}

/* 页内查找的结果：逐句过一遍，命中给数字徽标 + 高亮，点行跳过去。
   和桌面 #findBar 不是一套（桌面那条是 fixed 62px 的细条，手机上没位置也没触摸尺寸）。 */
/* 「页内查找」搜的是**眼前这份文字稿**：阅读页正文由字幕内核直接写进 #transcript，
   JSON 文字稿和实时 ASR 的句表是两份数据，state.cues 里只有正在跑的那一路。
   所以优先读 DOM 里的 .cue（data-ci 与 .stamp 都在），没有阅读页才退回 state.cues。 */
function mtRdFindSource() {
  const nodes = Array.from(document.querySelectorAll('#transcript .cue'));
  if (nodes.length) {
    return nodes.map((node, index) => {
      const textSpan = node.querySelector('span[lang="en"]') || node.querySelector('.cue-text') || node.children[node.children.length - 1];
      const zhSpan = node.querySelector('.zh, .cue-zh');
      const stamp = node.querySelector('.stamp');
      const en = textSpan ? textSpan.textContent.replace(/句级|官网/g, '').trim() : '';
      const at = stamp ? String(stamp.textContent || '').trim() : '';
      const parts = at.split(':');
      const sec = parts.length === 2 ? (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0) : 0;
      return { index, text: en, zh: zhSpan ? zhSpan.textContent.trim() : '', start: sec * 1000, node };
    });
  }
  const cues = Array.isArray(state.cues) ? state.cues : [];
  return cues.map((cue, index) => ({ index, text: cue.text || '', zh: cue.zh || '', start: Number(cue.start) || 0, node: null }));
}

function mtRdFindPaint(sheet, query) {
  const list = sheet.querySelector('#mtRdFindList');
  const cnt = sheet.querySelector('#mtRdFindCount');
  if (!list || !cnt) return;
  const norm = text => String(text || '').toLowerCase().replace(/[\s\u00a0]+/g, '');
  const key = norm(query);
  if (!key) { cnt.textContent = '—'; list.innerHTML = '<div class="mt-sht-empty">输入关键词，在本集文字稿里查找。</div>'; return; }
  const source = mtRdFindSource();
  const hits = source.filter(cue => (norm(cue.text) + ' ' + norm(cue.zh)).includes(key));
  if (!hits.length) {
    cnt.textContent = '0';
    list.innerHTML = '<div class="mt-sht-empty">没有找到「' + esc(query) + '」。</div>';
    return;
  }
  cnt.textContent = hits.length + ' 处';
  const mark = text => {
    const raw = String(text || '');
    const at = raw.toLowerCase().indexOf(String(query).toLowerCase());
    if (at < 0) return esc(raw);
    return esc(raw.slice(0, at)) + '<mark>' + esc(raw.slice(at, at + String(query).length)) + '</mark>' + esc(raw.slice(at + String(query).length));
  };
  list.innerHTML = hits.slice(0, 80).map((hit, n) =>
    '<button type="button" class="mt-sht-row" data-mt-hit="' + hit.index + '" data-mt-at="' + Number(hit.start) + '">' +
      '<span class="mt-sht-ic mt-sht-num">' + (n + 1) + '</span>' +
      '<span class="mt-sht-grow"><span class="mt-sht-t">' + mark(hit.text || hit.zh) + '</span>' +
        (hit.zh && hit.text ? '<span class="mt-sht-m">' + mark(hit.zh) + '</span>' : '') + '</span>' +
      '<span class="mt-sht-v">' + (fmt(Math.round(Number(hit.start) / 1000) || 0) || '0:00') + '</span>' +
    '</button>').join('');
  list.onclick = event => {
    const row = event.target.closest('[data-mt-hit]');
    if (!row) return;
    const index = Number(row.dataset.mtHit);
    const at = Number(row.dataset.mtAt) || 0;
    mtRdSheetClose();
    const node = document.querySelector('#transcript .cue[data-ci="' + index + '"]');
    if (node) {
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (at) {
        const el = document.getElementById('audio');
        const now = el ? Number(el.currentTime) || 0 : 0;
        try { seekBy(at / 1000 - now); } catch (err) {}
      }
      return;
    }
    const jumpCue = lazyFn('05-transport-transcript-nav', 'jumpCue');
    const base = Number(state.activeCue) >= 0 ? Number(state.activeCue) : 0;
    try { jumpCue(index - base); } catch (err) {}
  };
}

function mtReaderRows(items, icon, title, sub, extra) {
  if (!items.length) return '<div class="mp-note">' + extra + '</div>';
  return '<div class="mt-rd-list">' + items.map(item =>
    '<button type="button" class="mt-rd-item" data-rd-seek="' + Number(item.seek || 0) + '">' +
      '<span class="mt-rd-ic">' + mtRdIcon(icon) + '</span>' +
      '<span class="mt-rd-body"><span class="mt-rd-t">' + esc(item.title) + '</span>' +
      (item.sub ? '<span class="mt-rd-s">' + esc(item.sub) + '</span>' : '') +
      (item.meta ? '<span class="mt-rd-d">' + esc(item.meta) + '</span>' : '') + '</span>' +
    '</button>').join('') + '</div>';
}

function mtReaderPanelHTML(tab) {
  const { cur, show } = mtRdCurrentEpisode();
  if (tab === 'notes') {
    const rows = (app.notes || []).filter(note => !show.name || !note.show || note.show === show.name)
      .slice(0, 30).map(note => ({ title: note.title || '(无标题)', sub: note.body, meta: new Date(note.at).toLocaleDateString('zh-CN') }));
    return mtReaderRows(rows, 'note', '', '', '还没有这一集的笔记。在「笔记」页记一条，会自动关联节目。');
  }
  if (tab === 'marks') {
    const rows = (app.bookmarks || []).filter(item => !cur.key || !item.key || item.key === show.slug || item.show === show.name)
      .slice(0, 40).map(item => ({ title: item.text || item.title || '(无内容)', sub: item.show || show.name || '', meta: item.at ? fmt(Number(item.t || 0)) : '', seek: item.t }));
    return mtReaderRows(rows, 'bookmark', '', '', '还没有书签。点右上「⋯」→「收藏当前句」，就会出现在这里。');
  }
  if (tab === 'vocab') {
    /* 查词是长按（短按是跳到那个词的时间点），文案写「点任意单词」会让人点一下只看到
       时间跳了，以为坏了。另外整套挂在 study 插件上（lookupWord 第一行就是
       `if (!studyPluginOn()) return`），插件关着时长按什么都不会发生。 */
    const studyOn = (() => {
      try { const fn = lazyFn('04-local-audio-plugin-host', 'studyPluginOn'); return !!(fn && fn()); } catch (err) { return false; }
    })();
    if (!studyOn) {
      return '<div class="mp-empty mp-empty-center">生词本要开启「AI 学英语」插件才能查词。' +
        '<div class="mp-empty-act"><button type="button" class="btn ghost" data-mt-pane="plugins">去开启插件</button></div></div>';
    }
    let vocab = [];
    try { vocab = lazyFn('15-store', 'readJSON')('myt-study-vocab', []) || []; } catch (err) { vocab = []; }
    const rows = (Array.isArray(vocab) ? vocab : []).slice(0, 60).map(item => ({
      title: item.word || '',
      sub: item.meaning || item.def || item.zh || '',
      meta: [item.status === 'known' ? '已掌握' : '学习中', item.due ? '到期 ' + new Date(Number(item.due)).toLocaleDateString('zh-CN') : ''].filter(Boolean).join(' · '),
    }));
    return mtReaderRows(rows, 'book', '', '', '生词本还是空的。在文字稿里长按任意单词，可以查词并加入生词本。');
  }
  const chapters = Array.isArray(cur.chapters) ? cur.chapters : [];
  const rows = chapters.map((chapter, index) => ({
    title: chapter.title || chapter.name || ('第 ' + (index + 1) + ' 章'),
    meta: fmt(Number(chapter.start || chapter.t || 0)),
    seek: Number(chapter.start || chapter.t || 0),
  }));
  return mtReaderRows(rows, 'list', '', '', '这一集没有章节数据。');
}

function mtReaderPaint() {
  const chrome = mtReaderEnsure();
  if (!chrome) return;
  const { cur } = mtRdCurrentEpisode();
  const title = $('mtRdTitle');
  if (title) {
    // 顶栏标题跟着路由里的那一集走：播放状态可能还没切过来，用 state.current 会显示上一集。
    const parts = mtHashArgs();
    const routeShow = showByKey(parts[1] || '');
    const routeEp = routeShow ? episodesOf(routeShow).find(item => item.id === parts.slice(2).join('/')) : null;
    title.textContent = routeEp?.title || cur.title || '文字稿';
  }
  chrome.querySelectorAll('.mt-rd-tab').forEach(tab => tab.classList.toggle('on', tab.dataset.rdTab === mtReaderTab));
  const panel = $('mtRdPanel');
  const transcript = $('transcript');
  const isText = mtReaderTab === 'text';
  if (panel) {
    panel.hidden = isText;
    if (!isText) panel.innerHTML = mtReaderPanelHTML(mtReaderTab);
  }
  if (transcript) transcript.hidden = !isText;
  chrome.classList.toggle('is-panel', !isText);
}

function mtSetReaderMode(open) {
  if (!isMobile()) return;
  mtReaderOpen = !!open;
  const body = document.body;
  if (open) {
    // 阅读层是叠加在播放页之上的一档，不参与路由：只挂 reader-open，
    // 否则路由每次重渲染都会把 player-open 摘掉，阅读页跟着消失。
    body.classList.add('reader-open');
    mtRdTypeApply(false);
    mtMarkRead();
    mtReaderPaint();
    mtRdBarEnsure();
    mtRdBarBindAudio();
    mtRdBarSync();
  } else {
    body.classList.remove('reader-open');
    mtRdSheetClose();
    try { lazyFn('05-transport-transcript-nav', 'closeFind')?.(); } catch (err) {}
  }
}

/* 「读过文字稿」的计数：打开阅读层时把 slug:ep 记进 myt-read（15-store 登记过的字典）。
   我的页那一格统计的是「读过多少集文字稿」，不是收藏片段数。 */
function mtMarkRead() {
  try {
    const parts = mtHashArgs();
    const slug = parts[0] === 'player' || parts[0] === 'episode' ? (parts[1] || '') : '';
    const epId = parts.slice(2).join('/');
    if (!slug || !epId) return;
    const readJSON = lazyFn('15-store', 'readJSON');
    const writeJSON = lazyFn('15-store', 'writeJSON');
    if (!readJSON || !writeJSON) return;
    const all = readJSON('myt-read', {}) || {};
    const key = slug + ':' + epId;
    if (all[key]) return;
    all[key] = Date.now();
    writeJSON('myt-read', all);
  } catch (err) {}
}

/* ---------- 阅读页底部的悬浮控制条（1:1 原型 .rd-bar） ----------
   以前这里是把桌面 footer.dock 整条借过来改样式：−15″ / +30″ 是桌面那两颗米色文字按钮，
   右边还是桌面的「⋯」，播放键还带着桌面的阴影，跟原型（时间 / ↺ / ▶ / ↺ / 收起）差得远。
   现在自带一条 .mt-rd-bar：顶部 3px 进度线 + 时间 + 两颗旋转箭头 + 48px 主键 + 收起，
   控制动作仍转发给底部原有按钮（#back / #play / #forward），不重造播放逻辑。 */
const MT_RD_IC_ROTATE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 12a7.4 7.4 0 1 1-2.4-5.5"/><path d="M19.6 4.4v3.8h-3.8"/></svg>';
const MT_RD_IC_SLIDE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.4" y="4.6" width="17.2" height="14.8" rx="2.6"/><path d="M3.4 15.2h17.2"/><circle cx="8" cy="9.8" r="1.4" fill="currentColor" stroke="none"/></svg>';
const MT_RD_IC_PLAY = '<svg class="ico-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 5.2c0-.9 1-1.4 1.7-.9l9.1 6.1c.7.5.7 1.5 0 2l-9.1 6.1c-.7.5-1.7 0-1.7-.9V5.2z"/></svg>';
const MT_RD_IC_PAUSE = '<svg class="ico-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.6" y="4.6" width="3.9" height="14.8" rx="1.4"/><rect x="13.5" y="4.6" width="3.9" height="14.8" rx="1.4"/></svg>';

function mtRdBarEnsure() {
  let bar = $('mtRdBar');
  if (bar) return bar;
  if (!document.querySelector('.reader')) return null;
  bar = document.createElement('div');
  bar.id = 'mtRdBar';
  bar.className = 'mt-rd-bar';
  bar.innerHTML =
    '<div class="rb-line" aria-hidden="true"><i id="mtRdBarFill"></i></div>' +
    '<span class="mt-rd-time" id="mtRdTime">0:00</span>' +
    '<button type="button" class="mt-rd-ctl" data-rd-skip="-15" aria-label="后退 15 秒">' + MT_RD_IC_ROTATE + '</button>' +
    '<button type="button" class="mt-rd-ctl main" data-rd-toggle aria-label="播放">' + MT_RD_IC_PLAY + MT_RD_IC_PAUSE + '</button>' +
    '<button type="button" class="mt-rd-ctl" data-rd-skip="30" aria-label="前进 30 秒">' + MT_RD_IC_ROTATE + '</button>' +
    '<span class="sp"></span>' +
    '<button type="button" class="mt-rd-ib" data-rd-collapse aria-label="收起阅读页">' + MT_RD_IC_SLIDE + '</button>';
  document.body.appendChild(bar);
  bar.addEventListener('click', mtRdBarClick);
  return bar;
}

function mtRdBarClick(event) {
  const btn = event.target.closest('button');
  if (!btn) return;
  if (btn.dataset.rdCollapse !== undefined) { mtSetReaderMode(false); return; }
  if (btn.dataset.rdToggle !== undefined) { const p = $('play'); if (p) p.click(); else mtRdBarToggleLocal(); setTimeout(mtRdBarSync, 80); return; }
  if (btn.dataset.rdSkip !== undefined) {
    const forward = Number(btn.dataset.rdSkip) > 0;
    const target = $(forward ? 'forward' : 'back');
    if (target) target.click();
    else { try { seekBy(Number(btn.dataset.rdSkip) || 0); } catch (err) {} }
    setTimeout(mtRdBarSync, 80);
  }
}

/* 桌面那颗 #play 万一不在（壳被换掉 / 独立预览页），至少别让主键变成死键。 */
function mtRdBarToggleLocal() {
  if (!audio) return;
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}

function mtRdBarSync() {
  const bar = $('mtRdBar');
  if (!bar) return;
  const cur = audio ? Number(audio.currentTime) || 0 : 0;
  const dur = audio && Number.isFinite(audio.duration) ? Number(audio.duration) : 0;
  const time = $('mtRdTime');
  if (time) time.textContent = fmt(Math.floor(cur)) || '0:00';
  const fill = $('mtRdBarFill');
  if (fill) fill.style.width = (dur > 0 ? Math.min(100, (cur / dur) * 100) : 0).toFixed(2) + '%';
  const playing = !!audio && !audio.paused;
  bar.classList.toggle('playing', playing);
  const main = bar.querySelector('.mt-rd-ctl.main');
  if (main) main.setAttribute('aria-label', playing ? '暂停' : '播放');
}

function mtRdBarBindAudio() {
  if (!audio || audio.dataset.mtRdBar) return;
  audio.dataset.mtRdBar = '1';
  ['timeupdate', 'play', 'pause', 'durationchange', 'loadedmetadata', 'ended'].forEach(name =>
    audio.addEventListener(name, mtRdBarSync));
  mtRdBarSync();
}

function mtBindReader() {
  const chrome = mtReaderEnsure();
  if (!chrome) return;
  mtRdBarEnsure();
  mtRdBarBindAudio();
  if (!chrome.dataset.mtSwipe) {
    chrome.dataset.mtSwipe = '1';
    let startY = 0;
    chrome.addEventListener('touchstart', event => { startY = event.touches[0].clientY; }, { passive: true });
    chrome.addEventListener('touchend', event => {
      const dy = event.changedTouches[0].clientY - startY;
      if (dy > 60) mtSetReaderMode(false);
    }, { passive: true });
  }
  const art = $('mtPcArt');
  if (art && !art.dataset.mtOpen) {
    art.dataset.mtOpen = '1';
    art.addEventListener('click', () => mtSetReaderMode(true));
    let sy = 0;
    art.addEventListener('touchstart', event => { sy = event.touches[0].clientY; }, { passive: true });
    art.addEventListener('touchend', event => {
      if (sy - event.changedTouches[0].clientY > 50) mtSetReaderMode(true);
    }, { passive: true });
  }
}

/* ---------- 统计与回顾（1:1 对齐原型 stats()） ----------
   三块数字瓦片 → 听最多的节目（横条 + 小时）→ 最近 7 天柱状 → 年度回顾月份条。 */
function paintStatsMobile() {
  if (!isMobile()) return;
  const page = $('page-stats');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtStatsBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtStatsBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const all = readAllProgress();
  const records = Object.entries(all).map(([key, rec]) => ({ key, ...rec }));
  const total = records.reduce((sum, rec) => sum + Math.min(Number(rec.t) || 0, Number(rec.d) || Number(rec.t) || 0), 0);
  const finished = records.filter(rec => rec.d && Number(rec.t) >= Number(rec.d) - 30).length;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const monthSec = records.filter(rec => Number(rec.at) >= monthStart).reduce((sum, rec) => sum + (Number(rec.t) || 0), 0);

  const dayKeys = new Set(records.filter(rec => Number(rec.at) >= monthStart).map(rec => new Date(Number(rec.at)).toDateString()));
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 60; i++) {
    if (!dayKeys.has(cursor.toDateString())) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const byShow = new Map();
  for (const rec of records) {
    const key = rec.key || rec.show || '未知';
    const name = rec.show || showByKey(key)?.name || key;
    byShow.set(key, { name, seconds: (byShow.get(key)?.seconds || 0) + (Number(rec.t) || 0) });
  }
  const top = [...byShow.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 5);
  const topMax = Math.max(1, top[0]?.seconds || 1);

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() - i);
    const next = new Date(day); next.setDate(next.getDate() + 1);
    const sec = records.filter(rec => Number(rec.at) >= day.getTime() && Number(rec.at) < next.getTime())
      .reduce((sum, rec) => sum + (Number(rec.t) || 0), 0);
    days.push({ sec, ts: day.getTime(), on: i === 0, label: '日一二三四五六'[day.getDay()] });
  }
  const dayMax = Math.max(1, ...days.map(day => day.sec));

  const monthMap = new Map();
  for (const rec of records) {
    const at = Number(rec.at);
    if (!at) continue;
    const d = new Date(at);
    const key = d.getFullYear() + '-' + (d.getMonth() + 1);
    const cur = monthMap.get(key) || { sec: 0, n: 0 };
    cur.sec += Number(rec.t) || 0;
    cur.n += 1;
    monthMap.set(key, cur);
  }

  host.innerHTML =
    '<div class="st-tiles">' +
      '<div class="st-tile"><b>' + Math.round(monthSec / 3600) + '<small>小时</small></b><span>本月时长</span></div>' +
      '<div class="st-tile"><b>' + finished + '<small>集</small></b><span>听完</span></div>' +
      '<div class="st-tile"><b>' + streak + '<small>天</small></b><span>连续</span></div>' +
    '</div>' +
    '<section class="mp-sec"><div class="mp-head"><h2>听最多的节目</h2><span class="mp-sec-hint">全部时间</span></div>' +
      '<div class="st-shows">' + (top.length ? top.map(show =>
        '<div class="st-show"><span class="st-show-name">' + esc(show.name) + '</span>' +
        '<span class="st-show-bar"><i style="width:' + Math.max(6, Math.round(show.seconds / topMax * 100)) + '%"></i></span>' +
        '<span class="st-show-h">' + Math.max(1, Math.round(show.seconds / 3600)) + ' 小时</span></div>').join('')
        : '<div class="mp-empty">还没有足够的收听记录</div>') + '</div></section>' +
    '<section class="mp-sec"><div class="mp-head"><h2>最近 7 天</h2><span class="mp-sec-hint">点一天看明细</span></div>' +
      '<div class="st-week">' + days.map(day =>
        '<button type="button" class="st-day' + (day.on ? ' on' : '') + '" data-stday="' + day.ts + '">' +
        '<span class="st-day-bar"><i' + (day.on ? ' class="on"' : '') +
        ' style="height:' + Math.max(4, Math.round(day.sec / dayMax * 100)) + '%"></i></span>' +
        '<small>' + esc(day.label) + '</small></button>').join('') + '</div>' +
      '<div class="st-detail" id="mtStDay" hidden></div></section>' +
    '<section class="mp-sec"><div class="mp-head"><h2>年度回顾</h2><span class="mp-sec-hint">' + new Date().getFullYear() + ' ›</span></div></section>' +
      '<div class="st-year">' + ([...monthMap.entries()].sort().reverse().slice(0, 6).map(([key, val]) => {
        const m = key.split('-')[1];
        const hours = Math.max(1, Math.round(val.sec / 3600));
        return '<div class="st-ycard"><div class="st-y-m">' + m + ' 月</div>' +
          '<div class="st-y-b">' + hours + '<small>小时</small></div>' +
          '<div class="st-y-l">听了 <b>' + val.n + '</b> 集 · 平均每天 <b>' +
            Math.round((val.sec / 30 / 60)) + '</b> 分钟</div></div>';
      }).join('') || '<div class="mp-empty">还没有月度记录</div>') + '</div>';
}

/* ---------- 搜索（1:1 对齐原型 search 初始态） ----------
   顶行大胶囊输入 + 取消 → 分类 chips → 最近搜索 → 试试搜索；结果仍交给 07 的搜索逻辑渲染。 */
let mtSearchRecent = null;

function mtRecentSearches() {
  if (mtSearchRecent) return mtSearchRecent;
  try {
    const read = lazyFn('15-store', 'readJSON');
    const rows = read('myt-search-recent', []);
    mtSearchRecent = Array.isArray(rows) ? rows.slice(0, 6) : [];
  } catch (err) { mtSearchRecent = []; }
  return mtSearchRecent;
}

function mtSaveRecent(term) {
  const q = String(term || '').trim();
  if (!q) return;
  const rows = mtRecentSearches().filter(item => item !== q);
  rows.unshift(q);
  mtSearchRecent = rows.slice(0, 6);
  try { lazyFn('15-store', 'writeJSON')('myt-search-recent', mtSearchRecent); } catch (err) {}
}

function mtSearchTabKey() {
  const active = document.querySelector('#page-search [data-search-tab].active');
  return active ? active.dataset.searchTab : 'all';
}

function paintSearchMobile() {
  if (!isMobile()) return;
  const page = $('page-search');
  if (!page) return;
  page.classList.add('mt-native');
  document.body.classList.add('mt-search-mode');
  let host = $('mtSearchBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtSearchBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;
  if (host.dataset.built === '1') return;
  host.dataset.built = '1';

  /* 后两个 chip 只有文字稿模块开着才有意义：开关关着时点「文字稿 / 文字稿库」，
     桌面会静默退回「全部」，结果列表看着像没反应。这里直接按模块状态显示，
     并把 library 的名字对齐桌面（文字稿库），别再叫「生词」。 */
  const chips = [['all', '全部'], ['podcasts', '节目'], ['episodes', '单集']];
  if (mtSubtitlesOn()) chips.push(['transcripts', '文字稿'], ['library', '文字稿库']);
  const tab = chips.some(([key]) => key === mtSearchTabKey()) ? mtSearchTabKey() : 'all';
  const recent = mtRecentSearches();
  const tries = ['剧本', '排练', '地铁图', '记忆', '算法'];

  host.innerHTML =
    '<div class="ms-top"><button type="button" class="ms-back" data-ms-back aria-label="返回">' + MP_BACK + '</button><div class="mp-field ms-field">' + MP_SEARCH +
      '<input id="mtSearchQ" placeholder="搜索节目、单集、文字稿" autocomplete="off" value="' +
      esc(($('searchInput')?.value || '')) + '"></div>' +
      '<button type="button" class="ms-cancel" data-ms-cancel>取消</button></div>' +
    '<div class="mp-chips ms-chips">' + chips.map(([key, label]) =>
      '<button type="button" class="mp-chip' + (tab === key ? ' on' : '') + '" data-ms-tab="' + key + '">' + label + '</button>').join('') + '</div>' +
    '<div class="ms-recent"><div class="ms-label">最近搜索</div>' +
      (recent.length ? recent.map(term =>
        '<div class="ms-row"><span class="ms-clock">' + mtIcon('i-clock') + '</span>' +
        '<button type="button" class="ms-term" data-ms-run="' + esc(term) + '">' + esc(term) + '</button>' +
        '<button type="button" class="ms-x" data-ms-del="' + esc(term) + '" aria-label="删除">×</button></div>').join('')
        : '<div class="ms-hint">还没有搜索记录</div>') +
    '</div>' +
    '<div class="ms-tries"><div class="ms-label">试试搜索</div><div class="ms-trychips">' +
      tries.map(term => '<button type="button" class="mp-chip" data-ms-run="' + esc(term) + '">' + esc(term) + '</button>').join('') +
    '</div></div>';

  const input = $('mtSearchQ');
  if (input) {
    let timer = 0;
    const run = () => {
      const q = input.value.trim();
      const recentBox = host.querySelector('.ms-recent');
      const triesBox = host.querySelector('.ms-tries');
      if (recentBox) recentBox.hidden = !!q;
      if (triesBox) triesBox.hidden = !!q;
      const legacy = $('searchInput');
      if (legacy) legacy.value = input.value;
      const btn = $('searchBtn');
      if (btn) btn.click();
      const body = document.createElement('div');
      const results = $('searchResults');
      if (results) {
        body.id = 'mtSearchResults';
        body.className = 'ms-results';
        body.appendChild(results);
        host.appendChild(body);
      }
    };
    input.addEventListener('input', () => {
      if (!input.value.trim()) {
        const recentBox = host.querySelector('.ms-recent');
        const triesBox = host.querySelector('.ms-tries');
        if (recentBox) recentBox.hidden = false;
        if (triesBox) triesBox.hidden = false;
        const box = $('mtSearchResults');
        if (box) box.remove();
      }
      clearTimeout(timer);
      timer = setTimeout(run, 260);
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        mtSaveRecent(input.value);
        run();
      }
    });
  }

}

function bindSearchMobile(host) {
  host.addEventListener('click', event => {
    if (event.target.closest('[data-ms-cancel]') || event.target.closest('[data-ms-back]')) { try { goBack(); } catch (err) {} return; }
    const del = event.target.closest('[data-ms-del]');
    if (del) {
      mtSearchRecent = mtRecentSearches().filter(item => item !== del.dataset.msDel);
      try { lazyFn('15-store', 'writeJSON')('myt-search-recent', mtSearchRecent); } catch (err) {}
      host.dataset.built = '';
      paintSearchMobile();
      return;
    }
    const run = event.target.closest('[data-ms-run]');
    if (run && $('mtSearchQ')) {
      $('mtSearchQ').value = run.dataset.msRun;
      mtSaveRecent(run.dataset.msRun);
      const legacy = $('searchInput');
      if (legacy) legacy.value = run.dataset.msRun;
      $('searchBtn')?.click();
      return;
    }
    const tab = event.target.closest('[data-ms-tab]');
    if (tab) {
      const legacyTab = document.querySelector('#page-search [data-search-tab="' + tab.dataset.msTab + '"]');
      if (legacyTab) legacyTab.click();
      host.dataset.built = '';
      paintSearchMobile();
    }
  });
}

/* ---------- 通用列表页（对齐原型 listPage + groupedRows + epRow） ----------
   原型：分段 chip 条 → 日期分组标题 → 透明行（48 封面 / 16-600 两行标题 /
   13 副信息 / 44 圆形播放键）。收件箱、历史、收藏共用这一套。 */

/* 顶栏右侧文字动作（原型的 .nb-text「清空 / 清除 / 导入」）。
   每页画自己那条；切页时由 hideTopAction() 收掉，避免残留到别的页面。 */
function mtTopAction(page, text, id, iconHtml, label) {
  const bar = document.querySelector('.topbar');
  if (!bar) return null;
  let btn = bar.querySelector('.mt-topact');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mt-topact';
    bar.appendChild(btn);
  }
  if (!text && !iconHtml) {
    btn.hidden = true; btn.textContent = ''; btn.innerHTML = ''; btn.id = '';
    btn.classList.remove('icon');
    return btn;
  }
  btn.hidden = false;
  btn.dataset.mtTopact = page;
  btn.id = id || '';
  /* 只有图标的按钮要自带中文读名：原来把路由键（downloads / notes）塞进 aria-label，
     读屏会念英文键名。label 缺省才回落到路由键。 */
  if (iconHtml) { btn.innerHTML = iconHtml; btn.classList.add('icon'); btn.setAttribute('aria-label', label || page); }
  else { btn.textContent = text; btn.classList.remove('icon'); btn.removeAttribute('aria-label'); }
  return btn;
}
function hideTopAction(page) {
  const btn = document.querySelector('.topbar .mt-topact');
  if (btn && btn.dataset.mtTopact !== page) { btn.hidden = true; btn.textContent = ''; btn.id = ''; }
}

const MT_LIST_CHIPS = (id, items, active) =>
  '<div class="mp-tools"><div class="mp-chiprow">' +
  items.map(it => '<button type="button" class="mp-chip' + (it[0] === active ? ' on' : '') +
    '" data-mtchip="' + id + '" data-val="' + esc(it[0]) + '">' + esc(it[1]) + '</button>').join('') +
  '</div></div>';

/* 列表里的日期小标题：今天/昨天用口语，其余 M月D日（与原型 .grp 一致）。 */
function mtDayLabel(ts) {
  if (!ts) return '';
  const d = new Date(ts), now = new Date();
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, now)) return '今天';
  if (same(d, new Date(now.getTime() - 864e5))) return '昨天';
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

/* rows: [{ts, html}] —— 按日期切片，相邻同日合并到同一个 .mp-lrows */
function mtGroupRows(rows) {
  let out = '', cur = null;
  rows.forEach(row => {
    const label = mtDayLabel(row.ts);
    if (label !== cur) {
      if (cur !== null) out += '</div>';
      out += (label ? '<div class="mp-grp">' + esc(label) + '</div>' : '') + '<div class="mp-lrows">';
      cur = label;
    }
    out += row.html;
  });
  if (cur !== null) out += '</div>';
  return out;
}

/* 一行：封面 / 标题 / 副信息（show · 时长 · 相对时间）/ 播放键 */
function mtListRow(attrs, show, title, metas) {
  const meta = metas.filter(Boolean).map((m, i) => (i ? '<i class="mp-dot"></i>' : '') + '<span>' + esc(m) + '</span>').join('');
  return '<button type="button" class="mp-lrow" ' + attrs + '>' +
    coverHTML(show || {}, 'mp-lart', 96) +
    '<span class="mp-lmain"><span class="mp-lt">' + esc(title || '(无标题)') + '</span>' +
    '<span class="mp-lm">' + meta + '</span></span>' +
    '<span class="mp-lplay">' + MP_PLAY + '</span>' +
  '</button>';
}

function showByKeySafe(key) {
  try { return showByKey(key) || null; } catch (err) { return null; }
}

/* 列表页共用的小工具：一张带 date 的 {ts, html} 行 */
function mtRowOf(ts, html) { return { ts: Number(ts) || 0, html }; }

/* 笔记 / 书签卡：引用原文 + 译文/批注 + 页脚（对齐原型 .note-card） */
function mtNoteCard(attrs, quote, lines, footIcon, foot) {
  return '<div class="mp-ncard" ' + attrs + '>' +
    '<div class="mp-nc-q">' + esc(quote || '(无标题)') + '</div>' +
    lines.filter(Boolean).map(line => '<div class="mp-nc-line">' + esc(line) + '</div>').join('') +
    '<div class="mp-nc-f">' + (footIcon || '') + '<span>' + esc(foot || '') + '</span></div>' +
  '</div>';
}

/* ---------- 下载（原型 downloads()：顶栏刷新 + 存储卡 + 日期分组行） ---------- */
function paintDownloadsMobile() {
  if (!isMobile()) return;
  const page = $('page-downloads');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtDownloadsBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtDownloadsBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  let entries = [];
  try { entries = offlineEntries() || []; } catch (err) { entries = []; }
  let bytes = 0, shows = new Set();
  const rows = entries.map(rec => {
    const info = downloadInfo(rec);
    bytes += (Number(rec.size) || 0) + (Number(rec.transcriptSize) || 0);
    shows.add(info.groupKey);
    const show = info.show || { slug: '', name: info.groupName };
    const epId = info.ep ? info.ep.id : '';
    const attrs = 'data-play-episode data-key="' + esc(rec.key) + '" data-ep="' + esc(epId) + '"';
    return mtRowOf(Number(rec.at) || 0, mtListRow(attrs, show, info.title,
      [info.groupName, rec.hasTranscript ? '含文字稿' : '', Number(rec.size) ? fmtBytes(Number(rec.size)) : '']));
  });

  const used = fmtBytes(bytes || 0);
  const quota = '8 GB';
  const pct = Math.min(100, Math.round((bytes / (8 * 1024 * 1024 * 1024)) * 100));
  const store =
    '<div class="mp-store">' +
      '<div class="mp-store-top"><span>已用空间</span><b class="mp-num">' + used + ' / ' + quota + '</b></div>' +
      '<div class="mp-store-bar"><i style="width:' + Math.max(bytes ? 2 : 0, pct) + '%"></i></div>' +
      '<div class="mp-store-sub">' + entries.length + ' 个单集 · ' + shows.size + ' 个节目</div>' +
    '</div>';

  mtTopAction('downloads', '', 'mtDlRefresh', MP_REFRESH, '刷新下载');

  host.innerHTML = store + (entries.length
    ? mtGroupRows(rows)
    : '<div class="mp-empty">还没有下载到本机的单集。在单集页点「下载」，离线也能听。</div>');
}

/* ---------- 本地文件（原型 local()：顶栏「导入」+ 无卡片空态） ---------- */
function paintLocalMobile() {
  if (!isMobile()) return;
  const page = $('page-local');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtLocalBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtLocalBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  const items = Array.isArray(app.local) ? app.local : [];
  mtTopAction('local', '导入', 'mtLocalImport');
  // 有音频时交给桌面列表（它自己就是行形态）；空态才用原型那块无卡片说明
  host.hidden = items.length > 0;
  page.classList.toggle('mt-local-has', items.length > 0);
  if (!items.length) {
    host.innerHTML = '<div class="mp-empty-hero">' +
      '<div class="mp-eh-ic">' + mtIcon('i-folder') + '</div>' +
      '<h4>还没有本地音频</h4>' +
      '<p>导入一个文件夹，会递归扫描三层以内的音频文件；文件不上传，也不占离线目录。</p>' +
      '<button type="button" class="mp-btn soft" id="mtLocalImport2">导入文件夹</button>' +
    '</div>';
  }
}

/* ---------- 笔记（原型 notes()：chip + 引用卡 + 右上「+」；表单收进底部面板） ---------- */
let notesChip = 'all';

function paintNotesMobile() {
  if (!isMobile()) return;
  const page = $('page-notes');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtNotesBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtNotesBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const curKey = state.show ? state.show.slug : '';
  const notes = (Array.isArray(app.notes) ? app.notes : []).slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
  const shown = notes.filter(note => {
    if (notesChip === 'ep') return !!(curKey && (note.showKey === curKey || note.key === curKey || note.show === state.show?.name));
    if (notesChip === 'marked') return !!(note.body || '').trim();
    return true;
  });

  const cards = shown.map(note => {
    const title = note.title || (note.body || '').split('\n')[0] || '(无标题)';
    const body = (note.body || '').replace(title, '').trim();
    const when = note.at ? mtDayLabel(Number(note.at)) : '';
    return mtNoteCard('data-note-id="' + esc(note.id || '') + '"', title,
      [body ? body.slice(0, 120) : ''],
      mtIcon('i-note'),
      [note.show || '', when].filter(Boolean).join(' · '));
  }).join('');

  mtTopAction('notes', '', 'mtNoteNew', mtIcon('i-plus'), '新建笔记');
  host.innerHTML = MT_LIST_CHIPS('notes', [['all', '全部'], ['ep', '本集'], ['marked', '有批注']], notesChip) +
    (cards || '<div class="mp-empty">' + (notes.length ? '这个分段没有笔记。' : '还没有笔记。点右上角「+」记下这一句。') + '</div>');
}

/* 新建笔记面板：手机上自己画一层，不再把桌面的 #noteForm 滑上来。
   原来 `page.classList.add('mt-note-open')` 只是把桌面那份表单顶上来：实测标题输入框
   top=-144、关联节目和正文全在视口上方，屏幕里只剩一块空字段和「保存笔记」——文案写着
   「点右上「+」记一句」，点开却写不了字。这里按 mt-chart-sheet 同一套面板自己做，
   并且默认把「关联节目」选成当前这一集，空态那句「会自动关联节目」才对得上。 */
function mtNoteSheet(open) {
  const page = $('page-notes');
  if (!page) return;
  let sheet = $('mtNoteSheet');
  if (!open) {
    if (!sheet) return;
    sheet.classList.remove('on');
    setTimeout(() => { if (sheet && !sheet.classList.contains('on')) sheet.remove(); }, 240);
    return;
  }
  if (sheet) return;
  const curKey = state.show ? state.show.slug : '';
  const subs = Array.isArray(app.subs) ? app.subs : [];
  sheet = document.createElement('div');
  sheet.id = 'mtNoteSheet';
  sheet.className = 'mt-chart-sheet mt-note-sheet';
  sheet.innerHTML =
    '<div class="mt-chart-scrim" data-mtnote-close></div>' +
    '<div class="mt-chart-panel mt-note-panel" role="dialog" aria-label="新建笔记">' +
      '<span class="mt-chart-grab"></span>' +
      '<div class="mt-chart-head"><h3>新建笔记</h3>' +
        '<button type="button" class="mt-chart-x" data-mtnote-close aria-label="关闭">✕</button></div>' +
      '<div class="mt-note-fields">' +
        '<label class="mt-note-field"><span>标题</span>' +
          '<input id="mtNoteTitle" type="text" placeholder="一句话标题"></label>' +
        '<label class="mt-note-field"><span>内容</span>' +
          '<textarea id="mtNoteBody" rows="5" placeholder="记下没听懂的地方、想回看的一句…"></textarea></label>' +
        '<label class="mt-note-field"><span>关联节目</span><select id="mtNoteShow">' +
          '<option value="">不关联节目</option>' +
          subs.map(sub => '<option value="' + esc(sub.key) + '"' + (sub.key === curKey ? ' selected' : '') + '>' +
            esc(showByKey(sub.key)?.name || sub.name || sub.key) + '</option>').join('') +
        '</select></label>' +
      '</div>' +
      '<div class="mt-note-actions">' +
        '<button type="button" class="btn ghost" data-mtnote-close>取消</button>' +
        '<button type="button" class="btn primary" id="mtNoteSave">保存笔记</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(sheet);
  sheet.addEventListener('click', event => {
    const target = event.target;
    if (!target || !target.closest) return;
    if (target.closest('[data-mtnote-close]')) { mtNoteSheet(false); return; }
    if (target.closest('#mtNoteSave')) {
      const title = ($('mtNoteTitle')?.value || '').trim();
      const body = ($('mtNoteBody')?.value || '').trim();
      if (!title || !body) { showToast('标题和内容都要写一点。'); return; }
      const key = $('mtNoteShow')?.value || '';
      const show = key ? showByKey(key) : null;
      app.notes.unshift({
        id: 'n' + Date.now() + Math.random().toString(36).slice(2, 6), title, body,
        show: show?.name || '', key,
        t: key && key === (state.show || {}).slug ? Math.round(Number(audio.currentTime) || 0) : 0,
        at: Date.now(),
      });
      writeJSON(NOTE_KEY, app.notes);
      showToast('笔记已保存。');
      mtNoteSheet(false);
      paintNotesMobile();
      return;
    }
  });
  requestAnimationFrame(() => sheet.classList.add('on'));
  setTimeout(() => { const input = $('mtNoteTitle'); if (input) input.focus(); }, 220);
}

/* ---------- 书签（原型 bookmarks()：引用卡列表 + 分享图标） ---------- */
function paintBookmarksMobile() {
  if (!isMobile()) return;
  const page = $('page-bookmarks');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtBookmarksBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtBookmarksBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const items = Array.isArray(app.bookmarks) ? app.bookmarks.slice().reverse() : [];
  mtTopAction('bookmarks', '');
  /* 桌面 `.page-head` 在手机整块 display:none（实测 0×0），所以骨架里那句
     「播放器里点 ☆ 收藏当前句」手机上根本不显示——不用在手机端改写它。
     用户在手机上看到的唯二提示是下面这两个空态：必须写阅读页的真实入口。 */
  /* 书签整本来自文字稿的句子；模块关着时新书签不会再产生。但**已经存下来的书签
     仍然要列出**——「我的」页角标写着「书签 1」，点进来却是「启用文字稿模块」，
     用户只会以为数据丢了（2026-12-06 扫描发现：me 显示 1 条、书签页是空态）。 */
  const subsOn = mtSubtitlesOn();
  host.innerHTML = items.length
    ? items.map(item => mtNoteCard(
      'data-resume data-key="' + esc(item.key) + '" data-ep="' + esc(item.ep) + '" data-t="' + Number(item.t || 0) + '"',
      '“' + (item.en || '') + '”',
      [item.zh || ''],
      mtIcon('i-note'),
      [item.show || '', fmt ? fmt(Number(item.t) || 0) : ''].filter(Boolean).join(' · '))).join('')
    : (subsOn
      ? '<div class="mp-empty mp-empty-center">还没有书签。阅读页点右上「⋯」→「收藏当前句」，之后从这里跳回去。</div>'
      : '<div class="mp-empty mp-empty-center">书签来自文字稿：阅读页点右上「⋯」→「收藏当前句」才会出现在这里。' +
        '<div class="mp-empty-act"><button type="button" class="btn ghost" data-mt-pane="modules">启用文字稿模块</button></div></div>');
}

/* 字幕（文字稿）模块开没开：书签、文字稿库这些入口都要按它决定「显示 / 说明」。 */
function mtSubtitlesOn() {
  try {
    const fn = lazyFn('04-local-audio-plugin-host', 'subtitlePluginOn');
    return !!(fn && fn());
  } catch (err) { return true; }
}

/* 落到设置页的某一组：设置页是刚切过去的异步渲染，点一次常常还没长出芯片，
   所以按「直到 .settings-pane.active 真的是这一组」重试，而不是写死一次延时。 */
function mtGotoSettingsPane(key) {
  /* 已经在设置页就别再 navigate：applyRoute 会把列表重绘一遍、分组复位成第一组，
     和这里要切的组抢同一个 .settings-pane.active —— 实测「去开启插件」点完停在
     pane-play、分组视图退回了列表，看着像没反应。跨页进来（书签空态那种）才 navigate。 */
  const route = mtHashArgs()[0] || 'home';
  if (route !== 'settings') navigate('settings');
  const apply = () => {
    const page = $('page-settings');
    const active = page && page.querySelector('.settings-pane.active');
    if (active && active.id === 'pane-' + key) return true;
    try { lazyFn('17-mobile-nav', 'switchSettingsPane')(page, key); } catch (err) { console.error(err); }
    try { lazyFn('17-mobile-nav', 'setSettingsMode')(page, key); } catch (err) { console.error(err); }
    const chip = document.querySelector('[data-settings-anchor="' + key + '"]');
    if (chip) { try { chip.click(); } catch (err) { console.error(err); } }
    const now = page && page.querySelector('.settings-pane.active');
    return !!now && now.id === 'pane-' + key;
  };
  if (apply()) return;
  let tries = 0;
  const tick = () => { if (!apply() && ++tries < 8) setTimeout(tick, 100); };
  setTimeout(tick, 0);
}

/* --------------------------------------------------------------------------
 * 收听模式（#/listening）手机版 —— 对齐原型 modes()
 *
 * 原型那四张 .mode 卡就是「把一组设置打包」。但原型里的屏幕常亮 / 蓝牙键映射 /
 * 播客封面动效这个 App 根本没有，照搬一句就等于「文案说的事界面做不到」；这里只
 * 打包真实存在的三项：界面(appearance)、播完之后(cont)、睡眠定时(sleep)。
 * 卡片高亮由这三项状态反推（不新增存储键，老数据不用迁移），三项对不上任何一张卡
 * 就把四张全灭掉，并写明「现在是自定义组合」，不假装选中。
 * -------------------------------------------------------------------------- */
const MT_LISTEN_MODES = [
  { id: 'focus', icon: 'i-book', name: '专注',
    desc: '默认界面 + 播完即停：边听边读，听完这一集就收。',
    tags: ['默认界面', '播完即停'], set: { appearance: 'default', cont: 'single', sleep: 'off' } },
  { id: 'commute', icon: 'i-headphones', name: '通勤',
    desc: '简洁驾驶：封面和芯片收起、播放键加大，播完接着下一集。',
    tags: ['简洁驾驶', '连续播放'], set: { appearance: 'car', cont: 'continuous', sleep: 'off' } },
  { id: 'sleep', icon: 'i-sleep', name: '睡眠',
    desc: '默认界面 + 30 分钟定时：时间到自动暂停。',
    tags: ['默认界面', '30 分钟定时'], set: { appearance: 'default', cont: 'single', sleep: '30' } },
  { id: 'binge', icon: 'i-radio', name: '连听',
    desc: '节目电台 + 自动下一集：顺着这一档节目一路往下听。',
    tags: ['节目电台', '自动下一集'], set: { appearance: 'default', cont: 'radio', sleep: 'off' } },
];
const MT_SLEEP_CHIPS = [['15', '15 分钟'], ['30', '30 分钟'], ['45', '45 分钟'], ['60', '60 分钟'], ['end', '本集结束'], ['off', '关闭']];

const mtListenApMap = () => layerObject('07-routes-pages', 'LISTEN_APPEARANCE');
const mtListenCtMap = () => layerObject('07-routes-pages', 'LISTEN_CONTINUE');
const mtSetAppearance = lazyFn('10-desktop-bridge-tail', 'setAppearance');
const mtSetContinue = lazyFn('10-desktop-bridge-tail', 'setContinueMode');
const mtSetSleep = lazyFn('10-desktop-bridge-tail', 'setSleep');
const mtOfflineLabel = lazyFn('05-transport-transcript-nav', 'offlineLabel');
const mtShowForOffline = lazyFn('05-transport-transcript-nav', 'showForOfflineKey');

/* 当前三项 → 命中的那张卡；对不上返回 ''（自定义组合） */
function mtListenModeNow() {
  const sleepOn = !!(app.sleepUntil || app.sleepEnd);
  const ap = app.appearance || 'default';
  const ct = app.cont || 'single';
  if (sleepOn) return (ap === 'default' && ct === 'single' && !app.sleepEnd) ? 'sleep' : '';
  if (ap === 'car' && ct === 'continuous') return 'commute';
  if (ap === 'default' && ct === 'radio') return 'binge';
  if (ap === 'default' && ct === 'single') return 'focus';
  return '';
}

function mtListenSleepText() {
  if (app.sleepEnd) return '本集结束后暂停';
  if (app.sleepUntil) {
    return '将在 ' + new Date(app.sleepUntil).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + ' 暂停';
  }
  return '未设置';
}

let mtListenTickTimer = 0;
/* 睡眠六档的选中态：和桌面 renderListening 同一口径（到分 ±1 才算「就是它」） */
function mtSleepChipOn(value, remainMin) {
  if (value === 'end') return !!app.sleepEnd;
  if (value === 'off') return !app.sleepUntil && !app.sleepEnd;
  return remainMin > 0 && Math.abs(remainMin - Number(value)) <= 1;
}

function mtListenSchedule() {
  clearTimeout(mtListenTickTimer);
  mtListenTickTimer = 0;
  if (!app.sleepUntil) return;
  mtListenTickTimer = setTimeout(mtListenTick, 20000);
}

/* 停在页上时睡眠倒计时只显示到分：每 20 秒只改状态文字与 chip 选中态，
   绝不整页重画 —— 重画会再调本函数，previous 版本就是这样把栈打爆的
   （paint → tick → paint，Uncaught RangeError: Maximum call stack size exceeded）。 */
function mtListenTick() {
  mtListenTickTimer = 0;
  const page = $('page-listening');
  if (!page || !page.classList.contains('active') || !app.sleepUntil) return;
  const remainMin = (app.sleepUntil - Date.now()) / 60000;
  if (remainMin <= 0) {
    // 到点：运行时会在 1 秒内清掉 sleepUntil，等它清完再整页重画一次（paint 只会排下一次 tick）
    setTimeout(() => { if (page.classList.contains('active')) paintListeningMobile(); }, 1500);
    return;
  }
  const hint = $('mtSleepHint');
  if (hint) hint.textContent = mtListenSleepText();
  document.querySelectorAll('#mtListeningBody [data-mtsleep]').forEach(btn => {
    const on = mtSleepChipOn(btn.dataset.mtsleep, remainMin);
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  mtListenSchedule();
}

function paintListeningMobile() {
  if (!isMobile()) return;
  const page = $('page-listening');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtListeningBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtListeningBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;
  mtTopAction('listening', '');

  const now = mtListenModeNow();
  const apMap = mtListenApMap();
  const ctMap = mtListenCtMap();

  // 原型 .mode：图标块 + 名称 + 说明 + tag 组 + 右侧单选圈
  const modeHTML = MT_LISTEN_MODES.map(mode => {
    const on = now === mode.id;
    return '<button type="button" class="mp-mode' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on +
      '" data-mtmode="' + mode.id + '">' +
      '<span class="mm-ic">' + mtIcon(mode.icon) + '</span>' +
      '<span class="mm-b"><span class="mm-n">' + esc(mode.name) + '</span>' +
      '<span class="mm-d">' + esc(mode.desc) + '</span>' +
      '<span class="mm-p">' + mode.tags.map(t => '<span>' + esc(t) + '</span>').join('') + '</span></span>' +
      '<span class="mm-r" aria-hidden="true"></span></button>';
  }).join('');

  const optHTML = (attr, key, meta, on) =>
    '<button type="button" class="mp-opt' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on +
      '" data-' + attr + '="' + esc(key) + '">' +
      '<span class="mm-b"><span class="mm-n">' + esc(meta.name) + '</span>' +
      '<span class="mm-d">' + esc(meta.desc) + '</span></span>' +
      '<span class="mm-r" aria-hidden="true"></span></button>';

  const apActive = app.appearance || 'default';
  const ctActive = app.cont || 'single';
  // 「隐藏正文」是桌面说的事实（桌面正文就在同一屏）；手机上正文在阅读页，
  // 简洁驾驶收起的是封面与芯片、放大的是播放键，只有这一条说明得换成本屏幕真做的事。
  const apDesc = { car: '收起封面和功能芯片、放大播放键，开车或走路时一眼看清。' };
  const apRows = Object.keys(apMap).map(key => optHTML('mtappearance', key,
    { name: apMap[key].name, desc: apDesc[key] || apMap[key].desc }, apActive === key)).join('');
  const ctRows = Object.keys(ctMap).map(key => optHTML('mtcont', key, ctMap[key], ctActive === key)).join('');

  const remainMin = app.sleepUntil ? (app.sleepUntil - Date.now()) / 60000 : -1;
  const chips = MT_SLEEP_CHIPS.map(([value, label]) => {
    const on = mtSleepChipOn(value, remainMin);
    return '<button type="button" class="mp-chip' + (on ? ' on' : '') + '" data-mtsleep="' + value +
      '" aria-pressed="' + on + '">' + esc(label) + '</button>';
  }).join('');

  // 播放列表 / 离线单集：手机上这两页没有别的入口，继续挂在本页（点播走 10 层的既有委托）
  const playlists = Array.isArray(app.playlists) ? app.playlists : [];
  /* 播放列表行不用 mtListRow：那一行右端自带一个播放圆钮，再跟一颗删除 ✕ 就成了
     两个动作挤在右端。整行本身就是「播放」，右端只留 ✕。
     也不用 data-play-playlist —— 那条委托走 playPlaylist(id) 会弹 window.confirm
     （系统白底窗，手机上一按就卡住 WebView 的 JS 线程），这里自己调带 skipConfirm 的版本。 */
  const plHTML = playlists.length
    ? playlists.map(list => {
      const first = list.items && list.items[0];
      const show = first ? showByKeySafe(first.key) : null;
      const meta = (first ? '首集 ' + (first.title || '') : '空列表') + ' · ' + (list.items.length || 0) + ' 集';
      return '<div class="mp-plrow">' +
        '<button type="button" class="mp-lrow" data-mtplplay="' + esc(list.id) + '">' +
          coverHTML(show || {}, 'mp-lart', 96) +
          '<span class="mp-lmain"><span class="mp-lt">' + esc(list.name) + '</span>' +
          '<span class="mp-lm"><span>' + esc(meta) + '</span></span></span></button>' +
        '<button type="button" class="mp-plrow-del" data-del-playlist="' + esc(list.id) +
        '" aria-label="删除播放列表「' + esc(list.name) + '」">' + mtIcon('i-close') + '</button></div>';
    }).join('')
    : '<div class="mp-note">还没有播放列表。在单集页点「加入列表」就能建一个，这里会列出来。</div>';

  const offline = offlineEntries();
  const offHTML = offline.length
    ? offline.map(rec => mtListRow('data-play-offline="' + esc(rec.key) + '"', mtShowForOffline(rec.key) || null,
      mtOfflineLabel(rec.key), [fmtBytes(Number(rec.size) || 0), rec.hasTranscript ? '含文字稿' : '仅音频'])).join('')
    : '<div class="mp-note">还没有下载的单集。在单集页点「下载」，断网也能听。</div>';

  const customNote = now ? ''
    : '<div class="mp-note">现在这组设置不对应任何一种模式：界面、播完之后、睡眠定时可以单独改。</div>';

  try {
    host.innerHTML =
      // 顶栏返回条已经写着「收听模式」，这里不再重复一遍大标题（原型 modes() 也是直接进卡片）
      '<div class="mp-sec first">' + modeHTML + customNote + '</div>' +
      '<div class="mp-sec"><div class="mp-head"><h2>界面</h2><span class="mp-sec-hint">正文与底栏怎么显示</span></div>' +
        '<div class="mp-opts">' + apRows + '</div></div>' +
      '<div class="mp-sec"><div class="mp-head"><h2>播完之后</h2><span class="mp-sec-hint">自动续播到哪里</span></div>' +
        '<div class="mp-opts">' + ctRows + '</div></div>' +
      '<div class="mp-sec"><div class="mp-head"><h2>睡眠定时</h2><span class="mp-sec-hint" id="mtSleepHint">' +
        esc(mtListenSleepText()) + '</span></div>' +
        '<div class="mp-chips">' + chips + '</div></div>' +
      '<div class="mp-sec"><div class="mp-head"><h2>播放列表</h2><span class="mp-sec-hint">' +
        esc(playlists.length ? playlists.length + ' 个列表' : '保存在本机') + '</span></div>' + plHTML + '</div>' +
      '<div class="mp-sec"><div class="mp-head"><h2>离线单集</h2><span class="mp-sec-hint">' +
        esc(offline.length ? offline.length + ' 集 · 断网也能听' : '断网也能听') + '</span></div>' + offHTML + '</div>' +
      '<div class="mp-sec"><div class="mp-listen-note">模式只是把一组设置打包：切换时界面、播完之后、睡眠定时一起改，之后随时可以单独调。</div></div>';
  } catch (err) {
    host.textContent = 'ERR ' + err.message;
  }
  mtListenSchedule();
}

function mtListenApplyMode(id) {
  const mode = MT_LISTEN_MODES.find(item => item.id === id);
  if (!mode) return;
  // 点已经选中的那张：不重跑一遍设置（睡眠那张会把 30 分钟重新计起，等于偷偷又续了一段）
  if (mtListenModeNow() === id) { showToast('已经是「' + mode.name + '」模式，设置没变。'); return; }
  mtSetAppearance(mode.set.appearance);
  mtSetContinue(mode.set.cont);
  mtSetSleep(mode.set.sleep);
  // 三个 setter 各自会弹 toasts（同一个 toast 元素，后写的盖前一个），最后这条留下
  showToast('已切换到「' + mode.name + '」：界面、播完之后、睡眠定时一起改了。');
  paintListeningMobile();
}

/* 点「播放」后手机上什么都不动：桌面把这个动作交给侧栏/底栏，手机没有那层。
   与 16 层处理 data-play-episode 的做法一致，等真正切集完成再进播放页。 */
function mtGotoPlayerSoon(ms) {
  setTimeout(() => {
    if (String(location.hash || '').indexOf('#/player') === 0) return;
    const cur = mtPcCurrent();
    if (!cur || !cur.slug || !cur.ep || !cur.ep.id) return;
    location.hash = '#/player/' + encodeURIComponent(cur.slug) + '/' + encodeURIComponent(cur.ep.id);
  }, ms || 650);
}

function bindListeningMobile(host) {
  host.addEventListener('click', event => {
    const modeBtn = event.target.closest('[data-mtmode]');
    if (modeBtn) { mtListenApplyMode(modeBtn.dataset.mtmode); return; }
    const apBtn = event.target.closest('[data-mtappearance]');
    if (apBtn) { mtSetAppearance(apBtn.dataset.mtappearance); paintListeningMobile(); return; }
    const ctBtn = event.target.closest('[data-mtcont]');
    if (ctBtn) { mtSetContinue(ctBtn.dataset.mtcont); paintListeningMobile(); return; }
    const sleepBtn = event.target.closest('[data-mtsleep]');
    if (sleepBtn) { mtSetSleep(sleepBtn.dataset.mtsleep); paintListeningMobile(); return; }
    // 这两个按钮的动作由 10 层的 document 委托执行，这里只负责「点完进播放页 / 重画」
    if (event.target.closest('[data-play-offline]')) { mtGotoPlayerSoon(650); return; }
    const plBtn = event.target.closest('[data-mtplplay]');
    if (plBtn) {
      try { lazyFn('05-transport-transcript-nav', 'playPlaylist')(plBtn.dataset.mtplplay, true); } catch (err) { console.error(err); }
      mtGotoPlayerSoon(900);
      return;
    }
    if (event.target.closest('[data-del-playlist]')) { setTimeout(() => paintListeningMobile(), 200); }
  });
}

function paintInboxMobile() {
  if (!isMobile()) return;
  const page = $('page-inbox');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtInboxBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtInboxBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  let rows = Array.isArray(app.inbox) ? app.inbox : [];
  if (!rows.length) {
    try { rows = lazyFn('15-store', 'readJSON')('myt-inbox', []) || []; } catch (err) { rows = []; }
  }
  const prog = readAllProgress() || {};
  const prepared = rows.map(item => {
    const show = showByKeySafe(item.showKey || item.show) || (app.subs || []).find(s => s.name === item.show || s.slug === item.show) || {};
    const key = show.slug || item.show || '';
    const epId = item.ep || item.id || '';
    let ep = null;
    try { ep = episodesOf(show).find(e => e.id === epId) || null; } catch (err) {}
    const rec = prog[(key || '') + ':' + epId] || null;
    return { item, show, key, epId, ep, rec };
  });
  // 分段：全部 / 未听 / 有文字稿（对齐原型 inbox()）
  const shown = prepared.filter(row => {
    if (inboxChip === 'unread') return !row.rec || !row.rec.d || row.rec.t < row.rec.d - 30;
    if (inboxChip === 'text') return !!(row.ep && (row.ep.transcript?.url || (Array.isArray(row.ep.words) && row.ep.words.length)));
    return true;
  });

  const body = shown.length
    ? mtGroupRows(shown.map(({ item, show, key, epId, ep, rec }) => {
      const attrs = 'data-play-episode data-key="' + esc(key) + '" data-ep="' + esc(epId) + '"';
      return {
        ts: item.date ? new Date(item.date).getTime() : (rec && rec.at) || 0,
        html: mtListRow(attrs, show, item.title || (ep && ep.title), [item.show || show.name, item.duration ? mpDur(item.duration) : (ep ? mpDur(ep.dur) : ''), mpAgo(item.date)]),
      };
    }))
    : '<div class="mp-note">' + (rows.length ? '这个分段没有待处理的单集。' : '收件箱是空的。开启订阅自动化并定时刷新后，新单集会自动进来。') + '</div>';

  mtTopAction('inbox', rows.length ? '清空' : '', 'mtInboxClear');
  try {
    host.innerHTML = MT_LIST_CHIPS('inbox', [['all', '全部'], ['unread', '未听'], ['text', '有文字稿']], inboxChip) + body;
  } catch (err) { host.textContent = 'ERR ' + err.message; }
}

function bindInboxMobile(host) {
  host.addEventListener('click', event => {
    const chip = event.target.closest('[data-mtchip="inbox"]');
    if (chip) { inboxChip = chip.dataset.val; paintInboxMobile(); return; }
    if (event.target.closest('#mtInboxClear')) {
      const legacy = $('inboxClearBtn');
      if (legacy) legacy.click();
      setTimeout(() => paintInboxMobile(), 120);
      return;
    }
    const act = event.target.closest('[data-inbox-played], [data-inbox-remove], [data-fav-episode], [data-queue-episode]');
    if (act) setTimeout(() => paintInboxMobile(), 160);
  });
}

/* ---------- 收听历史（瓦片 + 白卡行 + 进度线） ---------- */
function paintHistoryMobile() {
  if (!isMobile()) return;
  const page = $('page-history');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtHistoryBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtHistoryBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const all = readAllProgress() || {};
  const entries = Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  const finished = entries.filter(([, rec]) => rec.d && rec.t >= rec.d - 30).length;
  // 瓦片只有 100dp 宽，完整 "2026/12/5" 会溢出边框；同年只写 M/D，跨年才带年份
  const lastAt = entries[0]?.[1]?.at ? new Date(entries[0][1].at) : null;
  const last = lastAt
    ? (lastAt.getFullYear() === new Date().getFullYear()
      ? (lastAt.getMonth() + 1) + '/' + lastAt.getDate()
      : lastAt.getFullYear() + '/' + (lastAt.getMonth() + 1) + '/' + lastAt.getDate())
    : '—';

  // 分段筛选：对齐原型 history() 的 全部 / 今天 / 本周
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const weekStart = dayStart.getTime() - ((dayStart.getDay() + 6) % 7) * 864e5;
  const shown = entries.filter(([, rec]) => {
    const at = Number(rec.at) || 0;
    if (histChip === 'today') return at >= dayStart.getTime();
    if (histChip === 'week') return at >= weekStart;
    return true;
  });

  const tiles =
    '<div class="mp-st-tiles">' +
      '<div class="mp-st-tile"><b>' + entries.length + '<small>集</small></b><span>收听记录</span></div>' +
      '<div class="mp-st-tile"><b>' + finished + '<small>集</small></b><span>听完</span></div>' +
      '<div class="mp-st-tile"><b class="mp-st-date">' + esc(last) + '</b><span>最近一次</span></div>' +
    '</div>';

  const rows = shown.length
    ? mtGroupRows(shown.map(([progressId, rec]) => {
      const key = rec.key || progressId.split(':')[0];
      const epId = progressId.slice(key.length + 1).replace(/^:/, '');
      let show = {};
      try { show = showByKey(key) || {}; } catch (err) { show = {}; }
      const pct = rec.d ? Math.min(100, Math.round((rec.t / rec.d) * 100)) : 0;
      const attrs = 'data-resume data-key="' + esc(key) + '" data-ep="' + esc(epId) + '" data-t="' + Number(rec.t || 0) + '"';
      return { ts: rec.at, html: mtListRow(attrs, show, rec.title, [rec.show || show.name, mpDur(rec.d), pct ? pct + '%' : '', mpAgo(rec.at)]) };
    }))
    : '<div class="mp-note">' + (entries.length ? '这个分段还没有记录。' : '还没有收听记录。播放任意一集，进度会自动记在这里。') + '</div>';

  mtTopAction('history', entries.length ? '清除' : '', 'mtHistClear');
  try {
    host.innerHTML = MT_LIST_CHIPS('hist', [['all', '全部'], ['today', '今天'], ['week', '本周']], histChip) + tiles + rows;
  } catch (err) { host.textContent = 'ERR ' + err.message; }
}

function bindHistoryMobile(host) {
  host.addEventListener('click', event => {
    const chip = event.target.closest('[data-mtchip="hist"]');
    if (chip) { histChip = chip.dataset.val; paintHistoryMobile(); return; }
    if (event.target.closest('#mtHistClear')) {
      const legacy = $('historyClearBtn');
      if (legacy) legacy.click();
    }
    setTimeout(() => paintHistoryMobile(), 160);
  });
}

/* ---------- 收藏（白卡行，右侧星标） ---------- */
function paintFavoritesMobile() {
  if (!isMobile()) return;
  const page = $('page-favorites');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtFavBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtFavBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const items = [];
  try {
    (app.favorites || new Set()).forEach(key => {
      const at = String(key).indexOf(':');
      if (at < 0) return;
      items.push({ showKey: key.slice(0, at), epId: key.slice(at + 1) });
    });
  } catch (err) {}

  const prog = readAllProgress() || {};
  const rows = favChip === 'show'
    ? '<div class="mp-note">还没有收藏的节目。</div>'
    : (items.length
      ? mtGroupRows(items.map(item => {
        let show = {}, ep = null;
        try { show = showByKey(item.showKey) || {}; } catch (err) {}
        try { ep = episodesOf(show).find(e => e.id === item.epId) || null; } catch (err) {}
        const rec = prog[(item.showKey || '') + ':' + item.epId] || null;
        const title = (ep && ep.title) || (rec && rec.title) || item.epId;
        const attrs = 'data-play-episode data-key="' + esc(item.showKey) + '" data-ep="' + esc(item.epId) + '"';
        return { ts: (rec && rec.at) || 0, html: mtListRow(attrs, show, title, [show.name || item.showKey, rec ? mpDur(rec.d) : '', rec ? mpAgo(rec.at) : '']) };
      }))
      : '<div class="mp-note">还没有收藏的单集。在单集页点 ☆ 收藏。</div>');

  try {
    host.innerHTML = MT_LIST_CHIPS('fav', [['all', '全部'], ['show', '节目'], ['ep', '单集']], favChip) + rows;
  } catch (err) { host.textContent = 'ERR ' + err.message; }
}

function bindFavoritesMobile(host) {
  host.addEventListener('click', event => {
    const chip = event.target.closest('[data-mtchip="fav"]');
    if (chip) { favChip = chip.dataset.val; paintFavoritesMobile(); return; }
    setTimeout(() => paintFavoritesMobile(), 160);
  });
}

/* ---------- 播放队列（1:1 对齐原型 queue()） ----------
   正在播放（accent 淡底卡）→ 接下来 N 集（拖拽把手 / 封面 / 两行标题 / ×）→ 说明卡。 */
function queueDur(seconds) {
  const n = Number(seconds) || 0;
  if (!n) return '';
  if (n >= 3600) {
    const h = Math.floor(n / 3600);
    const m = Math.round((n % 3600) / 60);
    return h + ' 小时' + (m ? ' ' + m + ' 分钟' : '');
  }
  return Math.max(1, Math.round(n / 60)) + ' 分钟';
}

function paintQueueMobile() {
  if (!isMobile()) return;
  const page = $('page-queue');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtQueueBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtQueueBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const cur = state.current;
  const curShow = state.show;
  const queue = Array.isArray(app.queue) ? app.queue : [];

  // 原型 queue()：清空在顶栏，正文只有「正在播放」卡 + 「接下来 N 集」透明行 + 无边框提示卡
  mtTopAction('queue', (queue.length || cur) ? '清空' : '', 'mtQueueClear');

  host.innerHTML =
    '<div class="mp-grp">正在播放</div>' +
    (cur ? '<div class="mp-qnow">' +
      coverHTML(curShow || { slug: '', name: '' }, 'mp-ql-now', 52) +
      '<div class="mp-qnow-text"><span class="mp-qnow-kicker">正在播放</span><b>' + esc(cur.title || '(无标题)') + '</b></div>' +
      '<button type="button" class="mp-qnow-play" data-play-episode data-key="' + esc(curShow?.slug || '') + '" data-ep="' + esc(cur.id || '') + '" aria-label="继续播放">' + MP_PLAY + '</button>' +
    '</div>' : '<div class="mp-empty">还没有正在播放的单集</div>') +
    '<div class="mp-grp">接下来 ' + queue.length + ' 集</div>' +
    '<div class="mp-lrows q-rows">' +
      (queue.length ? queue.map((item, index) =>
        '<div class="mp-swipe" data-qidx="' + index + '">' +
          '<button type="button" class="mt-swipe-act" data-remove-queue="' + index + '">移除</button>' +
          '<div class="mp-qrow" data-qidx="' + index + '">' +
            '<span class="mp-qdrag" role="button" tabindex="0" aria-label="拖动调整顺序">' + MP_SORT + '</span>' +
            coverHTML({ slug: item.key, name: item.show || item.key }, 'mp-ql-art', 48) +
            '<button type="button" class="mp-qtext" data-play-episode data-key="' + esc(item.key) + '" data-ep="' + esc(item.ep) + '">' +
              '<span class="mp-qname">' + esc(item.title || '(无标题)') + '</span>' +
              '<span class="mp-qmeta">' + esc(item.show || '') + (item.duration ? ' · ' + queueDur(item.duration) : '') + '</span>' +
            '</button>' +
            '<button type="button" class="mp-qx" data-remove-queue="' + index + '" aria-label="移出队列">' + mtIcon('i-close') + '</button>' +
          '</div>' +
        '</div>').join('') : '<div class="mp-empty">队列是空的。在单集页点「加入队列」，或在播客页的单集行点「队列」。</div>') +
    '</div>' +
    '<div class="mp-qnote">' + mtIcon('i-info') + '<span>队列播完后自动停止。拖动 <i class="mp-qnote-handle">' + MP_SORT + '</i> 可调整顺序。</span></div>';

  const clear = $('mtQueueClear');
  if (clear) {
    clear.onclick = () => {
      const legacy = $('queueClearBtn');
      if (legacy) legacy.click();
      else { app.queue = []; try { renderQueue(); } catch (err) {} paintQueueMobile(); }
    };
  }
}

function bindQueueMobile(host) {
  host.addEventListener('click', () => {
    setTimeout(paintQueueMobile, 60);
  });
}

/* 队列行左滑 → 右侧露出红色「移除」：拖过 56dp 就停在 -88dp，点红块删掉这一条。
   只认横向手势；竖向留给页面滚动，拖动排序手柄（.mp-qdrag）不参与。 */
function mtQueueSwipeBind() {
  if (window.__mtQueueSwipeBound) return;
  window.__mtQueueSwipeBound = '1';
  const SWIPE_W = 88, TRIGGER = 56;
  let row = null, startX = 0, startY = 0, dx = 0, axis = '';
  const reset = (el) => { delete el.dataset.swiped; el.style.translate = ''; };
  const closeOthers = (keep) => {
    document.querySelectorAll('#mtQueueBody .mp-qrow[data-swiped="1"]').forEach(el => { if (el !== keep) reset(el); });
  };
  document.addEventListener('pointerdown', event => {
    const target = event.target;
    if (!target || !target.closest) return;
    const hit = target.closest('#mtQueueBody .mp-qrow');
    if (!hit) return;
    if (target.closest('.mp-qdrag') || target.closest('[data-remove-queue]')) return;
    row = hit; startX = event.clientX; startY = event.clientY; dx = 0; axis = '';
  }, { passive: true });
  document.addEventListener('pointermove', event => {
    if (!row) return;
    const mx = event.clientX - startX, my = event.clientY - startY;
    if (!axis) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (axis === 'y') { row = null; return; }
      closeOthers(row);
      row.classList.add('is-dragging');
    }
    if (axis !== 'x') return;
    dx = Math.max(-160, Math.min(0, mx));
    row.style.translate = dx + 'px';
    row.removeAttribute('data-swiped');
  }, { passive: true });
  const finish = (commit) => {
    if (!row) { dx = 0; return; }
    const el = row;
    row = null;
    el.classList.remove('is-dragging');
    if (commit && dx <= -TRIGGER) {
      el.dataset.swiped = '1';
      el.style.translate = '-' + SWIPE_W + 'px';
    } else {
      reset(el);
    }
    dx = 0;
  };
  document.addEventListener('pointerup', () => finish(true));
  document.addEventListener('pointercancel', () => finish(false));
  /* 点行里别处（播放、拖动、×）时把已经滑开的行收回去 */
  document.addEventListener('click', event => {
    if (!event.target || !event.target.closest) return;
    const act = event.target.closest('#mtQueueBody .mt-swipe-act');
    if (act) {
      /* 红块自己处理移除并重画：只靠 desktop 的 data-remove-queue 会改数据不重绘手机列表。 */
      event.preventDefault();
      event.stopPropagation();
      const idx = Number(act.dataset.removeQueue);
      if (Number.isFinite(idx) && Array.isArray(app.queue) && app.queue[idx]) {
        app.queue.splice(idx, 1);
        try { lazyFn('07-routes-pages', 'saveQueue')(); } catch (err) {}
        try { lazyFn('07-routes-pages', 'renderQueue')(); } catch (err) {}
        paintQueueMobile();
      }
      return;
    }
    if (!event.target.closest('#mtQueueBody')) return;
    const row2 = event.target.closest('.mp-qrow');
    if (row2 && row2.dataset.swiped === '1') return;
    closeOthers(null);
  }, true);
}

/* ---------- 电台（1:1 对齐原型 radioPage()） ----------
   正在直播 hero（圆台标 / 直播中·城市 / 节目名 / 时段条 / 收听）→ 我的电台 + chips → 圆台标行。 */
const radioLayer = () => layerObject('20-radio', 'radioStore');
let radioChip = 'all';

function radioTagsOf(station) {
  return (Array.isArray(station.tags) ? station.tags : []).map(tag => String(tag).toLowerCase());
}

const RADIO_COUNTRY_ZH = { Finland: '芬兰', 'United States': '美国', 'United Kingdom': '英国', Germany: '德国',
  France: '法国', Italy: '意大利', Spain: '西班牙', Netherlands: '荷兰', Sweden: '瑞典', Norway: '挪威',
  Denmark: '丹麦', Switzerland: '瑞士', Austria: '奥地利', Belgium: '比利时', Poland: '波兰',
  Russia: '俄罗斯', Ukraine: '乌克兰', Japan: '日本', China: '中国', 'Hong Kong': '香港', Taiwan: '台湾',
  Singapore: '新加坡', Korea: '韩国', 'South Korea': '韩国', Australia: '澳大利亚', Canada: '加拿大',
  Brazil: '巴西', Mexico: '墨西哥', India: '印度', Ireland: '爱尔兰', Portugal: '葡萄牙', Greece: '希腊',
  Turkey: '土耳其', Argentina: '阿根廷', Chile: '智利', Colombia: '哥伦比亚', Israel: '以色列' };
function radioCountry(station) {
  const raw = String(station.country || '').trim();
  return RADIO_COUNTRY_ZH[raw] || raw || '在线';
}

function radioHue(station) {
  const name = String(station.name || '');
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return hash;
}

function radioMetaLine(station) {
  const bits = [radioCountry(station), station.bitrate ? station.bitrate + ' kbps' : '', station.codec || '网络'].filter(Boolean);
  return bits.join(' · ');
}

/* 原型电台列表是三行：名称 15/600、当前节目 12、城市·频率 11。
   本地库里没有节目单和频率，第二/三行用分类与城市顶上，保证行结构与原型一致。 */
const RADIO_TAG_ZH = { news: '新闻', talk: '谈话', jazz: '爵士', classical: '古典', culture: '文化',
  pop: '流行', rock: '摇滚', dance: '舞曲', music: '音乐', sports: '体育', business: '财经', technology: '科技' };
function radioTagLine(station) {
  const tags = radioTagsOf(station).map(tag => RADIO_TAG_ZH[tag] || tag).filter(Boolean);
  return tags.length ? tags.slice(0, 2).join(' · ') : '直播';
}
function radioPlaceLine(station) {
  return [radioCountry(station), station.code || ''].filter(Boolean).join(' · ');
}

function radioHeroHTML(station) {
  if (!station) return '';
  const now = new Date();
  const from = String(now.getHours()).padStart(2, '0') + ':00';
  const to = String((now.getHours() + 1) % 24).padStart(2, '0') + ':00';
  const pct = Math.max(6, Math.round((now.getMinutes() / 60) * 100));
  const seq = (String(station.name || '?').match(/[A-Za-z]/g) || ['?']).slice(0, 3).join('').toUpperCase();
  /* 正在听这个台时按钮要变「正在听 / 暂停」（原型 `on ? '正在听' : '收听'`）。
     原来永远写「收听」，点了已经在播的台看起来毫无反应（实为暂停）。 */
  const on = !!(state.stream && state.stream.id === station.id);
  return '<article class="mp-live' + (on ? ' on' : '') + '">' +
    '<div class="mp-live-main">' +
      '<div class="mp-live-logo" style="background:radial-gradient(circle at 32% 26%, hsl(' + radioHue(station) + ' 62% 46%), hsl(' + radioHue(station) + ' 68% 30%) 74%)"><b>' + esc(seq) + '</b></div>' +
      '<div class="mp-live-text">' +
        '<div class="mp-live-kicker"><i></i>直播中 · ' + esc(radioCountry(station)) + '</div>' +
        '<h3>' + esc(station.name || '') + '</h3>' +
        '<div class="mp-live-sub">' + esc(radioTagLine(station)) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="mp-live-bar"><span style="width:' + pct + '%"></span></div>' +
    '<div class="mp-live-foot"><span>' + from + ' – ' + to + '</span>' +
      '<button type="button" class="mp-live-btn' + (on ? ' on' : '') + '" data-radio-hero="' + esc(station.id) + '">' + (on ? MP_PAUSE : MP_PLAY) + (on ? '正在听' : '收听') + '</button></div>' +
  '</article>';
}

function paintRadioMobile() {
  if (!isMobile()) return;
  const page = $('page-radio');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtRadioBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtRadioBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const store = radioLayer() || {};
  const rows = Array.isArray(store.rows) ? store.rows.slice() : [];
  const isFav = lazyFn('20-radio', 'radioIsFav');
  const favOnly = radioChip === 'fav';
  const list = rows.filter(station => {
    if (favOnly) return !!isFav(station.id);
    if (radioChip === 'news') return radioTagsOf(station).includes('news');
    if (radioChip === 'music') return radioTagsOf(station).some(tag => /jazz|classical|pop|rock|music|dance/.test(tag));
    if (radioChip === 'talk') return radioTagsOf(station).includes('talk');
    return true;
  });
  const hero = rows[0] || null;
  const favCount = rows.filter(station => !!isFav(station.id)).length;
  const chips = [['all', '全部'], ['fav', '收藏'], ['news', '新闻'], ['music', '音乐'], ['talk', '谈话']];

  host.innerHTML =
    '<section class="mp-sec first"><div class="mp-head"><h2>正在直播</h2>' +
      '<div class="mp-sec-hint">点一下就听，不用选集</div></div>' +
      (hero ? radioHeroHTML(hero) : '<div class="mp-skel mp-live-skel"></div>') +
    '</section>' +
    '<section class="mp-sec"><div class="mp-head"><h2>我的电台</h2>' +
      '<button type="button" class="mp-more" data-radio-add>添加 ›</button></div>' +
      '<div class="mp-chips">' + chips.map(([key, label]) =>
        '<button type="button" class="mp-chip' + (radioChip === key ? ' on' : '') + '" data-radio-chip="' + key + '">' + label + '</button>').join('') +
      '</div>' +
      '<div class="mp-radio-list">' +
        (list.length ? list.slice(0, 20).map(station => {
          const seq = (String(station.name || '?').match(/[A-Za-z]/g) || ['?']).slice(0, 3).join('').toUpperCase();
          const playing = !!(state.stream && state.stream.id === station.id);
          return '<button type="button" class="mp-rrow' + (playing ? ' on' : '') + '" data-radio-row="' + esc(station.id) + '">' +
            '<span class="mp-rlogo" style="background:radial-gradient(circle at 32% 26%, hsl(' + radioHue(station) + ' 58% 50%), hsl(' + radioHue(station) + ' 64% 34%) 74%)"><b>' + esc(seq) + '</b></span>' +
            '<span class="mp-rtext"><span class="mp-rname">' + esc(station.name || '') +
              (playing ? '<i class="mp-rrow-dot" aria-hidden="true"></i>' : '') +
              (isFav(station.id) ? '<i class="mp-rstar">★</i>' : '') + '</span>' +
              '<span class="mp-rprog">' + esc(radioTagLine(station)) + '</span>' +
              '<span class="mp-rmeta">' + esc(radioPlaceLine(station)) + '</span></span>' +
            '<span class="mp-rchev">' + MP_CHEV + '</span></button>';
        }).join('') : '<div class="mp-empty">还没有收藏的电台</div>') +
      '</div></section>';

  const sub = $('mtHomeDate');
  if (sub) sub.textContent = rows.length + ' 个台 · ' + favCount + ' 个收藏';
}

/* ---------- 添加电台浮层（原型 addStation，app.js:782） ----------
   「添加 ›」原来调 radioOpen()——只是把本页重画一遍，既没有添加界面也没有 toast，
   hash 不变、看起来就是死键。原型这里是浮层：搜索 / 按城市浏览 / 粘贴直播流地址 /
   从 OPML 导入。真功能都在 20-radio（radioAddMine / radioImportMine / radioSavePrefs）。 */
function mtRadioAddSheet() {
  const old = $('mtRadioAdd');
  if (old) old.remove();
  const store = lazyFn('20-radio', 'radioStore') || {};
  const rows = Array.isArray(store.rows) ? store.rows : [];
  // 「按城市浏览」列出当前已加载电台里真实存在的国家，点了就切该国的榜单
  const cities = [];
  rows.forEach(station => {
    const code = String(station.code || '').toUpperCase();
    const name = String(station.country || '').trim();
    if (!code || !name || cities.length >= 6 || cities.some(it => it.code === code)) return;
    cities.push({ code, name });
  });
  const sheet = document.createElement('div');
  sheet.id = 'mtRadioAdd';
  sheet.className = 'mt-ras';
  sheet.innerHTML =
    '<div class="mt-ras-scrim" data-ras-close></div>' +
    '<div class="mt-ras-panel" role="dialog" aria-label="添加电台">' +
      '<div class="mt-ras-grab" aria-hidden="true"></div>' +
      '<div class="mt-ras-head"><h3>添加电台</h3>' +
        '<button type="button" class="mt-ras-x" data-ras-close aria-label="关闭">' + mtIcon('i-close') + '</button></div>' +
      '<div class="mt-ras-q"><div class="mp-field">' + MP_SEARCH +
        '<input id="mtRasQuery" placeholder="搜索电台名、城市或频率" autocomplete="off"></div></div>' +
      '<div class="mt-ras-results" id="mtRasResults" hidden></div>' +
      '<div class="mt-ras-acts" id="mtRasActs">' +
        '<button type="button" class="mt-ras-act" data-ras="stream"><span class="mt-ras-ic">' + mtIcon('i-link') + '</span>' +
          '<span class="mp-step-t"><b>粘贴直播流地址</b><small>m3u8 / Icecast / Shoutcast</small></span>' + MP_CHEV + '</button>' +
        '<button type="button" class="mt-ras-act" data-ras="city"><span class="mt-ras-ic">' + mtIcon('i-radio') + '</span>' +
          '<span class="mp-step-t"><b>按城市浏览</b><small>' + esc(cities.length ? cities.slice(0, 4).map(it => it.name).join(' · ') : '伦敦 · 纽约 · 巴黎 · 东京 · 悉尼') + '</small></span>' + MP_CHEV + '</button>' +
        '<button type="button" class="mt-ras-act" data-ras="opml"><span class="mt-ras-ic">' + mtIcon('i-db') + '</span>' +
          '<span class="mp-step-t"><b>从 OPML 导入</b><small>从其他播放器迁移电台列表</small></span>' + MP_CHEV + '</button>' +
      '</div>' +
      '<div class="mt-ras-form" id="mtRasForm" hidden>' +
        '<input id="mtRasName" placeholder="电台名称" autocomplete="off">' +
        '<input id="mtRasUrl" placeholder="直播流地址 https://…" inputmode="url" autocapitalize="off" autocomplete="off">' +
        '<button type="button" class="mt-ras-add" id="mtRasAdd">加入我的电台</button>' +
      '</div>' +
      '<div class="mt-ras-cities" id="mtRasCities" hidden></div>' +
      '<input type="file" id="mtRasFile" accept=".opml,.xml,application/xml,text/xml" hidden>' +
    '</div>';
  document.body.appendChild(sheet);
  const close = () => {
    if (sheet.classList.contains('mt-ras-out')) return;
    sheet.classList.add('mt-ras-out');
    setTimeout(() => sheet.remove(), 220);
  };
  const panel = sheet.querySelector('.mt-ras-panel');
  const query = sheet.querySelector('#mtRasQuery');
  const results = sheet.querySelector('#mtRasResults');
  const acts = sheet.querySelector('#mtRasActs');
  const form = sheet.querySelector('#mtRasForm');
  const cityBox = sheet.querySelector('#mtRasCities');
  const file = sheet.querySelector('#mtRasFile');

  const paintResults = () => {
    const q = String(query.value || '').trim().toLowerCase();
    if (!q) { results.hidden = true; results.innerHTML = ''; return; }
    const hit = rows.filter(station => (
      String(station.name || '').toLowerCase().includes(q) ||
      String(station.country || '').toLowerCase().includes(q) ||
      String(station.lang || '').toLowerCase().includes(q) ||
      (Array.isArray(station.tags) ? station.tags.join(' ') : '').toLowerCase().includes(q)
    )).slice(0, 8);
    results.hidden = false;
    results.innerHTML = hit.length
      ? hit.map((station, i) => '<button type="button" class="mt-ras-hit" data-ras-hit="' + i + '">' +
          '<span class="mt-ras-hitn">' + esc(station.name || '') + '</span>' +
          '<span class="mt-ras-hitm">' + esc([station.country, station.bitrate ? station.bitrate + ' kbps' : ''].filter(Boolean).join(' · ')) + '</span></button>').join('')
      : '<div class="mt-ras-empty">这一页里没有匹配的台。换「粘贴直播流地址」直接加。</div>';
    results.dataset.hit = JSON.stringify(hit.map(station => station.id));
  };

  sheet.addEventListener('click', event => {
    if (event.target.closest('[data-ras-close]')) { close(); return; }
    const hit = event.target.closest('[data-ras-hit]');
    if (hit) {
      let ids = [];
      try { ids = JSON.parse(results.dataset.hit || '[]'); } catch (err) {}
      const station = rows.find(item => item.id === ids[Number(hit.dataset.rasHit)]);
      if (station) {
        close();
        try { lazyFn('20-radio', 'radioPlay')(station); } catch (err) {}
        paintRadioMobile();
      }
      return;
    }
    const act = event.target.closest('[data-ras]');
    if (act) {
      const kind = act.dataset.ras;
      if (kind === 'stream') {
        acts.hidden = true;
        form.hidden = false;
        results.hidden = true;
        const name = sheet.querySelector('#mtRasName');
        if (name) name.focus();
        return;
      }
      if (kind === 'city') {
        if (!cities.length) { showToast('还没有加载到电台，先回列表刷新一下'); return; }
        acts.hidden = true;
        cityBox.hidden = false;
        cityBox.innerHTML = '<div class="mt-ras-cityhint">选一个国家，切到那个国家的榜单</div>' +
          cities.map(it => '<button type="button" class="mt-ras-city" data-ras-city="' + esc(it.code) + '">' + esc(it.name) + '</button>').join('');
        return;
      }
      if (kind === 'opml') { try { file.click(); } catch (err) {} }
      return;
    }
    const city = event.target.closest('[data-ras-city]');
    if (city) {
      try {
        lazyFn('20-radio', 'radioSavePrefs')({ country: city.dataset.rasCity, tab: 'top' });
        lazyFn('20-radio', 'radioLoad')();
      } catch (err) {}
      close();
      paintRadioMobile();
    }
  });

  if (query) query.addEventListener('input', paintResults);
  const addBtn = sheet.querySelector('#mtRasAdd');
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      const name = sheet.querySelector('#mtRasName');
      const url = sheet.querySelector('#mtRasUrl');
      let ok = false;
      try { ok = !!lazyFn('20-radio', 'radioAddMine')(name ? name.value : '', url ? url.value : ''); } catch (err) {}
      if (!ok) return;
      showToast('已加入我的电台。');
      close();
      paintRadioMobile();
    });
  }
  if (file) {
    file.addEventListener('change', () => {
      const picked = file.files && file.files[0];
      if (!picked) return;
      const reader = new FileReader();
      reader.onload = () => {
        let added = 0;
        try { added = Number(lazyFn('20-radio', 'radioImportMine')(String(reader.result || ''))) || 0; } catch (err) {}
        file.value = '';
        if (added) { close(); paintRadioMobile(); }
      };
      reader.onerror = () => { showToast('读取文件失败。'); file.value = ''; };
      reader.readAsText(picked);
    });
  }
  void panel;
}

function bindRadioMobile(host) {
  /* 电台被停掉（含死链看门狗）时把这一页的状态擦掉，不然还挂着「正在听」 */
  if (!document.body.dataset.mtRadioStop) {
    document.body.dataset.mtRadioStop = '1';
    document.addEventListener('myt:radio-stop', () => {
      if (isMobile() && mtHashArgs()[0] === 'radio') paintRadioMobile();
    });
  }
  host.addEventListener('click', event => {
    const chip = event.target.closest('[data-radio-chip]');
    if (chip) { radioChip = chip.dataset.radioChip; paintRadioMobile(); return; }
    const hero = event.target.closest('[data-radio-hero]');
    if (hero) {
      try { lazyFn('20-radio', 'radioPlay')(lazyFn('20-radio', 'radioById')(hero.dataset.radioHero)); } catch (err) {}
      // 播/停之后重绘：按钮要变「正在听 / 暂停」，行要打上正在播的标记
      paintRadioMobile();
      return;
    }
    const row = event.target.closest('[data-radio-row]');
    if (row) {
      try { lazyFn('20-radio', 'radioPlay')(lazyFn('20-radio', 'radioById')(row.dataset.radioRow)); } catch (err) {}
      paintRadioMobile();
      return;
    }
    if (event.target.closest('[data-radio-add]')) {
      try { mtRadioAddSheet(); } catch (err) { console.error(err); }
    }
  });
}


/* ---------- 设置列表（1:1 对齐原型 settings()） ----------
   navbar + 搜索设置项 → 单张白卡 9 行（44 图标盒 / 名称 16 / 右侧值 13 / ›）→ 说明卡。 */
function mtSettingValue(id) {
  const storeRead = lazyFn('15-store', 'readJSON');
  try {
    if (id === 'play') {
      const prefs = storeRead('myt-prefs', {}) || {};
      const rate = Number(prefs.speed || prefs.rate || 1) || 1;
      return rate.toFixed(1) + '× · 睡眠关';
    }
    if (id === 'reader') {
      const reader = storeRead('myt-reader', {}) || {};
      return (reader.zh === 'off' ? '仅英文' : '双语并排') + ' · 衬线';
    }
    if (id === 'theme') {
      // 主题 id 挂在 <html data-theme>，不额外读盘。
      const theme = document.documentElement.dataset.theme || 'light';
      return THEME_NAMES[theme] || (theme === 'light' ? '浅色' : '跟随系统');
    }
  } catch (err) {}
  if (id === 'rss') return app.subs.length + ' 个节目';
  // 这一行是「下载与存储」，值必须说存储：原来抄了「N 集已听」，和下面下载页的
  // 「已用 0 B / 8 GB」互相打脸（模拟器实测）。
  if (id === 'downloads') {
    const entries = offlineEntries();
    const bytes = entries.reduce((n, e) => n + (Number(e.size) || 0) + (Number(e.transcriptSize) || 0), 0);
    return '已用 ' + fmtBytes(bytes);
  }
  if (id === 'study') return '已配置';
  if (id === 'plugins') return '内置插件';
  if (id === 'data') return '自动备份 开';
  return '1.2.0';
}

function paintSettingsListMobile() {
  if (!isMobile()) return;
  const page = $('page-settings');
  if (!page) return;
  page.classList.add('mt-native');
  let host = $('mtSettingsBody');
  if (!host) {
    host = document.createElement('div');
    host.id = 'mtSettingsBody';
    host.className = 'mt-home-body';
    page.appendChild(host);
  }
  host.hidden = false;

  const rows = [
    { icon: 'i-play', name: '播放', val: mtSettingValue('play'), pane: 'play' },
    { icon: 'i-book', name: '文字稿与字幕', val: mtSettingValue('reader'), pane: 'reader' },
    { icon: 'i-sun', name: '外观', val: mtSettingValue('theme'), pane: 'theme' },
    { icon: 'i-link', name: '订阅与 RSS', val: mtSettingValue('rss'), pane: 'rss' },
    { icon: 'i-download', name: '下载与存储', val: mtSettingValue('downloads'), route: 'downloads' },
    { icon: 'i-spark', name: 'AI 接口', val: mtSettingValue('study'), pane: 'study' },
    { icon: 'i-plug', name: '插件', val: mtSettingValue('plugins'), pane: 'plugins' },
    { icon: 'i-db', name: '数据管理', val: mtSettingValue('data'), pane: 'data' },
    { icon: 'i-info', name: '关于', val: mtSettingValue('about'), pane: 'about' },
  ];

  host.innerHTML =
    '<div class="mlib-search"><div class="mp-field">' + MP_SEARCH +
      '<input id="mtSetQ" placeholder="搜索设置项" autocomplete="off"></div></div>' +
    '<div class="mp-setlist">' + rows.map(row =>
      '<button type="button" class="mp-setrow"' +
      (row.pane ? ' data-setpane="' + row.pane + '"' : ' data-route="' + row.route + '"') + '>' +
      '<span class="mp-icbox">' + mtIcon(row.icon) + '</span>' +
      '<span class="mp-setname">' + esc(row.name) + '</span>' +
      '<span class="mp-setval">' + esc(row.val) + '</span>' +
      '<span class="mp-setchev">' + MP_CHEV + '</span></button>').join('') + '</div>' +
    '<div class="mp-setnote">播放速度、睡眠定时、译文显示这些高频项，在播放页和阅读页可以直接改，不用进设置。</div>';

  const input = $('mtSetQ');
  if (input) {
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      host.querySelectorAll('.mp-setrow').forEach(row => {
        row.hidden = !!q && !row.textContent.toLowerCase().includes(q);
      });
    });
  }
  host.onclick = event => {
    const row = event.target.closest('.mp-setrow');
    if (!row) return;
    if (row.dataset.route) {
      try { navigate(row.dataset.route); } catch (err) {}
      return;
    }
    const key = row.dataset.setpane;
    if (!key) return;
    try {
      lazyFn('17-mobile-nav', 'switchSettingsPane')(page, key);
      lazyFn('17-mobile-nav', 'setSettingsMode')(page, key);
      mtPanePluginHint(page, key);
    } catch (err) {}
  };
}

/* 字幕插件关着时，「文字稿与字幕 / AI 接口」这些分组里的开关改了不生效。
   桌面靠「静默改落到插件分组」提示，手机上那等于「点它却去了别处」——分组照常进，
   顶部挂一条说明 + 直达插件的出口（data-mt-pane 走 mtGotoSettingsPane）。 */
function mtPanePluginHint(page, key) {
  if (!page || !['reader', 'study', 'models'].includes(key)) return;
  const pane = page.querySelector('#pane-' + key);
  if (!pane) return;
  pane.querySelectorAll(':scope > .mt-pane-hint').forEach(el => el.remove());
  if (mtSubtitlesOn()) return;
  const hint = document.createElement('div');
  hint.className = 'mt-pane-hint';
  hint.innerHTML = '<span>这些设置要开启「文字稿」插件才会生效。</span>' +
    '<button type="button" class="mt-pane-hint-go" data-mt-pane="plugins">去开启插件</button>';
  pane.prepend(hint);
}

function paintMeCounts() {
  const progress = readAllProgress() || {};
  const listened = Object.keys(progress).length;
  putCount('meSubCount', app.subs.length);
  putCount('meListenedCount', listened);
  putCount('meQueueCount', app.queue.length);
  /* 「历史」数字必须和历史页同一个数据源：历史页列的是 progress（有播放位置的单集），
     原来这里读 app.played（听完标记集合），真实设备上会出现「我的 · 历史 0」而
     历史页里明明有 4 条 —— 用户点进去只会以为是丢了数据。 */
  putCount('meHistoryCount', listened);
  putCount('meFavCount', app.favorites.size);
  putCount('meNotesCount', app.notes.length);
  putCount('meInboxCount', app.inbox.length);
  putCount('meBookmarkCount', app.bookmarks.length);
  // 下载瓦片原来没人写值，角标永远是空的（原型「下载 2」）。
  putCount('meDownloadCount', offlineEntries().length);
  // 快捷瓦片上的角标只在有未读/有内容时出现（原型：0 不画圈）
  for (const id of ['meInboxCount', 'meQueueCount', 'meHistoryCount', 'meDownloadCount']) {
    const badge = $(id);
    if (!badge) continue;
    const value = Number(badge.textContent) || 0;
    badge.hidden = value <= 0;
    if (value > 99) badge.textContent = '99+';
  }
  paintMeMonth(progress);
}

/* ---------- 本月收听卡（原型 .me-card）：本月时长 + 7 日柱状 + 三项统计。真实数据，空则整卡隐藏。 ---------- */
function mtReadCount() {
  try {
    const readJSON = lazyFn('15-store', 'readJSON');
    const all = readJSON ? readJSON('myt-read', {}) : null;
    return all && typeof all === 'object' ? Object.keys(all).length : 0;
  } catch (err) { return 0; }
}
function paintMeMonth(progress) {
  const host = $('mtMeMonth');
  if (!host) return;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const records = Object.entries(progress || {}).map(([, rec]) => rec);
  const month = records.filter(rec => (Number(rec.at) || 0) >= monthStart);
  const total = month.reduce((sum, rec) => sum + Math.min(Number(rec.t) || 0, Number(rec.d) || Number(rec.t) || 0), 0);
  if (!month.length) { host.hidden = true; host.replaceChildren(); return; }
  const minutes = Math.round(total / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const finished = month.filter(rec => rec.d && Number(rec.t) >= Number(rec.d) - 30).length;
  const dayKeys = new Set(month.map(rec => new Date(Number(rec.at) || 0).toDateString()));
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 60; i++) {
    if (!dayKeys.has(cursor.toDateString())) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  const days = [];
  let maxDay = 1;
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    const sec = month.filter(rec => Number(rec.at) >= d.getTime() && Number(rec.at) < next.getTime())
      .reduce((sum, rec) => sum + (Number(rec.t) || 0), 0);
    days.push({ sec });
    maxDay = Math.max(maxDay, sec);
  }
  /* 柱色只认「这天有没有听」：原来 .on 是「是不是今天」，于是今天 0 秒也是一块红、
     真正听过的日子灰着；没听的那天交给 CSS 收成小圆点。 */
  const barHTML = sec => sec
    ? '<i class="on" style="height:' + Math.max(8, Math.round(sec / maxDay * 34)) + 'px"></i>'
    : '<i data-zero="1"></i>';
  host.hidden = false;
  host.innerHTML =
    '<div class="mm-k">本月收听</div>' +
    '<div class="mm-big"><b>' + hours + '</b><small>小时</small><b>' + rest + '</b><small>分</small></div>' +
    '<div class="mm-bars">' + days.map(d => barHTML(d.sec)).join('') + '</div>' +
    '<div class="mm-stats">' +
      '<div><b>' + finished + '</b><span>听完的集</span></div>' +
      '<div><b>' + streak + '</b><span>连续天数</span></div>' +
      '<div><b>' + mtReadCount() + '</b><span>读过文字稿</span></div>' +
    '</div>';
}

/* 路由切完调用：定壳型、定返回键、顺手刷当前页的计数。 */
function syncMobileShell(page) {
  if (!isMobile()) return;
  /* 动效层先定方向：.page.active 刚切过、还没绘制，这里只改 <html data-mt-dir>，
     CSS 据此挑 push / pop / tab 的关键帧（见 22-mobile-motion）。 */
  mtRouteApplied(page);

  // 路由会用 className = '…' 整串重写 body，这里按标志位重新挂上，别只做删除。
  document.body.classList.toggle('reader-open', !!mtReaderOpen);
  const primary = PRIMARY.indexOf(page) > -1;
  document.documentElement.dataset.mtLayout = primary ? 'primary' : 'detail';
  hideTopAction(page);
  document.body.classList.toggle('mt-primary', primary);
  document.body.classList.toggle('mt-detail', !primary);
  const back = primary ? null : ensureBackButton();
  if (back) back.hidden = false;
  const old = $('mtBack');
  if (old && primary) old.hidden = true;
  // 二级页顶栏显示的是「页面是什么」而不是节目名：原型 queue=队列、episode=单集。
  // 桌面路由给的标题和原型不一致（书签=收藏、下载=下载管理），这里统一按原型写。
  const DETAIL_TITLES = {
    episode: '单集', queue: '队列', history: '收听历史', inbox: '收件箱', favorites: '收藏',
    bookmarks: '书签', downloads: '下载', local: '本地文件', stats: '统计与回顾',
    search: '搜索', settings: '设置',
  };
  const crumb = $('crumbName');
  if (crumb && !primary) {
    if (DETAIL_TITLES[page]) crumb.textContent = DETAIL_TITLES[page];
  }
  const head = $('mtHomeHead');
  const headPages = ['home', 'library', 'radio', 'discover', 'me'];
  if (head) head.hidden = headPages.indexOf(page) === -1;
  if (headPages.indexOf(page) > -1) paintHomeHead(page);
  if (page === 'home') paintHomeMobile();
  if (page === 'library') paintLibraryMobile();
  if (page === 'radio') {
    paintRadioMobile();
    const radioHost = $('mtRadioBody');
    if (radioHost && !radioHost.dataset.mtBound) { radioHost.dataset.mtBound = '1'; bindRadioMobile(radioHost); }
  }
  if (page === 'discover') paintDiscoverMobile();
  if (page !== 'discover' && $('mtChartSheet')) mtChartSheetOpen(false);
  if (page === 'me') paintMeCounts();
  if (page === 'settings') paintSettingsListMobile();
  if (page === 'podcast') paintPodcastMobile();
  if (page === 'episode') {
    requestAnimationFrame(() => paintEpisodeMobile());
    const epHost = $('mtEpisodeBody');
    if (epHost && !epHost.dataset.mtBound) { epHost.dataset.mtBound = '1'; bindEpisodeMobile(epHost); }
  }
  if (page === 'stats') paintStatsMobile();
  if (page === 'listening') {
    paintListeningMobile();
    const listenHost = $('mtListeningBody');
    if (listenHost && !listenHost.dataset.mtBound) { listenHost.dataset.mtBound = '1'; bindListeningMobile(listenHost); }
  }
  if (document.body.classList.contains('reader-open')) mtReaderPaint();
  if (page === 'favorites') {
    requestAnimationFrame(() => paintFavoritesMobile());
    const favList = $('favoriteList');
    if (favList && !favList.dataset.mtObs) {
      favList.dataset.mtObs = '1';
      new MutationObserver(() => paintFavoritesMobile()).observe(favList, { childList: true });
    }
    paintFavoritesMobile();
    const favHost = $('mtFavBody');
    if (favHost && !favHost.dataset.mtBound) { favHost.dataset.mtBound = '1'; bindFavoritesMobile(favHost); }
  }
  if (page === 'history') {
    requestAnimationFrame(() => paintHistoryMobile());
    const histList = $('historyList');
    if (histList && !histList.dataset.mtObs) {
      histList.dataset.mtObs = '1';
      new MutationObserver(() => paintHistoryMobile()).observe(histList, { childList: true });
    }
    paintHistoryMobile();
    const histHost = $('mtHistoryBody');
    if (histHost && !histHost.dataset.mtBound) { histHost.dataset.mtBound = '1'; bindHistoryMobile(histHost); }
  }
  if (page === 'inbox') {
    requestAnimationFrame(() => paintInboxMobile());
    const inboxList = $('inboxList');
    if (inboxList && !inboxList.dataset.mtObs) {
      inboxList.dataset.mtObs = '1';
      new MutationObserver(() => paintInboxMobile()).observe(inboxList, { childList: true });
    }
    paintInboxMobile();
    const inboxHost = $('mtInboxBody');
    if (inboxHost && !inboxHost.dataset.mtBound) { inboxHost.dataset.mtBound = '1'; bindInboxMobile(inboxHost); }
  }
  if (page !== 'search') document.body.classList.remove('mt-search-mode');
  if (page === 'search') {
    paintSearchMobile();
    const searchHost = $('mtSearchBody');
    if (searchHost && !searchHost.dataset.mtBound) { searchHost.dataset.mtBound = '1'; bindSearchMobile(searchHost); }
  }
  if (page === 'queue') {
    paintQueueMobile();
    mtQueueSwipeBind();
    const queueHost = $('mtQueueBody');
    if (queueHost && !queueHost.dataset.mtBound) { queueHost.dataset.mtBound = '1'; bindQueueMobile(queueHost); }
  }
  if (page === 'downloads') {
    paintDownloadsMobile();
    const dlList = $('downloadsGroups');
    if (dlList && !dlList.dataset.mtObs) {
      dlList.dataset.mtObs = '1';
      new MutationObserver(() => paintDownloadsMobile()).observe(dlList, { childList: true });
    }
  }
  if (page === 'local') {
    paintLocalMobile();
    const localList = $('localList');
    if (localList && !localList.dataset.mtObs) {
      localList.dataset.mtObs = '1';
      new MutationObserver(() => paintLocalMobile()).observe(localList, { childList: true });
    }
  }
  if (page === 'notes') paintNotesMobile();
  if (page === 'bookmarks') {
    paintBookmarksMobile();
    const bmList = $('bookmarkList');
    if (bmList && !bmList.dataset.mtObs) {
      bmList.dataset.mtObs = '1';
      new MutationObserver(() => paintBookmarksMobile()).observe(bmList, { childList: true });
    }
  }
  if (page === 'player') {
    try { mtBindPlayerCover(); } catch (err) {}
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
// 跨域封面读不到像素（画布被污染、getImageData 抛 SecurityError）时返回 null，上层保持主题色，不许抛。
// 刻意不设 crossOrigin：CDN 封面不返 ACAO，设了会多一次必然失败的请求 + 两条控制台报错；
// 不设则走缓存里的同一张图，被污染也只是这里 catch 回落，结果一样。
function coverAccent(url) {
  return new Promise(resolve => {
    if (!url || !/^(http|https|data|blob|\/)/i.test(String(url))) { resolve(null); return; }
    const img = new Image();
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
  mtGotoSettingsPane('theme');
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
  mtBindSectionDelegates();
  if (!isMobile()) return;
  ensureBackButton();
  bindOnce($('mtBack'), 'mtBound', goBack);
  bindOnce($('meThemeBtn'), 'mtBound', openThemeSettings);
  bindOnce($('meAllBtn'), 'mtBound', () => openMoreSheet());
  // 原型迷你条是「回退 15 秒 + 播放/暂停」两颗键，不带上一集/下一集。
  bindOnce($('miniBack15'), 'mtBound', () => { try { seekBy(-15); } catch (err) {} });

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
  // 阅读层不进路由（hash 仍是 #/player/<slug>/<ep>）：别的入口把 hash 改走之后，
  // 阅读层会一直盖在上面——深链、通知、脚本跳转都会撞上，看着像页面卡死。
  // 只要离开播放路由就收起阅读层。
  if (!window.__mtReaderHashGuard) {
    window.__mtReaderHashGuard = '1';
    window.addEventListener('hashchange', () => {
      if (!mtReaderOpen) return;
      if (String(location.hash || '').indexOf('#/player/') !== 0) mtSetReaderMode(false);
    });
  }
  // 设置页的两级：离开设置路由就退回一级列表，下次进来不会停在上次那个分组里。
  if (!window.__mtSettingsModeGuard) {
    window.__mtSettingsModeGuard = '1';
    window.addEventListener('hashchange', () => {
      if (String(location.hash || '').indexOf('#/settings') === 0) return;
      const setMode = lazyFn('17-mobile-nav', 'setSettingsMode');
      const settingsPage = $('page-settings');
      if (setMode && settingsPage && settingsPage.dataset.mtPane) {
        try { setMode(settingsPage, ''); } catch (err) {}
      }
    });
  }
  // 状态变化（订阅/退订、收藏、加队列、删除本地文件…）之后 05 会派发 myt:state-change，
  // 手机这一套页面自己重画一次；不然按钮文案和计数会停在旧值。
  if (!window.__mtStateChangeGuard) {
    window.__mtStateChangeGuard = '1';
    document.addEventListener('myt:state-change', event => {
      const page = (event && event.detail && event.detail.page) ||
        (String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'home');
      try { syncMobileShell(page); } catch (err) { console.error(err); }
    });
  }
  // 进播放页前先记住列表里那张封面在哪，进页后从那个位置长过来。
  document.addEventListener('pointerdown', event => markCoverOrigin(event.target), { capture: true, passive: true });
  document.addEventListener('click', event => markCoverOrigin(event.target), { capture: true });
  const page = String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'home';
  try { syncMobileShell(page); } catch (err) { console.error(err); document.title = 'ERR:' + (err && err.message); }
  // 首页内容是按数据现算的：桌面那套渲染每次改完都会重写 .ledger-home，
  // 这里跟着它的变化重算一次（订阅、播放、加队列都会走到这条路）。
  const legacy = document.querySelector('#page-home .ledger-home');
  if (legacy && typeof MutationObserver === 'function' && !legacy.dataset.mtWatch) {
    legacy.dataset.mtWatch = '1';
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; paintHomeMobile(); });
    }).observe(legacy, { childList: true, subtree: true, characterData: true });
  }
  // 「换一批」只渲染了按钮、没人接点击：点一次游标后移 5 个再重绘（到末尾自动绕回）。
  if (!window.__mtRecRefreshBound) {
    window.__mtRecRefreshBound = '1';
    document.addEventListener('click', event => {
      const btn = event.target && event.target.closest ? event.target.closest('.mp-refresh') : null;
      if (!btn) return;
      homeRecOffset += 5;
      const page = btn.closest('.page');
      try {
        if (page && page.id === 'page-podcast') paintPodcastMobile();
        else paintHomeMobile();
      } catch (err) { console.error(err); }
    });
  }
  // 顶栏右侧动作（.mt-topact）由这里统一分发：按钮挂在 .topbar 上，不在页面 host 里，
  // 页面自己的委托收不到。
  if (!window.__mtTopactBound) {
    window.__mtTopactBound = '1';
    document.addEventListener('click', event => {
      const btn = event.target.closest ? event.target.closest('.mt-topact') : null;
      if (!btn || btn.hidden) return;
      const which = btn.dataset.mtTopact;
      event.preventDefault();
      if (which === 'queue') {
        const legacy = $('queueClearBtn');
        if (legacy) legacy.click();
        else { app.queue = []; try { renderQueue(); } catch (err) {} }
        setTimeout(paintQueueMobile, 120);
        return;
      }
      if (which === 'inbox') {
        const legacy = $('inboxClearBtn');
        if (legacy) legacy.click();
        setTimeout(paintInboxMobile, 140);
        return;
      }
      if (which === 'history') {
        const legacy = $('historyClearBtn');
        if (legacy) legacy.click();
        setTimeout(paintHistoryMobile, 140);
        return;
      }
      if (which === 'downloads') {
        const legacy = $('downloadsRefresh');
        if (legacy) legacy.click();
        setTimeout(paintDownloadsMobile, 220);
        return;
      }
      if (which === 'local') {
        const legacy = $('localImportBtn');
        if (legacy) legacy.click();
        return;
      }
      if (which === 'notes') { mtNoteSheet(true); return; }
    });
    // 笔记页的 chip / 卡片 / 空态导入按钮 / 底部表单遮罩
    document.addEventListener('click', event => {
      const chip = event.target.closest ? event.target.closest('[data-mtchip="notes"]') : null;
      if (chip) { notesChip = chip.dataset.val; paintNotesMobile(); return; }
      if (event.target.closest('#mtLocalImport2')) {
        const legacy = $('localImportBtn');
        if (legacy) legacy.click();
      }
      if (event.target.closest('#noteSave')) setTimeout(() => { mtNoteSheet(false); paintNotesMobile(); }, 60);
    });
  }
  // 单集页同节目页：07 写入后再补画。
  const epView = $('episodeView');
  if (epView && typeof MutationObserver === 'function' && !epView.dataset.mtWatch) {
    epView.dataset.mtWatch = '1';
    new MutationObserver(() => {
      if (!$('mtEpisodeBody')) paintEpisodeMobile();
    }).observe(epView, { childList: true });
  }
  // 节目页正文会在路由渲染时整块重写，重写后把我们的版本再补回去。
  const podView = $('podcastView');
  if (podView && typeof MutationObserver === 'function' && !podView.dataset.mtWatch) {
    podView.dataset.mtWatch = '1';
    new MutationObserver(() => {
      if (!$('mtPodcastBody')) paintPodcastMobile();
    }).observe(podView, { childList: true });
  }
  // 电台目录是异步拉回来的（20-radio 自己写 #radioGrid），这边跟着重画一次。
  const rgrid = $('radioGrid');
  if (rgrid && typeof MutationObserver === 'function' && !rgrid.dataset.mtWatch) {
    rgrid.dataset.mtWatch = '1';
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; paintRadioMobile(); });
    }).observe(rgrid, { childList: true });
  }
  // 调试/验收钩子：检查脚本要能单独喂一张图验封面取色，不想为了它去伪造一整集播放状态。
  mtBindReader();
  window.__mtShell = { app, coverAccent, markCoverOrigin, mtSetReaderMode, paintHomeMobile, paintPlayerAccent, syncMobileShell, syncNetBar };
}

export { coverAccent, initMobileShell, mtSetReaderMode, paintHomeHead, paintHomeMobile, paintMeCounts, paintPlayerAccent, syncMobileShell };

registerLayer('21-mobile-shell', { coverAccent, initMobileShell, mtSetReaderMode, paintHomeHead, paintHomeMobile, paintMeCounts, paintPlayerAccent, syncMobileShell });

