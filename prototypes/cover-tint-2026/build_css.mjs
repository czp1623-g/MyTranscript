// 把可搬的两层 CSS 拼成一份「能直接贴进 themes/cover-tint.json 的 cssMobile」。
//
//   node build_css.mjs                      # 打到 stdout
//   node build_css.mjs D:/tmp/cover-tint.mobile.css
//
// 拼的是 theme.css（令牌 / 染色 / 玻璃 / 封面）+ screens.css（各屏版式）。
// board.css 是演示板外壳，不进产物。
//
// 产物开头会带一段「移植说明」：screens.css 里有几条是**原型脚手架**，真机没有
// .screen / .body 这层（21-mobile-shell.js 直接往 #mtHomeBody 之类的 region 里写），
// 贴进主题卡时要么删掉、要么改成宿主容器（.main / html[data-ui="mobile"]）。
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname);
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').trim();

const PREAMBLE = `/* ============================================================
   封面染色 · 可直接搬的 cssMobile（由 build_css.mjs 生成，别手改这份产物）
   ---------------------------------------------------------------------
   来源：theme.css + screens.css（board.css 是演示板，不搬）。

   选择器已经全部是应用真实存在的类名与 data-* 挂点，契约见 CONTRACT.md。
   贴进 themes/cover-tint.json 之前，处理下面这几组「原型脚手架」：

   1. .screen / .body / .sbar / .gesture
      原型自己搭的手机屏幕骨架。真机没有这层——21-mobile-shell.js 直接往
      #mtHomeBody / #mtLibraryBody / #mtPlayerCover 里写。删掉即可；
      .screen 的染色背景改成宿主主列（theme.css 里已经写了 .main 别名）。
   2. .screen.small ...
      原型用它模拟 360×640。真机换成 html[data-ui="mobile"] 或媒体查询。
   3. [data-wall] ...
      二维无限封面墙的绝对定位，原型专属（真机是有限网格）。
   4. .show-scroll / .lyr / .lv / .mt-rd / .mt-pcover 的 position:absolute + inset:0
      原型里它们是屏幕级覆盖层；真机对应 region 自带定位，改成 100%/flex 即可。
   5. .mp-rrow-dot + @keyframes mp-live-pulse
      宿主 player-mobile.css 5065 已经有一份（真机红点），这里是为了演示板复制的；
      贴进主题时可以删。
   6. .live-dot
      原型自己的「正在播」红点（胶囊 / 播放页 / 直播页用）。宿主没有这个类，
      要么留着（只在这几处生效），要么并进 .mp-rrow-dot。
   7. .mp-herocell* 与 .wall-recenter
      「墙＝首页」新增的两组（继续收听 hero 格 / 拖远后的找回 chip），宿主目前没有对应 DOM。
      落地时要先让 paintHomeMobile 把「继续收听」横滑卡渲染成 .mp-pcell.mp-herocell，
      并在墙面容器里放一颗 .wall-recenter，这两组规则才会命中；否则整段跳过。

   其余（.mp-* / .mt-* / .st-* / .ms-* / .msheet-* / .me-* / .mm-* / .nav /
   .dock / .dockpill / #mobileNav）都是真机类名，可以原样生效。
   ============================================================ */

`;

const out = PREAMBLE + read('theme.css') + '\n\n' + read('screens.css') + '\n';
const dest = process.argv[2];
if (dest) {
  fs.mkdirSync(path.dirname(path.resolve(dest)), { recursive: true });
  fs.writeFileSync(dest, out);
  console.log('ok', dest, out.length + ' bytes');
} else {
  process.stdout.write(out);
}
