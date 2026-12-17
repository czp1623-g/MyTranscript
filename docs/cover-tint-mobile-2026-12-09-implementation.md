# cover-tint 手机主题收口：2026-12-09（2026-12-10 补全设置五类行、403 实网验收与 UI review）

对照 `docs/prototype-gap-audit-2026-12-09.md` 的 5 个系统性问题、3 个全局缺陷逐项落地。
原型源：`prototypes/cover-tint-2026/`（`app.js` / `screens.css` / `theme.css`）。

## 已落地

### 1. 首页就是封面墙（IA）

- `23-cover-tint.js` 启用 `HERO_R = 2`、`HERO_K = 1`，第 3 行第 2 格固定为「继续收听」；
  `wallHeroInfo / wallHeroHTML / wallPark / wallSyncRecenter / wallEnsureRecenter` 负责内容、
  停位与「↩ 继续收听」找回。原型 `wallPark()` 返回 `{ x: 0, y: HERO_R * pitch - 176 }`，同值。
- `21-mobile-shell.js` 的 `paintHomeMobile` 在 `ctOn() && ctView() === 'wall'` 时画墙并提前返回；
  `paintHomeHead` 墙态标题「播客」、副标题「N 个新单集 · M 个节目有更新」、右上「我的 / 设置」，
  「新 N」放进分段条第一格。播客库墙只保留 `节目 / 单集 / 主播` 三格，默认 `节目`。
- 分段条挂进 `#mtHomeHead` 的 `#mtWallSeg`（`.mt-home-body` 被顶栏 z-index 压住时芯片不可见）；
  `mtWallSegChipsHTML` 只出按钮，外层容器由 `mtWallSegNode` 建，避免重复包裹把芯片压到 26px。

### 2. 颜色只来自封面

- 编辑卡不再铺封面图 + scrim，改为 `--c1 / --c2` 品牌色渐变 + kicker / 节目名 / 最新一集 / 时长。
  `--c1` 走 `CT_BUILTIN_TINT`，`--c2` 由 `ctLift()` 提亮 26%；外站按 slug hash 生成 hsl。
- **编辑卡按原型分密度**：`mp-card-ep` 只在 `.wall-cells[data-density="big"]` 显示；1 格 89pt 里
  四层会把节目名压成「半行字 + 两道灰线」（原型 `screens.css:358` 原话），已由门禁钉住。
- **2026-12-11 编辑卡下线（刻意偏离原型）**：卡是按坐标取模 `mod(r·3+b·7+k·11,5)===0` 插的，
  跟内容无关，同一档节目的卡与封面格紧挨着排，观感就是「同样的节目有的有封面、有的没封面」，
  像丢了图。用户要求全铺封面 → `wallCardOf` 与 `mp-pcard` 分支删除，整面墙每格都走 `wallArt`。
  主题里 `.mp-pcard` 的样式**保留但不再有心跳**（回滚用）。
  门禁：`check_mobile_ui` 的「整面墙没有编辑卡，每格都铺封面」+
  `test_mobile_shell_guards.py::WallCoverOnlyTests`。
- **同日修回三段结构**：原型 `wallScreen()` 里**只有 `S.seg === 'shows'` 走 `wallHTML`**，
  单集 / 主播 / 新 N 是同一顶栏下的 `epRows` / `showRows` 行列表（app.js:678 原话
  「单集 / 主播是同一顶栏下的纵向列表，不是墙，也就不浮」）。宿主以前把这三段也塞进墙，
  同一档节目的几集铺同一张封面、只能靠底部标题区分。现在 21 层出
  `mtWallIsListSeg / mtLatestEpRows / mtUnreadEpRows / mtEpRowsHTML / mtShowRowsHTML / mtWallListHTML`，
  墙只挂节目段；列表段同时摘掉顶栏玻璃（`data-ct-wall`）并把 `#mtWallSeg` 从绝对定位
  放回文档流——否则芯片条（top:82 / 107–145）会溢进列表把第一行盖住。
