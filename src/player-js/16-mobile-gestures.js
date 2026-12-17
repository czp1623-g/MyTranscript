// 16-mobile-gestures.js —— 手机点击层（点单集进播放页 / 换页回顶）。
//
// 这里原本还有一层「竖向手势」：上滑开播放器、播放器页下滑关闭。2026-12-06 在真机上验出来
// 它**永远不会触发**——浏览器把竖直拖动当成滚动接管时发的是 `pointercancel`，`pointerup` 根本不来
// （实测：down=1 / move=1 / cancel=1 / up=0，页面滚了、页面没跳）。要恢复得改成
// touchstart/touchmove + passive:false 自己 preventDefault，属于单独一轮的事；
// 手机现在有药丸、返回键、底栏三处入口，不缺这一下。
//
// 列表行左滑删除也同日删掉：它只认 `.ep-row, .me-row`，手机壳的行是
// `.mp-lrow / .mp-ncard / .mp-qrow`，一个都命中不了；动作按钮 `[data-bookmark-remove]` /
// `[data-dl-remove]` 全仓库也没有渲染方，等于纯死代码。

import { playTarget } from './05-transport-transcript-nav.js';

export function initMobileGestures() {
  const isMobileUI = () => document.documentElement.dataset.ui === 'mobile';
  const onPlayerPage = () => String(location.hash || '').indexOf('#/player') === 0;

  /* 手机上点「播放」必须进播放页：桌面靠面板/侧栏承接，手机没有那层，
     点了只出声或者干脆没反应，用户会以为按钮坏了。
     `[data-resume]`（历史行、书签卡）同样要进播放页——桌面上它只把播放器换成那一集、
     面板在侧栏里；手机上点完屏幕一动不动（hash 不变、也没有可见播放器），
     2026-12-06 扫描书签页时复现：卡片在、点了像没反应。 */
  document.addEventListener('click', event => {
    if (!isMobileUI() || onPlayerPage()) return;
    const el = event.target.closest && event.target.closest('[data-play-episode],[data-resume]');
    if (!el || !el.dataset.key || !el.dataset.ep) return;
    const key = el.dataset.key;
    const ep = el.dataset.ep;
    /* 这一集已经确定播不了（本地文件被移走、节目退订…）：10 层的委托已经给过
       「打不开」的 toast，别再把用户推进一个停在 00:00 的播放页再弹回来。
       只读 playTarget 的结果，不在这里重复提示。 */
    try {
      const target = playTarget(key, ep);
      if (target && target.ok === false) return;
    } catch (err) {}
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
