// 16-mobile-gestures.js —— 手机手势层（上滑开播放器 / 播放器页下滑关闭 / 列表行左滑）。
// 只在触屏手势触发时判形态，绑定一次、不按视口早退（桌面窗口先加载、视口后模拟时监听器会绑不上）。

/* 左滑露出一个动作，动作本身复用行里已有的那枚按钮：
   队列=移除、收藏=取消收藏、收件箱=忽略、书签/下载=删除。
   这样不用给每个页面写第二套业务逻辑，按钮藏起来只是视觉上不占位。 */
const SWIPE_ACTIONS = [
  { sel: '[data-remove-queue]', label: '移除' },
  { sel: '[data-fav-episode]', label: '取消收藏' },
  { sel: '[data-inbox-remove]', label: '忽略' },
  { sel: '[data-bookmark-remove]', label: '取消' },
  { sel: '[data-dl-remove]', label: '删除' },
];
const SWIPE_REVEAL = 88;

let swipe = null;      // { row, act, label, x0, y0, dx, active }
let swipeGuard = 0;    // 左滑松手后那一下 click 要吞掉，否则会顺手把单集播起来

function closeSwipeRow(row) {
  if (!row) return;
  row.classList.remove('mt-swiping');
  row.style.translate = '';
  const ghost = row.querySelector('.mt-swipe-act');
  if (ghost) ghost.remove();
  delete row.dataset.swiped;
}

export function initMobileGestures() {
  const isMobileUI = () => document.documentElement.dataset.ui === 'mobile';
  const onPlayerPage = () => String(location.hash || '').indexOf('#/player') === 0;
  let start = null;

  const record = event => {
    if (event.pointerType !== 'touch' || event.isPrimary === false) { start = null; return; }
    start = { x: event.clientX, y: event.clientY, t: Date.now() };
  };

  const release = event => {
    const from = start;
    start = null;
    if (!from || !isMobileUI()) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    const dt = Date.now() - from.t;
    if (dt > 700 || Math.abs(dy) < 90 || Math.abs(dx) > Math.abs(dy) * 0.6) return;

    if (!onPlayerPage() && dy < 0) {
      const dock = document.querySelector('.dock #miniOpen') || document.querySelector('.dock');
      if (dock && from.y > window.innerHeight - 140) dock.click();
      return;
    }
    if (onPlayerPage() && dy > 0 && from.y <= 170) {
      const back = document.querySelector('#readerBack');
      if (back) back.click();
    }
  };

  window.addEventListener('pointerdown', record, { capture: true, passive: true });
  window.addEventListener('pointerup', release, { capture: true, passive: true });
  window.addEventListener('pointercancel', () => { start = null; }, { capture: true, passive: true });

  /* ---------- 列表行左滑 ---------- */
  const swipeStart = event => {
    if (!isMobileUI() || event.pointerType !== 'touch') return;
    const row = event.target.closest && event.target.closest('.ep-row, .me-row');
    if (!row || row.closest('.mt-swipe-act')) return;
    if (row.dataset.swiped) { closeSwipeRow(row); swipeGuard = Date.now() + 350; return; }
    const hit = SWIPE_ACTIONS.map(a => (row.querySelector(a.sel) ? a : null)).find(Boolean);
    if (!hit) return;
    swipe = {
      row,
      act: row.querySelector(hit.sel),
      label: hit.label,
      x0: event.clientX,
      y0: event.clientY,
      dx: 0,
      active: false,
    };
  };

  const swipeMove = event => {
    if (!swipe || event.pointerType !== 'touch') return;
    const dx = event.clientX - swipe.x0;
    const dy = event.clientY - swipe.y0;
    if (!swipe.active) {
      if (dx > -12) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) return;
      swipe.active = true;
      swipe.row.classList.add('mt-swiping');
      const ghost = document.createElement('span');
      ghost.className = 'mt-swipe-act';
      ghost.textContent = swipe.label;
      swipe.row.appendChild(ghost);
    }
    swipe.dx = Math.max(-SWIPE_REVEAL - 12, Math.min(0, dx));
    swipe.row.style.translate = swipe.dx + 'px 0';
  };

  const swipeEnd = event => {
    const cur = swipe;
    swipe = null;
    if (!cur || !cur.active) return;
    swipeGuard = Date.now() + 100;
    cur.row.classList.remove('mt-swiping');
    const open = cur.dx <= -SWIPE_REVEAL * 0.55;
    if (open) {
      cur.dx = -SWIPE_REVEAL;
      cur.row.style.translate = -SWIPE_REVEAL + 'px 0';
      cur.row.dataset.swiped = '1';
    } else {
      closeSwipeRow(cur.row);
    }
  };

  window.addEventListener('pointerdown', swipeStart, { capture: true, passive: true });
  window.addEventListener('pointermove', swipeMove, { capture: true, passive: true });
  window.addEventListener('pointerup', swipeEnd, { capture: true, passive: true });
  window.addEventListener('pointercancel', () => { if (swipe) { const r = swipe.row; swipe = null; closeSwipeRow(r); } }, { capture: true, passive: true });

  /* 左滑后的点击：点在红块上 = 执行动作；点在行上 = 收起，不播单集。 */
  document.addEventListener('click', event => {
    const ghost = event.target.closest && event.target.closest('.mt-swipe-act');
    const row = event.target.closest && event.target.closest('.ep-row, .me-row');
    if (!row) return;
    if (Date.now() < swipeGuard) { event.preventDefault(); event.stopPropagation(); return; }
    if (ghost) {
      event.preventDefault();
      event.stopPropagation();
      const act = row.querySelector(SWIPE_ACTIONS.map(a => a.sel).join(','));
      closeSwipeRow(row);
      if (act) act.click();
      return;
    }
    if (row.dataset.swiped) {
      event.preventDefault();
      event.stopPropagation();
      closeSwipeRow(row);
    }
  }, { capture: true });

  /* 手机上点「播放」必须进播放页：桌面靠面板/侧栏承接，手机没有那层，
     点了只出声或者干脆没反应，用户会以为按钮坏了。 */
  document.addEventListener('click', event => {
    if (!isMobileUI() || onPlayerPage()) return;
    const el = event.target.closest && event.target.closest('[data-play-episode]');
    if (!el || !el.dataset.key || !el.dataset.ep) return;
    const key = el.dataset.key;
    const ep = el.dataset.ep;
    setTimeout(() => {
      if (onPlayerPage()) return;
      location.hash = '#/player/' + encodeURIComponent(key) + '/' + encodeURIComponent(ep);
    }, 600);
  }, { capture: true });


  /* 换页必须回到顶部：手机上从首页某张卡片点进详情，外壳滚动位置会被带过去，
     落点直接在节目列表中间。桌面有 jumpTop 兜底，手机这层再压一次更稳。 */
  const resetScroll = () => {
    if (!isMobileUI()) return;
    if (String(location.hash || '').indexOf('#/home') === 0) return;
    const shell = document.getElementById('shellMain');
    if (!shell) return;
    const zero = () => { shell.scrollTop = 0; };
    zero();
    requestAnimationFrame(zero);
    setTimeout(zero, 260);
  };
  window.addEventListener('hashchange', resetScroll);
}