- **2026-12-11 列表段对齐原型 shell（口径：全部对齐原型，但用真实数据）**：
  1. 主播段的数据池改成**目录全部节目**（原型 `showRows(SHOWS)`），不再只列订阅——
     只列订阅时这一段永远 4 行，原型 14 行。真实数据取 `app.builtinShows`
     （`mergeCatalog()` 之后带封面与 06 层补的 `author`）；没有 `itunes:author` 的源
     副行退回真实分类，**不再退回 `mtShowMeta` 的「N 集 · 已听完」**（那是订阅侧进度）。
  2. 顶栏改成静态、只有列表自己滚（原型 `.hdr` + `.body` 两层）：`paintHomeHead` 给列表段
     的页面挂 `data-ct-list`，`player-mobile.css` 第 52 节把 `.shell-main` 切成 flex 列、
     页面 `flex:1`、`.mt-home-body` 自己 `overflow-y:auto`。墙态不挂。
     另加了 `23-cover-tint` 的 `releaseWall()`——`wallResize()` 会给 `.page` / 宿主写行内
     `min-height: 一屏`，切回列表时那 844px 压着 flex，顶栏又会跟着整页滚。
  3. 单集页「加入列表」从第二位移到「分享」之后：前五枚（队列 / 下载 / 视频 / 收藏 / 分享）
     与原型 `episodeScreen` 顺序逐位对齐。它本身是原型没有的第六枚（桌面「＋ 列表」在手机上
     只有这一处入口，播放列表空态文案指着它），保留但排到末尾。
  门禁：`check_mobile_ui` 新增「主播段列目录全部节目」「列表段顶栏静态、只有列表自己滚」；
  `test_mobile_shell_guards.py::WallCoverOnlyTests` 新增两条静态守卫
  （`mtHostPool` / `releaseWall` / CSS 滚动分层）。
- **仍未对齐、已知缺口**：电台详情（`#mtStation`）原型是「台标 + 台名 + city · freq + 简介 +
  收听/收藏 + **今天节目单**」，我们是「台站信息（国家 / 语言 / 码率 / 分类）+ 同地区其他台」。
  Radio Browser 不提供节目单，docs/android-redesign-2026-12-05.md 里已把「节目单数据源」记成缺口；
  造一份假节目单不做——「用真实数据」这条口径下，这一块只能留真实可得的信息。
- **顺出来的三处同类错**（拿屏比对骨架 `D:/tmp/parity-struct.mjs` 查出来的：原型 `?only=phone&route=…`
  与应用 `#/…` 逐屏量容器种类 / 行数 / 标题）：
  1. 主播段副行原本是「N 集 · 已听完」（`mtShowMeta`），原型 `showRows()` 是 `s.host + ' · ' + s.freq`。
     照原型改回「主播 · 频率」——这段标题就叫「主播」，副行写集数等于把主播名藏了。
  2. 主播名原来哪都取不到：`parseFeed()` 只回 `title/artwork/description/episodes`，
     `site/shows.json` 也没有这个字段（`ctShowMeta` 于是永远退成「本站 / 站外」）。
     已把每个内置 feed 的 `<itunes:author>` 一次性写进 `site/shows.json` 的 `author`（13/15 档有名字，
     少数源没写 `itunes:author`，那几行走「N 集」兜底）。
  3. 「新 N」的 N 原来取 `app.inbox.length`（单集数），原型是 `unreadShows.length`（**有更新的节目数**），
     顶栏副行里才写集数。同一档节目进三集会写成「新 3」，跟副行「1 个节目有更新」自相矛盾，已改。
  门禁：`check_mobile_ui` 新增「主播段副行是主播 · 频率」「新 N 的 N 是有更新的节目数」。
- 去掉墙顶 196px 页级暗纱与 190px `--ct-tint` 染色纱，改 `#mtHomeHead[data-ct-wall="1"]::before`
  的 190px + `--safe-t` 玻璃（`backdrop-filter: blur(22px)`，渐变 `.9 → .78 → .5 → 0`）。
- hero 的 `::after` 保留原型 `.55 / .1 / .62` 竖向渐变，并叠加一层 `90deg` 左压暗纱（`.74 → .58 → .12 → 0`）；
  `z-index: 0` 让它真的压在封面图上（上一版图 `z-index: 0`、伪元素 `auto`，暗纱被图盖住，等于没有）。
- hero 封面 `object-position: 50% 100%`：2:1 格从方封面裁下半部，避开 SmartLess 这类「封面自带 RE-RELEASE 大字」
  与叠字标题撞字；标题 / 节目名 / kicker / 「全部」补 1px 描边。

### 3. 电台墙改频道卡

- `wallRadioArt` 不再满铺站外 favicon：品牌色块（`--rh` 色相）+ 声波纹理 `mp-rwave` + 大序号。
- `wallRadioCellHTML` 左下圆形 `mp-rlogo` 徽标 + `mp-rtext` 台名 / 当前在播；正在听才有薄荷环与频谱。
- 门禁实测：`mid` 档只画台名，`big` 档才露第二行。

### 4. 阅读页接歌词层

- `21-mobile-shell.js` 新增 `mtRdCueNodes / mtRdSyncLyric / mtRdLyricObserve`，按
  `#transcript .cue.active` 与 `state.activeCue` 算 `data-dist=0..4` + `data-side=cur/prev/next`。
- `player-mobile.css`：当前句 25px、前后 17px；dist 2/3/4 逐级 opacity + blur(0.5 / 1.1 / 1.8px)；
  隐藏句末 `.stamp`；当前词只用 `--accent` 染色，不加胶囊底。
- 门禁覆盖「当前句无底色 / 当前词只染色」；模拟器真实 240 句转写已验证：当前句 25px、
  当前词 `world.` 单色 accent，前后句按距离模糊。
- 当前句自动跟随：`mtRdSyncLyric` 只在 active index 变化时 `scrollCue(active,true)`，
  `mtSetReaderMode(true)` 重置 `mtRdLastActive` 允许重开再滚；实测播放从 13:19 → 14:21，
  当前句始终锚在内容区约 35%（`activeTop 183 / boxH 522`）。

### 5. 设置二级页设计语言

- `17-mobile-nav.js` 的 `setSettingsMode` 派发 `myt:settings-mode`；`21` 在 `.settings-layout`
  顶部插 `#mtSetChips` + `#mtSetPaneTitle`，**11 组**水芯片（播放 / 文字稿与字幕 / 外观 / 模块开关 /
  本地模型 / AI 接口 / 插件 / 自动刷新 / RSS / 数据管理 / 关于）。
- 芯片条重建后把当前组贴到左缘 14px（`scrollLeft = on.offsetLeft - 14`）：深分组不再只剩半个「模块开」，
  当前组也不会落在右侧屏外。门禁断言 `count=11`、无 `sidebar/nav`、当前芯片 fully visible。
- `nav` / `sidebar` 是桌面侧栏，原型 `app.js:1643` 明确「手机端不进」；上一版误留在芯片里，
  点开分别是空白页和一条固定说明。手机列表本来也不列这两组，现已从 `MT_SET_PANES` 移除。
- 每个 `.setting-row` 插 `.mt-set-ic` 图标盒并追加 `.mp-pane-note` 说明条；返回条隐藏，芯片切组。
- **行内几何对齐原型 `.mp-setrow`**：`setting-row` 改两列网格，`select` / `switch` 落右列，
  名称 + 说明留左列；文本输入、滑块、按钮组仍占整行。设置值从「名称下面另起一行」回到右端。
- **五类行全部改成「点行 → 二级详情」**：下拉 `select`、文本 `input[type=text|password|number]`、
  滑块 `input[type=range]`、单个 `button.btn`、直系 `div` 里的按钮组，都标 `mt-set-link`；行内原控件
  加 `.mt-set-hidden` 收起，右端统一画 `.mp-setside`（当前值 + 箭头）。开关 `.switch` 仍就地拨，
  原型也是行尾开关。
- 点行由 document 级委托分流：`mtSettingSelectSheet`（选项写回 `sel.selectedIndex` 并派发
  `change`）、`mtSettingFieldSheet`（同类型输入框 + 保存/取消，保存写回原 input 并派发
  `input`/`change`）、`mtSettingRangeSheet`（同档 range，拖动实时写回原 range，抽屉数值与行右值同步）、
  `mtSettingActionSheet`（把按钮/按钮组列成动作行，点动作立即 `item.click()` 再收起）。
- 右值列宽 `max-content`（不是固定百分比），长 URL 只显示 `new URL(source).host`，
  密码显示「已保存 / 未设置」，其余超过 22 字符截断；列表说明裁到两行，长注记留在详情里，
  避免「插件」这类长说明把一行撑成半屏。
- `.study-model-ctl`（模型输入 + 获取列表按钮）也纳入文本字段：藏整个 ctl，抽屉里除输入框
  再给「获取列表」动作按钮，点击先把副本值写回原 input，再转发原按钮 `click()`。

### 6. 本轮 UI review 补修

- **首页 hero 可读性**：`::after` 的 `z-index` 从 `auto` 改 `0`，暗纱真正压在 `z-index:0` 的封面图上；
  竖向渐变上叠 `90deg` 左压暗（`.74 → .58 → .12 → 0`）；封面裁 `50% 100%`，避开海报自带大字。
  之前 `01-home` 的「RE-RELEASE: Bill Hader」直接叠在 SmartLess 字标和人脸上，标题读不出来。
- **队列行封面**：`paintQueueMobile` 由 `coverHTML({slug:key,name:show})` 改为
  `coverHTML(showByKey(item.key) || …)`；`10-queue` 后三条不再是 `S / HB / HW` 首字母块。
- **搜索封面**：`.ep-art > span, .ep-art > img { grid-area: 1 / 1; }`。原来 span/img 各占一个 grid 行，
  48pt 方图被压成「上面 14pt 的 S + 下面一条封面」；`06-search-results` 每张图都带个 S 角标。
- **截图脚本**：`go()` 对同 hash 也派发 `hashchange`，设置循环再按 `[data-setpane]` / `[data-mt-setkey]`
  兜底。27/28/29 曾三张都拍成「模块开关」，且 28/29 打开的是桌面侧栏/底栏空页；现在 27–36 逐组不同。
- **手机设置芯片**：移除 `nav` / `sidebar`，只留 11 组；当前组自动贴左缘，不再留半个「模块开」。

- **电台墙副标题**：wall 模式提前 `return`，漏写 `mtHomeDate`，标题还停在 `app.stations.length`（收藏为空时「0 个台」），和墙上的台数自相矛盾；现改为 `rows.length + ' 个台 · ' + favCount + ' 个收藏'`，并补了门禁。`04-radio.png` 仍是修复前截图，待重拍。

### 7. 全站粘性顶栏（2026-12-11 第二批）

原型 `shell()`（`prototypes/cover-tint-2026/app.js:671`）每一屏都是 `.hdr`（静态）+ `.body`（自己滚）：
标题永远在第一屏顶部，内容从它下面滚过去；只有通栏屏（播客库封面墙 / 电台台标墙）的顶栏
`over-hdr` 浮在图上（`position:absolute`，页面本身不滚，墙靠拖拽平移）。

应用原来的模型是「整页跟 `.shell-main` 一起滚」，滚一下就只剩底栏。现在：

- `21-mobile-shell.js`：`paintHomeHead` 的 `data-ct-wall="1"` 只给真的画墙的 `home|library|radio`，
  没墙的「我的 / 发现」不再命中主题那条 `background:transparent; position:relative`；`initMobileShell`
  的滚动监听不再 `body.classList.toggle('mt-scrolled')`（保留桌面 `.topbar.is-stuck`）。
- `site/player-mobile.css` 第 53 节：`#mtHomeHead{position:sticky;top:0;z-index:8}`，
  非墙页用元素**自身** `background: linear-gradient(180deg, var(--bg) 0%, var(--bg) 88%, transparent 100%)`
  只在最底部 12% 羽化；`@supports not (color-mix…)` 兜底用 `--ct-tint` 实色。

三个坑（都在这台机器上实测过）：

1. 底色写成 `#mtHomeHead::before{position:absolute;inset:0;z-index:-1}` 时，sticky 元素里那个
   负层被提到内容之上，整块标题被盖掉——375×844 上只剩一条底片和右侧齿轮。底色必须画在元素自身。
2. `body.mt-scrolled` 折叠会把 `.mt-tb-big` 收成 `max-height:0`，而 `#mtHomeBarTitle` 在手机形态是
   `display:none`，收完就是一条空条（这就是「只剩齿轮」的真因）；同时它给 `.mt-tb-row` 加
   `position:relative` 会把 52 的行塞回文档流，标题被顶到 132、头部涨到 202。现在不挂这个 class，
   CSS 里只留一条「万别处再挂上」的兜底覆盖。
3. `data-ct-wall="1"` 原来按全局 `wallMode` 无差别挂到 `#mtHomeHead`，没有墙的页面也吃主题的
   透明 + relative，粘性与底色全失效（实测「我的」滚动后顶栏消失）。

顺带修掉一条数据渲染错误：目录简介来自 feed 原文，带 `<p>`/`&amp;`，`esc()` 只转义不剥标签，
发现页「本站目录」印出 `<p>A programming podcast hoste`——新增 `mtPlainText()`（剥标签 + 解常见实体
+ 折叠空白），`mp-row-s` 与 `mp-rec-d` 都走它。

验收：`#/me` 滚 380 → `headTop 0 / h 110 / pos sticky / bg gradient / mainScrollH 1694`；
`#/discover` 滚 500 同款；`#/library` 墙态 `pos relative`（主题接管）、`mainScrollH 844` 不滚。

### 8. 收藏 / 历史改回首页行 · 发现页默认芯片（2026-12-11 第三批）

逐屏结构对照（`D:\tmp\parity-struct.mjs`，原型 `?only=phone&route=…` 对应用 `#/…`，量容器种类 / 行数 / 标题 / chip）扫出的两条真差异：

- **收藏页 / 历史页的行是列表页那套 96 大行**。原型 `favoritesScreen()` / `historyScreen()` 用的都是首页那行
  `.mp-row`（48 封面 + 两行标题 + 右缘小 ×／箭头），和下载页同构；我们这两屏用的是 `mtListRowDel` →
  `.mp-lrowwrap`（96 大封面 + 整条删除按钮）。同一份数据在「下载」「收藏」「历史」三页长得不一样，
  后两屏还比原型胖一倍。现在两屏都改成 `.mp-row`：收藏保留 `[data-fav-del]` 小 ×，历史保留 `[data-resume]`
  并补右缘 `mp-rowsep` 箭头；`mtListRowDel()` 与主题里给 `.mp-lrowwrap / .mp-ldel` 写的样式一并下线。
- **发现页默认选中「科技」把目录过滤到 1 行**。原型 `S.discChip: '科技'` 也是预选，但它的 demo 每类约 4 档；
  真实目录里「科技」只有 1 档时，「本站目录」只剩一行、副标题写「1 个节目」，看着像页面坏了。
  现在默认值按数据决定：`discChip` 初值改 `null`（= 用户没点过），目录里「科技」≥ 2 档才预选，否则不选任何
  chip、列全量；chip 高亮跟着实际生效的那一档。

仍是数据缺口、没动的：电台详情的「今天节目单」（Radio Browser 不返回节目单）。

### 9. 三个全局缺陷（旧记录）

- 左缘竖条：~~安卓 WebView 给根文档画原生滚动条~~ —— **归因错误**（2026-12-10 用户确认那台手机自己的系统功能，
  与应用无关）。`player-mobile.css` 根与挂载层 `position: fixed; inset: 0; overflow: clip` 仍然保留，
  理由是外壳不该跟着内容滚走；但那条灰竖条既不是本应用画的，也关不掉，别再为它改动或写门禁。
- 墙顶玻璃：见第 2 条。
- 零天柱：`21` 给 `day.sec === 0` 的日柱写 `data-zero="1"`；基础层与主题层都画 6×4 径向点阵
  （`height: 14px !important`、`background-size: 6px 4px`、`border-radius: 0`），不再是 30 宽横杠。
  「本周收听」的 `.on` 按 `d.sec` 判定（有数据才强调），不是「今天」。

## 验证

- `bash scripts/run_tests.sh`：Python 55/55、Node 8/8；层边界、架构、主题 parity `--strict` 全 OK。
- `node scripts/check_mobile_ui.mjs`：**338 通过 / 0 失败**；设置组覆盖下拉、文本、滑块、按钮组：
  点行开抽屉、选项/输入写回原控件、行右值同步、抽屉关闭；文本字段还断言原 input 被收起、
  保存后右值只显示主机名；滑块断言原 range 100 → 120、右值 `120%`；按钮组断言原组隐藏、
  抽屉列出「导入插件 / 打开插件目录 / 重新加载 / 生成示例插件」4 项；另钉住 11 组芯片无 sidebar/nav、
  深分组当前芯片 fully visible、队列行有真封面、搜索结果 `.ep-art` 的图与首字母同格叠放。
- `node scripts/check_mobile_ui.mjs --only=me`：36 通过 / 0 失败。
- `node scripts/check_mobile_ui.mjs --only=ctpar`：25 通过 / 0 失败。
- `python tests/test_mobile_shell_guards.py`：**63 条通过**（新增 `test_all_setting_control_rows_open_a_detail_sheet`  五类识别 / `.mt-set-hidden` / 主机名右值；`test_header_is_sticky_on_every_page` 顶栏 sticky + 底色在元素自身 +
  不再挂 `mt-scrolled`；`test_catalog_desc_prints_as_plain_text` 剥标签）。
- 顶栏验收（浏览器 375×844，cover-tint）：`#/me` 滚 380 → `headTop 0 / h 110 / pos sticky / bg gradient`；
  `#/discover` 滚 500 同款；`#/library` 墙态 `pos relative` 由主题接管、页面不滚（`mainScrollH 844`）。
  门禁新增两条逐屏断言（`外观：#/me / #/discover 滚动时顶栏静止`）。
- 阅读页歌词：模拟器真实 240 句转写验收，当前句层级 / 当前词 `world.` 染色 / 自动跟随
  全部实测；此前「当前句跑出视线」缺陷已修复并由 `ReaderLyricFollowTests` 钉住。
- **真实弱网 403 台标点验**：CDP `Fetch.enable` 拦截图片请求，3 秒后 `fulfillRequest` 返回 403；
  目标台 `Classic Vinyl HD`（台标 `https://icecast.walmradio.com:8443/classic.jpg`）。结果：
  详情页 `#mtStation img` = 0、首字母 `CLA` 仍在；直播条 `#mtLive img` = 0、首字母 `CLA` 仍在；
  同地区其他台的 `SMO` 首字母台花也在。不是只读源码，是真实请求被 403 后的渲染结果。
- `python scripts/check_cover_tint_parity.py --strict`：原型 735 / 实现 839 / 两边 371；属性缺失 219（宿主已提供 93 / 宿主值不同 48 / 标记里无此类名 24 / 手机不可见 54 / **真缺 0**），属性多出 163，值不同 8（已知结构差异 8，未解释 0）。
- 10 个数据页（队列 / 收件箱 / 收藏 / 书签 / 笔记 / 下载 / 本地文件 / 视频 / 搜索结果 / 单集章节）均种数据后重拍，不再用空态占位。

## 复拍与安装包

- 逐页终版截图：`screens-2026-12-09-final/`（**50 张 PNG** = 41 张浏览器逐页 + 2 张真实 403 弱网探针
  + `24b-reader-real.png` + 6 张 arm64 release 侧载实拍 + `00-overview.jpg` + `00-索引.md`，共 52 个文件），
  压缩包 `screens-2026-12-09-final.zip`（25,739,356 bytes）。浏览器 375×812、安卓 UA、cover-tint、4 个 demo 订阅，同一实例连拍；
  队列 / 收件箱 / 收藏 / 书签 / 笔记 / 下载 / 本地 / 视频 / 搜索 / 章节均种了数据。
  - `01-home.png`：首页封面墙 / hero（封面裁下半 + 左压暗，标题不再和海报字标撞字）/ 新 4 分段。
  - `04b-radio-station.png`：电台详情（品牌色台标 / 台站信息 / 同国其他台）。
  - `04c-radio-403.png` / `04d-radio-live-403.png`：真实 403 + 3 秒延迟下的详情 / 直播条，
    都只剩首字母台花，没有破图。
  - `26-settings-play.png`：设置·播放终版（水芯片 / 图标 / 说明条，值在右端、开关在右列）。
  - `26b/26c/26d/26e`：下拉、文本、滑块、按钮组四类二级详情抽屉。
  - `27–36`：模块 / AI 接口 / 本地模型 / 插件 / 自动刷新 / 文字稿 / 外观 / RSS / 数据 / 关于；手机端没有侧栏/底栏组。
  - `24b-reader-real.png`：模拟器真实文字稿，当前句放大、当前词 `world.` 单色 accent、
    前后句分层模糊；播放中当前句自动跟随。
  - `24-reader.png` 是浏览器 demo（没有桌面插件宿主，落「音频播放模式」空态），
    版式由 `24b` 代表。
  - `39-release-home.png`：最新 release 侧载首页；`40-release-settings.png` 设置一级列表；
    `40b-release-settings-study.png` AI 接口分组（`api.openai.com` 右值不挤压）；
    `40c-release-settings-field.png` 文本字段抽屉；`40d-release-settings-actions.png`
    插件按钮组抽屉（4 项）；`40e-release-settings-range.png` 字号滑块抽屉（100% / 85–140）。
- `app-arm64-release.apk`：**59,895,254 bytes，2026-12-10 09:17:31（签名后）**；
  `build.rs` 已在构建前刷新，`site/**`（含最终设置五类 JS/CSS）重新嵌入。
  已侧载到 `127.0.0.1:16384` 的 Android 15 设备（SM-A5360，1080×1920，`primaryCpuAbi=arm64-v8a`），
  `install -r` 成功（`lastUpdateTime=2026-12-10 09:28:05`），启动正常；实拍首页 / 设置列表 /
  AI 接口分组 / 文本字段 / 插件按钮组 / 字号滑块六张。用户手上的 Redmi `4LSGLZEYOFCQBIQC`
  仍不在 adb 列表（`adb devices` 为空，MuMu 实例 0 需手动 `MuMuManager control -v 0 launch`），
  未在这台 Redmi 上复拍。

## 仍未覆盖（不冒充已完成）

- 10 个数据页已种 demo 数据并重拍；浏览器 demo 没有真实下载文件 / 本地视频源，
  行、进度、封面、章节按真机状态渲染，但不代表真机已下载 / 已导入。
- 电台台标 403 已在真实请求上点验（CDP 延迟 3 秒 + 403，详情与直播条 `img` 都为 0、首字母台花仍在），
  不再只是源码守卫；`SettingsDetailAndRadioFallbackTests` 静态守卫保留。
- 侧载实拍来自 SM-A5360（16:9 / 360×640dp），不是用户 Redmi 的 20:9 屏幕；顶部 hero 在 16:9 上更挤，
  不能替代 Redmi 复拍。
- 设置里的五类普通控件（下拉 / 文本 / 滑块 / 单个按钮 / 按钮组）都已收成点行详情；
  手机端 `nav` / `sidebar` 已按原型排除。自定义主题编辑区、模型选择器这类桌面组合控件仍保留原交互，
  没有全部拆成只读详情页。是否继续收口需用户拍板。
- 文本字段右值只显示 URL 主机名、密码显示「已保存」，不是原样铺全串；若要求逐字显示需另议。
- 未提交、未 push；工作树仍保留全部改动，等用户验收后再定提交范围。

