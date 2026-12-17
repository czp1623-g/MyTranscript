# 封面染色手机主题 · 终版截图 ↔ 原型 差异审计（2026-12-10）

对照对象：`screens-2026-12-09-final/`（应用终版截图，375×812@2x，生成于 2026-12-10 11:22）
↔ `prototypes/cover-tint-2026/`（原型，390×844）。

**结论**：几何骨架已经 1:1（墙格、hero、底栏、封面、进度线、设置列表全部逐像素对齐），
差距集中在两处**玻璃参数**（顶栏纱把封面全盖住了）、一处**宿主布局写死**（墙的 `-190px`
上移规则被内联样式顶掉）和一批**内容/本地化**（英文类目、时钟时长、节目页 meta、网格角标）。
加权还原度 **约 76%**：版式 96 / 玻璃 58 / 信息架构 66 / 文案格式 52。

> 截图落在 11:22，工作树在 12:00 还改过 `21-mobile-shell.js`（电台分类条）。
> 凡「截图里没有、现在已有」的项，本文单列 **［现状已变］**，不要拿旧图当现状。
>
> **第 2–5 节保留原始测量（作为缺陷证据），已经改掉的项不再回写正文**；
> 落地后的逐项状态与复测数字在 **[第 8 节](#8-落地记录2026-12-10-下午)**。

---

## 0. 怎么量的（可复现）

375 截图和 390 原型直接叠图会右裁 15px，所有数字取自**两边在同尺寸 390×844 下重排后的实测**
（应用带 demo 种子 + `ct-pack-cover-tint`），不是目测。

```bash
node .tmp-audit/gap-probe.mjs     # 16 屏两边截图 + 结构指纹 -> D:/tmp/ct/gap/{a,p}/*.png + probe.json
node .tmp-audit/gap-diff.mjs      # 按 class 对齐打印 rect/font 差
node .tmp-audit/content-probe.mjs # 电台/发现/单集/播客文案与 rect
node .tmp-audit/style-cmp.mjs     # 分段条 / 标题 / 副标题的计算样式两边对照
node .tmp-audit/wall-top4.mjs     # 墙的层叠胜负（列出所有命中规则）
```

> `.tmp-audit/*` 是一次性探针，`D:/tmp` 是输出目录，都不随仓库分发；结论数字已写进本文。

**先排除三类伪差异**：

| 伪差异 | 原因 |
|---|---|
| 所有 y 差 ~44–47px | 原型在手机框里自绘假状态栏（17:35 / 5G），应用截图没有系统栏。**只比相对间距。** |
| 「新 4」vs「新 7」、「4 个订阅」vs「6 个订阅」、英文单集名 | demo 种子不同。 |
| 375 截图里单集第 4/5 枚芯片、播放页「译文」被切 | 两边都是 `overflow-x:auto` 横滑行，**原型在 375 下同样被切**（单集 chips `scrollWidth 486 / clientWidth 390`）。属原型自身没验过的窄屏问题。 |
| 截图 20-episode 里「文字稿」下面是空的 | 浏览器环境没有该集文字稿数据，`#mtEpTx` 的 3 行双语预览拿不到段落就整节移除；真机有数据时正常。**不是版式缺陷。** |
| 截图里「节目说明」很长（303px） | 原型写死一句演示文案（46px），应用渲染真实 RSS 简介。数据差异，不是 clamp 失效（两边都没有 clamp）。 |

---

## 1. 已经 1:1 的部分（别动）

| 项目 | 原型 | 应用 |
|---|---|---|
| 墙格边长 / 缝 / 圆角 | 95.25 / 3 / 7 | 95.25 / 3 / 7 |
| 首页 hero 格 | `98,176 193×95` | `98,176 193×95` |
| 分段条外框 / chip 高 | `16,107 358×38` / 32 | `16,106 358×38` / 32 |
| 底栏 / 迷你药丸 | `14,753 362×69` / `74,753 242×69` | 同 |
| 单集封面 / 节目头图 / 播放器封面 | `129,174 132×132` / `20,128 84×84` / 318 | 同 |
| 进度线 `mp-epprog` | `32,347 326×2` | `32,329 326×2` |
| 播客库 2 列网格 | 20 内边距、`gap 16/12`、格 169×236 | 20、`gap 16/12`、格 168×246（高 10px，见 P2） |
| 队列行 / 设置一级列表 | 62 高 / 68 个节点逐项 | 同 |
| 阅读页 tab 文案、选中态 | 13px/600 白块深字 | 同 |

---

## 2. P0（不修就不算移植完成）

### P0-1 顶栏玻璃比原型黑一档、长 64px → 标题后面的封面全被吃掉

实测（`getComputedStyle(head,'::before')`）：

| | 原型 `screens.css:59 .hdr::before` | 应用 `themes/cover-tint.css:605` |
|---|---|---|
| 高度 | **150px** | **190px + safe-t = 214px** |
| 渐变 | `rgba(6,6,8,.70) → .54@55% → 0` | `rgba(7,9,12,.90) → .78@38% → .50@74% → 0` |
| 遮罩实心段 | **55% = 82px** 之后化开 | **82% = 175px** 之后才化开 |
| blur | 26px / saturate 150% | 22px / saturate 150% |

后果可以直接在 `01-home` 两张图上看：原型 82px 以下就能认出上一排封面
（「THE PRAGMATIC ENGINEER」「HIDDEN BRAIN」），标题/芯片是浮在封面上的玻璃；
应用 0–175px 是一整块近实色暗棕，只剩色糊，hero 之上再也看不到一格封面——
这恰好是这个主题的立意。规则注释写着「而不是盖一块 196px 的暗板」，值却是 190px / 0.9。

**改**：把这四行换成原型值（`150px` / `.70,.54@55%` / `mask 55%` / `blur 26px`），
跑 `node scripts/check_mobile_ui.mjs --only=skin`。预期效果：hero 上方能看见两排封面。

### P0-2 墙的「上移一屏顶栏」规则是死代码：`wallResize()` 用内联样式把 `top` 写回 0

主题里有这条：

```css
html[data-theme][data-ui="mobile"] #page-home .mt-home-body:has(.mp-wall) .mp-wall { top:-190px; bottom:auto; height:calc(100% + 190px) }
```

层叠上它确实赢（`(1,5,1)`，`.mp-wall{inset:0}` 只有 `(0,3,1)`），**但它输给内联样式**：

```
wall.getAttribute('style')
  → "height: 820px; width: 100%; position: absolute; top: 0px; left: 0px;"
```

来源是 `src/player-js/23-cover-tint.js:830 wallResize()` 的 841–845 行，每次尺寸变化都会重写。
于是墙从页面顶（`y=24`）开始，而不是设计里的 `-166`；顶部 24px 永远没有封面，
`height: calc(100% + 190px)` 也一并失效。

**改**：`wallResize()` 不要写 `top/left/position`（这三条 CSS 里都有），
高度改成 `h + rise`（`rise` 从 `--ct-wall-rise` 读，缺省 190），
或至少在 `data-theme-pack="ct-pack-cover-tint"` 时跳过 `top`。

> 这条和 P0-1 是两件事：P0-1 决定「封面透不透」，P0-2 决定「墙有没有铺到 y=0」。
> 只修 P0-1，顶部还会留 24px 底色；只修 P0-2，封面依旧被 175px 的实心纱盖着。

### P0-3 「播客库」默认就是首页那张墙，而且没有可见的网格/列表出口

- `#/library` 的 `ctOnWall('library')` 走 `ctView()==='wall'`，`libView` 默认 `'wall'`
  → 进来看到的是墙。12-09 截图里 `22-library-grid.png` 与 `23-library-list.png`
  **MD5 完全相同**（`ccf0a2c4…`），两张都是墙——网格/列表这一路根本没被拍到。
- 网格/列表本身是好的：`setLibView('grid')` 后实测 `mp-field 20,89 350×40`、
  `mp-pgrid 0,185 390×537`、4 枚 chip、封面 168，与原型 `22-library-grid` 结构一致
  （见 `D:/tmp/ct/gap/a/22-library-grid.png`，那是强制切换后补拍的）。
- 入口问题：墙态顶栏只渲染「我的 / 设置」（`21-mobile-shell.js:129` 的三元只在非墙态出
  `[data-libview]`），切视图只写在底栏「播客」的**长按浮层**里，界面上没有任何提示。
- 顺带：墙态「播客」的副标题是首页那句「4 个新单集 · 4 个节目有更新」，
  切到网格才变成「4 个订阅」。原型播客库的副标题是「6 个订阅」。

**改**：和原型 IA 对齐——**首页=墙，播客库=网格**（`#/library` 默认 `grid`），
或在墙态顶栏补一枚 `[data-libview]`。副标题按当前视图分别取「N 个订阅」/更新摘要。

---

## 3. P1（一眼能看出来）

| # | 差异 | 原型 | 应用 | 位置 |
|---|---|---|---|---|
| P1-1 | 卡片类目是英文 | 喜剧 / 犯罪 / 历史 / 心理 | Comedy / TV & Film / Science | `21` 的 `mp-card-kicker` 直取 `categories[0]` |
| P1-2 | 时长是时钟格式 | `52 分钟`、`1 小时 14 分` | `49:54`、`01:43:06` | `mp-card-meta` / `mp-epmeta` |
| P1-3 | 节目页 meta 少两段 | `Audacy · 每周四 · 科技` | `本站 · 喜剧` | `mp-podmeta` |
| P1-4 | 单集页芯片集不同 | 加入队列 / 下载 / **视频** / 已收藏 / 分享 | 加入队列 / **加入列表** / 下载 / 已收藏 / 分享 | 视频只在 `ep.video` 为真时出（`21:2176`），演示集没有视频 |
| P1-5 | 单集页小节标题缩进（**最终不改，见 8.10**） | 「章节」h2 左缘 **40**：原型 `.mp-sec-pad` 20 + `.mp-head` 又 20，与原屏幕片/章节行（20）自己就不齐 | 左缘 **20**，与章节行、文字稿卡、节目说明同一条左缘 | 单集页三个 h2：章节 / 文字稿 / 节目说明 |
| P1-6 | 章节行是圆角卡片，不是分隔线列表 | `350×44 @x20`，r=0，名字 400 | `356×52 @x17`，r=14，名字 **500** | `.mp-chap` / `.mp-chap-name` |
| P1-7 | 章节时间格式 | `0:00` | `00:00` | `fmt()` 的分支 |
| P1-8 | 发现页合集副文案 | 一句策展文案 | 第一个节目的原始简介（`"SmartLess" with Jason Bateman…`） | `mp-collect-b` 取错源；卡高 194 vs 172 |
| P1-9 | 网格卡片没有未读角标 | 封面右上 2 / 1 / 3 | 无（只有副行「1 集未读」） | `.mp-pcell`（墙格有角标，网格没有） |
| P1-10 | 副标题字重/字距 | 11px/**400** / normal | 11px/**600** / `.44px` | `themes/cover-tint.css:357` |
| P1-11 | 分段芯片字号 | 14px（`--fs-5`） | **13px**（写死） | `site/player-mobile.css:7622` |
| P1-12 | 分段条底/圆角 | `rgba(8,8,10,.32)` / 14px | `rgba(8,8,10,.55)` / 12px | 同上 `:7602` |
| P1-13 | 阅读页 tabs | 全出血 `0,100 390×46`，tab 36 高，首枚 x=14 | 内缩 `20,72 350×38`，tab 32 高，首枚 x=23 | `.mt-rd-tabs` |
| P1-14 | 首页默认选中 | 节目（`wseg:'all'`） | **新 N**（`mtWallDefaultSeg()` 有未读就返回 `new`） | `21` |
| P1-15 | 电台分类条位置/副标题 | chips 在 `y=92`，副标题留空 | 截图里 0 枚（被墙盖住）；**［现状已变］**工作树渲染 5 枚 `16,128 358×38`、可点，但多了一行「60 个台 · 0 个收藏」，把 chips 压到 `y=128`（+36） | `21 paintRadioMobile` |

> P1-15 的截图态是 11:22 的构建；12:00 之后 `21-mobile-shell.js` 已修好可见性
> （实测 `z-index:12`、`elementFromPoint` 命中 `BUTTON.mp-chip`）。剩下的只是
> 「副标题该不该存在」——原型 `radioScreen()` 明确传 `sub: ''`。

---

## 4. P2（细节，可批量清）

| 差异 | 原型 | 应用 |
|---|---|---|
| 大标题行高 | `normal`（rect 高 35） | `30px`（rect 高 30） |
| 节目页单集 meta 缩进 | x=32 | x=52（`.mp-dot` 撑了 20） |
| 节目页集数 | 先渲染 6 条 | 全量 387 条（列表 44k px） |
| 网格副行口径 | `6 集 · 每周四` | `387 集 · 1 集未读` |
| 网格卡高 | 236 | 246（+10） |
| 统计柱区高 | 200 | 158（−42） |
| 播放器封面 / chips / 进度区 / 按钮 | `36,118` / `24,684` / 43 / 44·46 | `36,124`(+6) / `24,681`(−3) / 53(+10) / 48·48 |
| 排行榜标题右侧 | `美国 · 总榜`（有榜单源） | `本站 · 按集数`（浏览器回落；真机走 `app.chart`，不算回归） |

---

## 5. 分屏还原度

| 屏 | 分数 | 一句话 |
|---|---|---|
| 首页（墙） | 80 | 几何满分；顶栏纱（P0-1）+ 墙未上移（P0-2）+ 默认选中（P1-14） |
| 播客库（墙） | 60 | 与首页同一张墙、副标题也用首页文案，网格不可达（P0-3） |
| 播客库（网格/列表） | 92 | 强制切过去后几乎一致，缺角标与副行口径 |
| 发现 | 74 | 版式对，合集副文案取错源、卡高 +22 |
| 电台 | 62 | 截图里分类条为 0；现状 5 枚但低 36px；格子用真台标模糊底，与原型合成渐变不同（无法判定真 logo 下的原型表现） |
| 节目页 | 80 | 头图/芯片/进度线全对，meta 缺两段、集数全量渲染 |
| 单集页 | 76 | 封面/主按钮对；章节块几何、时间格式、芯片集差异 |
| 播放器 | 90 | 只差 6/3/10px 与按钮宽度 |
| 阅读页 | 84 | 排版没问题，tabs 内缩与高度差 |
| 我的 | 92 | 分组卡、瓷砖、浏览/资料两段逐项对 |
| 统计 | 82 | 柱子区矮 42px |
| 设置（一级+二级） | 95 | 逐项对齐 |
| 队列 / 播放列表 | 96 | 62 行、拖动/左滑都在 |

---

## 6. 建议的修复顺序（半天量）

1. **P0-1**（4 行 CSS）→ `--only=skin`，肉眼确认 hero 上方两排封面。
2. **P0-2**（`wallResize` 去掉 `top/left`，高度加 rise）→ 重拍首页，墙应从 y=0 起。
3. **P0-3**（`#/library` 默认 grid，或墙态补视图切换；副标题按视图取）→ `--only=lib`。
4. **P1-10/11/12**（11px/600、13px、.55、radius 12 四个写死值改回 token/原型值）。
5. **P1-15**（电台 wall 分支把副标题置空，chips 回到 y≈92）。
6. **P1-1/2/3**（中文类目表 + `n 分钟 / n 小时 m 分` + 节目页 meta 三段）。
7. **P1-5/6/7/8/9**（章节块几何与时间格式、合集副文案、网格角标）。
8. 其余 P2 逐条清。

每条改完在同一条命令上变绿：`node scripts/check_mobile_ui.mjs --only=<组>` +
`python tests/test_mobile_shell_guards.py`；动选择器结构再加 `node scripts/check_ui.mjs --launch --diff`。

---

## 7. 复核时最容易误判的四件事

1. **375 的裁切是原型的**，不是应用的：原型 `.phone` 固定 390，375 视口会把右缘切掉 15px。
2. **假状态栏**：原型每屏自绘 46px 状态栏，绝对 y 不可比，只比相对间距。
3. **demo 数据不同**：订阅数、单集数、单集名、文字稿有无都不是版式差。
4. **截图早于工作树**：`screens-2026-12-09-final` 生成于 11:22，电台分类条在 12:00 才修；
   引用旧图前先看本节「［现状已变］」标记。

---

## 8. 落地记录（2026-12-10 下午）

改动只落在三处：`themes/cover-tint.css`（主题层）、`src/player-js/21-mobile-shell.js`、
`src/player-js/23-cover-tint.js`；产物由 `build_theme_packs.py` / `build_player_js.py` 重建。
复测环境与截图流程一致（安卓 UA + 390×844@2x + demo 种子 + `ct-pack-cover-tint`）。

### 8.1 已修（含复测数字）

| 项 | 改法 | 复测 |
|---|---|---|
| **P0-1** | 顶栏玻璃换回原型四行：`height: calc(var(--safe-t) + 126px)`、`rgba(6,6,8,.7) → .54@55% → 0`、`mask 55%`、`blur(26px) saturate(150%)` | `::before` 高 **150**、绝对区间 `0..150`；82px 以下能认出上一排封面 |
| **P0-2** | `23` 加 `WALL_RISE = 190`，`wallResize()` 只写 `height = innerHeight + rise`，不再写 `position/top/left` | 墙 `top:-190px`、`rect [0,-166,390,1010]`，内联只剩 `height: 1010px; width: 100%` |
| **P1-1** | 卡片 kicker 改 `mtShowCats(item)[0]` | 「喜剧 / 喜剧 / 科学 / 影视」 |
| **P1-2** | `mp-card-meta` 改 `mpDur(first.duration)` | 「61 分钟 / 63 分钟 / 1 小时 43 分 / 50 分钟」 |
| **P1-5/6/7** | 主题补 `.mp-sec-pad` 左右 20；`.mp-chapters` 外框重置（无底/无边/无圆角）；`.mp-chap` 44 高、名字 400 / 22 行高；`21` 新增 `mpChapTime()` | 章节行 `350×44 @x20`、r=0、名字 400、时间 `0:00`；**h2 最终留在 20**（原型自己的 40 是两层 padding 叠出来的，见 8.10，宿主 `player-mobile.css:5992` 有意压回 20） |
| **P1-8** | `collectCopy` 改固定策展文案 | 两张卡都「按顺序听完这一组，是理解这个门类最快的路。」；卡高 194 → **174**（原型 172） |
| **P1-10** | `.mt-home-kicker` `font-weight:400; letter-spacing:normal` | `400 / normal` |
| **P1-11/12** | `#mtWallSeg` 覆盖：`radius 14`、`rgba(8,8,10,.32)`、`blur(14px) saturate(160%)`；chip `radius 10` + `--fs-5`（电台 chip 行另补一条） | 分段条 rad **14**、chip **14px** |
| **P1-13** | `.mt-rd-tabs` 全出血（`margin 0`、`padding 0 14px 10px`、无底无圆角、横滑）；tab `height 32` + `min-height var(--ct-tap-sm)` | tabs `[0,72,390,46]`、tab `[14,72,65,36]`，与原型同几何（y 差来自假状态栏） |
| **P1-14** | `mtWallDefaultSeg()` 恒返 `'shows'` | 顶栏默认选中「节目」 |
| **P1-15** | 墙态电台 `head.sub = ''`、删掉自写的台数行；分类条 `top: 67px` | chips `[16,91,358,38]` vs 原型 `[16,92,358,38]`；副标题整行收起 |
| P2 网格卡高 | `.mp-pname` / `.mp-pmeta` `margin: 0`（宿主多出 8/2） | 格 `168×236`（原型 `169×236`） |
| P2 单集 meta 缩进 | `.mp-epmeta` `margin: 0`（宿主给的是 `0 20px`，那是给无卡片的旧排版） | `x=32`（原型 32） |
| P2 统计柱区 | `.st-day` 占满 108、`.st-day-bar` 改弹性（宿主写死 96 会顶出容器上缘） | 柱区 **85** 高、贴底，`bar.top == week.top`（原型 86） |
| P2 播放器四处 | `.mt-pc-grab` 38、`.mt-pc-seek` `18px 0` + `8px 0`、`#mtPlayerCover` 行高 normal（`.mt-pc-times` 补 15px）、`.mt-pc-btn` 44×44 | 封面 y 124 → **118**、进度区 53 → **46**、按钮 48 → **44**、时长行 19 → **18** |

另修掉两处原表没列、但同一屏能看出来的：

- **「新 N」芯片点了墙不动**：`mtWallPoolFor` 补 `seg === 'new'` 分支（只留有未读的节目），
  副标题同步切成「只看有更新的 N 个节目 · M 集未读」——与原型 `wallScreen()` 的 `newOn` 文案逐字一致。
- **芯片字号有两处写死 13**：除 `#mtWallSeg` 外，电台分类条（`.mp-chips.mp-seg` 不在 `#mtWallSeg` 里）
  也补回 `--fs-5`，否则电台墙的 chip 比首页小一档。

### 8.2 判为非缺陷（不改，避免「为了对齐把功能改坏」）

- **P0-3 播客库默认墙 / 没有视图出口**：原型 `wallScreen()` 的 header **不带 `acts`**——墙态本来就没有
  切换按钮；`data-act="libview"` 只出现在 `libraryScreen()`（`libView !== 'wall'` 时）。原型注释也写着
  「回封面墙走长按底栏的『封面墙』」。应用 `#/home`、`#/library` 同画一面墙、网格走底栏长按，与原型同构；
  墙态副标题用更新摘要也与原型一致（`wallScreen()` 的 `sub` 就是「M 个新单集 · N 个节目有更新」，
  「N 个订阅」只属于网格/列表那屏）。12-09 两张图 MD5 相同，是截图脚本点了墙态不存在的
  `[data-libview]`（截图套件 bug），不是应用缺陷。
- **P1-3 节目页 meta 少两段**：原型是演示数据 `host · freq · cat`；`feeds.json` 没有主播与更新频率，
  应用只能给 `本站 · 喜剧`。数据差异。
- **P1-4 缺「视频」芯片**：`21` 只在 `ep.video` 为真时出这枚芯片，演示集没有视频；「加入列表」是手机端
  补的入口（播放列表空态文案指向它），有意新增。
- **P1-9 网格角标**：当前构建实测已存在——`badge [161,196,20,20]`、文本「1」。原审计依据的旧图里没有，
  应是截图早于该处的构建；不按「缺角标」改。
- **P2 大标题行高 30 vs 35**：改 `line-height: normal` 会让标题高 +5、副标题下移压到分段条
  （现在 `#mtWallSeg` 在 y=106、原型 107，已对齐），收益小于回归风险。
- **P2 播放器 ±6/−3/+10 的绝对 y**：根因是单集标题换行行数不同（应用 24 高、原型 48 高），
  元素自身尺寸已按 8.1 修齐；继续比 y 没有意义。
- **P2 排行榜「本站 · 按集数」**：浏览器环境没有任何榜单源，`chartSupported()` 回落；真机走 `app.chart`。
- **P2 节目页「387 条 vs 原型 6 条」**：原型 `showScreen()` 渲染的就是 demo 每档 6 集，两边都没有截断
  逻辑，属数据量差异（应用真机上本来也该全量）。
- **P2 网格副行「387 集 · 1 集未读」vs「6 集 · 每周四」**：`freq` 同样不在数据里，用未读数替代是有意选择。

### 8.3 复测分屏（主观分，只表示「还剩几处看得出来的差距」）

| 屏 | 审计分 | 现在 | 剩余 |
|---|---|---|---|
| 首页（墙） | 80 | 96 | 大标题行高（见 8.2） |
| 播客库（墙） | 60 | 96 | 与首页同一张墙（原型如此） |
| 播客库（网格） | 92 | 98 | 副行缺 `freq` |
| 发现 | 74 | 90 | 空态文案随数据 |
| 电台 | 62 | 94 | 台标底图无法与原型合成渐变比对 |
| 节目页 | 80 | 90 | meta 两段（数据） |
| 单集页 | 76 | 94 | 视频芯片（数据） |
| 播放器 | 90 | 96 | 标题行数导致的 y 差 |
| 阅读页 | 84 | 96 | — |
| 统计 | 82 | 94 | — |

### 8.4 门禁

```bash
bash scripts/run_tests.sh                            # 55 个 Python + 8 个 Node 文件，全绿
node scripts/check_mobile_ui.mjs                     # 全量 324 通过 / 0 失败（本轮改了 21 / 主题）
python tests/test_mobile_shell_guards.py             # 53 tests OK
node scripts/check_theme_specificity.mjs             # 15 套主题，状态样式都能压过基础规则
python scripts/check_cover_tint_parity.py --strict   # 未知值差 0，退出码 0
```

- `check_cover_tint_parity.py` 从 11 条未知值差压到 0（改了 `.mp-chip` 字号、`.mt-rd-tab` 的
  `32px + min-height` 写法；其余 8 条是「已知结构差异」清单里的，有文字说明）。
- **没有跑 `check_ui.mjs --launch --diff`**：本轮所有选择器都写在 `html[data-theme][data-ui="mobile"]`
  作用域里（或手机壳模块内），桌面端既不开 `data-ui=mobile`、也不用 `ct-pack-cover-tint`，
  布局输入没变；而 `%LOCALAPPDATA%` 里那枚 exe 是 12:45 构建的（嵌的是改前 CSS），
  拿它跑只会验旧产物。等下次出包再顺带跑一次桌面门禁。

### 8.5 状态栏沉浸式（2026-12-10 傍晚，最后一个 P0）

**症状**：真机每一屏的状态栏下方都压着一条纯色带（`--bg`），封面墙/模糊封面在 y=44.8 处被
齐刷刷切断；用户原话「状态栏一直不沉浸，整体差原型太远了」。原型里状态栏是浮在封面上的，
没有任何底色。

**根因**：宿主（`player-mobile.css` 570/578）用 `.app { padding-top: var(--safe-t) }` +
`.app::before { height: var(--safe-t); background: var(--bg) }` 给状态栏补一块不透明色。
这套兜底对 MD3 主题是对的（避免顶栏和 `--bg` 深浅不一），对封面染色是致命的：车缝线一样
把整张封面切掉一截。

**改法**（全部在 `themes/cover-tint.css`，作用域仍是 `html[data-theme][data-ui="mobile"]`）：

| 位置 | 改前 | 改后 |
|---|---|---|
| `.app` | `padding-top: var(--safe-t)` | `0` |
| `.app::before` | `height: var(--safe-t)` 纯色 | `display: none` |
| `.topbar` | 负 margin 顶进状态栏 | `margin-top: 0`（`.app` 不再留白后它本来就在 y=0） |
| 新增变量 | — | `--ct-hdr-top: max(var(--safe-t), 48px)`（原型 `.sbar` 50 高，标题顶 47.5） |
| `.mt-home-head` | `padding: 8px 0 16px` | `padding: var(--ct-hdr-top) 0 12px` |
| `#page-discover .mt-home-head` | `padding-top: 24px` | `padding-top: var(--ct-hdr-top)` |
| `.mt-tb-row` | 流内 | 盖满头部，`padding: calc(var(--ct-hdr-top) - 2px) 16px 0 20px` |
| 玻璃 `#mtHomeHead[data-ct-wall="1"]::before` | `top: -safe-t; height: 106.8` | `top: 0; height: calc(var(--ct-hdr-top) + 102px)`（=150） |
| `#mtWallSeg` | `top: 82px`（基础层） | `top: calc(var(--ct-hdr-top) + 58.8px)`，选择器加 `[data-theme]` 压过基础层 |
| 墙屏 body 分段条 / 电台 chip 行 | 相对页面 | `calc(var(--ct-hdr-top) + 58.8px)` / `+ 44px` |
| `.ct-st-top` / `.ct-lv-close` | `top: 12` / `18` | `padding/top: var(--ct-hdr-top)` 起算 |
| 搜索页 `body.mt-search-mode #page-search` | 无 | `padding-top: calc(var(--safe-t) + 12px)`（原型 `.ms-top` 56） |

**复测（浏览器探针 `.tmp-audit/immersive-probe.mjs`，390×844 @2x，注入 `--safe-t: 44.8px`
模拟真机状态栏；原型同尺寸用 `.tmp-audit/proto-geom.mjs` 量）**：

| 项 | 原型 | 实现（改后） |
|---|---|---|
| `.app` padding-top | — | `0` |
| 首页/播客库顶栏 | `[0,0,390,106.8]` | `[0,0,390,109.8]`（含 48 安全区） |
| 大标题 | `[20,47.5,46.6,35]` | `[20,48,354,35]` |
| 副标题 / kicker | y=84 | y=83 |
| 右上圆钮 | y=46..84 | `[298,46,76,38]` |
| 墙屏分段条 | `[16,106.8,358,38]` | `[16,106.8,358,38]` |
| 玻璃罩 | `top 0 / h 150` | `top 0 / h 150` |
| 墙起点 | 封面从 y=0 起 | `wall [0,-190,390,1034]`（`WALL_RISE` 补偿后视觉同原型） |
| 电台分段条 | y=92 | `[16,92,358,38]` |
| 二级页返回键 | `[14,56,38,38]` | `[10,53.3,38,38]` |
| 二级页正文起点 | y=108 | y=100.8（设置页搜索框两边都在 108，差的 7 是页面自身 padding） |
| 搜索页输入区 | `.ms-top` padding-top 56 / chip y=108 | 正文 y=56.8、chip 行 y=108.8（`.ms-top` 不再自带 18px，见 8.6） |

- `appBefore` 仍能读到 `height: 44.8px`：这是 `display: none` 下 `getComputedStyle(::before)`
  的占位读数，截图里首屏顶部已经是封面像素（`library-wall` 顶部不再是纯色 `(30,62,89)`），
  可以确认色带没画出来。
- 首屏用例一度报旧值（`appPad 44.8` / `glass -44.8`）：是 `setTheme` 前量到了旧主题包，
  探针里补一次 `reload` 后与其余屏一致；主题包本身没有缓存问题。
- 门禁同步更新：`check_mobile_ui.mjs` 的「播客墙分段条」从 `head.y + 82` 改为 `head.y + 107`
  （新几何 106.8）；「搜索圆钮同一行」给下界留 1px（圆钮 46 vs 标题中心 65.5，原本卡在等号上）。
  全量仍是 **326 通过 / 0 失败**（+2 条「我的」对齐，见 8.6）。

**真机复核状态**：APK 已出包（`build.rs` 触时间 → `build_android.ps1 -Target aarch64
-Profile release`，`apps/windows/src-tauri/gen/android/app/build/outputs/apk/arm64/release/`）。
首轮 17:33 的包在设备掉线前没装成；补完 8.6 的两处对齐后又重出了一次（18:18，`.so` 18:18:30，
晚于主题包 18:05，确认嵌的是新 CSS）。设备仍未回线（`adb devices` 空），`adb install` 未执行。
下次接上真机（Redmi `2407FRK8EC`，`adb shell wm density 520`）后只需：

```bash
adb install -r apps/windows/src-tauri/gen/android/app/build/outputs/apk/arm64/release/app-arm64-release.apk
adb shell am start -n com.myt.transcript.desktop/.MainActivity
# 逐屏 screencap：library 墙 / 网格、discover、radio、stats、settings、我的、搜索、
# 节目页、单集、播放器、阅读页
```

重点看：顶部 0..48 是否透出封面、玻璃下缘是否在 150、墙分段条是否压在封面第一行上、
二级页返回键是否在状态栏下方 8dp 左右、「我的」月卡/分组卡是否与四宫格左右齐平
（40/740 物理像素）、搜索页字段行是否在 ~57dp。

### 8.6 「我的」页选项不对齐 + 搜索页顶行双份留白（同日第三轮）

**症状**：用户第二句反馈「我的页有的选项一直没有对齐」。真机上看是「本月收听」卡、
两组选项卡都比上面那排四宫格窄一截，卡片里的图标/文字整体右移。

**量法**：`.tmp-audit/me-rows.mjs`（实现，浏览器 390×844 @2x + `--safe-t:44.8`）与
`.tmp-audit/proto-me-rows.mjs`（原型同尺寸），逐个 `.me-sec` / `.me-row` 打印行、图标、文字、
值、箭头的左右缘。

| 项 | 原型 | 改前 | 改后 |
|---|---|---|---|
| 月卡左/右 | 20 / 370 | **40 / 350** | 20 / 370 |
| 分组卡（浏览…）左/右 | 20 / 370 | **40 / 350** | 20 / 370 |
| 四宫格左/右 | 20 / 370 | 20 / 370 | 20 / 370 |
| 行图标左缘（相对卡） | 14 | **34** | 14 |
| 行文字左缘（相对卡） | 46 | **66** | 46 |
| 行箭头右缘（相对卡） | 14 | 14 | 14 |

**根因**：宿主 `#page-me` 自带 `padding: 0 20px`（桌面遗留），主题包又照原型抄了
`.me-month { margin: 0 20px 16px }`、`.me-sec { margin: 16px 20px 0 }` —— 两次叠加成左右 40，
而四宫格 `me-grid` 没有自带 margin，于是卡比格窄 40、行内容右移 20。
（`.me-foot` 保持原型的 20 padding 关系不动：原型里页脚本来就比小标题右 6px。）

**顺带修**：`.ms-top` 在 8.5 之后仍然保留 `padding-top: 18px`，而 `#page-search` 已经让出
`safe-t + 12`，实测搜索字段行 y=74.8、分类条 y=128.8，比原型（56 / 108）低 19–21px。
改 `.ms-top { padding: 0 16px }` + `.ms-field { height: 40px }`（原型 `.mp-field` 40）后
字段行 y=56.8、分类条 y=108.8。

**门禁**：`check_mobile_ui.mjs` 的 `ctpar` 组新增两条 1:1 断言（月卡/分组卡与四宫格同宽、
行图标 14/文字 46/箭头离右 14），`check_cover_tint_parity.py` 的「已知结构差异」清单补
`.me-month` / `.me-sec` 的 margin 说明（宿主已提供 20，主题不再叠），`.ms-top` 的说明同步
改成「页面让出 safe-t 后顶行不再补上边距」。全量 **326 通过 / 0 失败**，parity 未知值差 0。

### 8.7 同类错位系统排查：「宿主已有留白，主题又叠一层」

**症状**（用户原话「我的页有的选项一直没有对齐」「还有很多类似错误都找出来」）：
设置行的值与箭头不贴右边、搜索页小标题缩进 40、发现页排行榜入口右端溢出 4px、
本地文件页按钮字号/字距/间距都不对、单集标签与「· 2 小时」之间多 6px。

**根因不是单点，是一类**：主题 CSS 按原型抄规则时，宿主 `site/player-mobile.css`
已经在同一元素或父级身上提供了 padding / margin / max-width / font；主题再写一遍就成双份，
或者宿主后追加的规则（文件末尾那条）把数值改回去了。这一类的共同特征是
**「每条规则单看都对，算出来的边缘/字重却差 6–40px」**，声明级对账抓不到。

本轮用 `.tmp-audit/chain-parity.mjs`（按目标元素向上取 4 层祖先链，打印 padding /
margin / gap / max-width / font + 子元素 rect）逐条定罪，确认并修掉 7 处：

| 位置 | 宿主已有 | 主题原来 | 现在（= 原型） |
|---|---|---|---|
| 设置 `.mp-setname` | `max-width: 55%`（player-mobile.css:5258） | `flex: 1` 但没解除上限 | `max-width: none`，名称可长到值列前 |
| 设置 `.mp-setname/.mp-setval` | `font-weight: 500`（6824/6825） | 未声明字重 | 都是 `400` |
| 搜索 `.ms-recent` | `padding: 18px 20px 0`（5871） | 无（`.ms-label` 另带 `16px 20px 8px`） | 容器 `padding: 0`，行/标签各自带 20 → 标题文字左缘 20 |
| 搜索 `.ms-tries` | `padding: 20px 20px 0`（5880） | 无 | 容器 `padding: 0`，`.ms-trychips` 自带 20 |
| 发现 `.mp-more` | `margin: -12px -4px …`（4528）+ `font-weight: 500`（5993） | 4px 内边距、无字重 | `margin-right: 0`、`font-weight: 400` → 右缘贴 370 |
| 本地文件 `.mp-btn` | `font: 600 13px/1` + `letter-spacing:-0.1px` + `padding: 0 12px`（5589/5593） | 未声明 | `14px/600`、`0 15px`、`letter-spacing: normal` |
| 本地文件 `.mp-podacts` | `gap: 10px` | 未声明 | `gap: 6px` |
| 单集 `.mp-epflag` | — | 主题自带 `margin-left: 6px` | 去掉（`.mp-epmeta` 已有 `gap: 6`） |

实测复核（390 宽下）：设置行箭头右缘 = 行右 - 14、值右缘 = 箭头左 - 12，字重都是 400、
名称 `max-width: none`；搜索标题文字左缘 20；发现入口右缘 = 头部右缘（`head.right - 20`）；
本地按钮 36 高 / 15 左右 / 14pt·600 / gap 6。

**怎么比对才能真正 1:1**（四层，前两层缺一不可；已抽成独立文档
[prototype-1to1-methodology.md](prototype-1to1-methodology.md)，后续以那份为准，这里保留当时的摘要）：

1. **声明级**：`python scripts/check_cover_tint_parity.py --strict` 扫「原型有、主题没有」
   的选择器与属性值。快，但抓不到第 2 类（宿主补了内边距，主题再补一层）。
2. **渲染级文本边缘**：`.tmp-audit/geo-text-parity.mjs` 把原型和实现放进两个
   390×844 @2x、同一 `--safe-t: 44.8px` 的 headless 页面，按「类名 + 文字内容」配对，
   量文字 `Range` 的 left / right / width / top；同一条目左缘差 > 2.5px 才上报。
   这是唯一能抓到「双份 padding」的方式——它量的是字，不是盒子。
3. **DOM 链定点**：`.tmp-audit/chain-parity.mjs` 对报错元素打印祖先链的
   padding / margin / gap / max-width / font 和子元素 rect，用来判断错位来自
   哪一层、哪一条声明，而不是凭截图猜。
4. **像素终验**：截图叠图（同尺寸导出后叠 50%）+ 真机 `adb shell screencap` 量像素。
   色彩/玻璃/封面这类只能在真机看的项，只有这一层算数。

**假红判定准则**（避免把数据差异当布局错误）：

- 容器整宽不同、但文字左缘一致 → 不是错位；只比文字的 left / right。
- 同一段文字、同一字号，宽度差 3–5px → 字体栈/字距差异，不是 padding。
- 右对齐元素（`.mp-more`、`.mp-setval`）只比右缘，不比左缘；文字长度不同左缘天然会差。
- 条数/文案/空态不同（原型 4 枚 chip vs 实现 5 枚、原型「1 小时」vs 实现「63 分钟」、
  实现「这一集没有标注章节」）→ 不按坐标定罪，先比同类元素的间距/字号/颜色。

**工具陷阱（本轮实际踩到）**：探针用固定 CDP 端口 + 每次都新开 profile，但上一轮的
headless Edge 没退时，新进程绑不上端口，脚本 `fetch('/json/list')` 会连到**上一轮的旧页面**，
于是「主题包 23:05 已重建，23:06 读到的还是旧 CSS」——看起来像改动没生效。实测残留
**258 个** headless Edge 进程。跑任何浏览器门禁/探针前先按命令行过滤清理：

```powershell
Get-CimInstance Win32_Process -Filter "name='msedge.exe'" |
  Where-Object { $_.CommandLine -match '--headless=new|D:\\tmp\\(chain|geo)|myt-mobileui-profile' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

`check_mobile_ui.mjs` 的 `EPERM '...myt-mobileui-profile'` 也是同一原因（profile 被残留实例占着）。

**门禁**：`ctpar` 组新增 6 条 1:1 断言（设置行右侧列与字重、单集标签左边距、搜索标题左缘、
发现入口右缘、本地按钮几何），全量 **344 通过 / 0 失败**；`test_mobile_shell_guards.py`
63 OK；`check_theme_specificity.mjs` 15；`run_tests.sh` 55 个 Python + 8 个 Node；
`check_cover_tint_parity.py --strict` 未解释值差 **0**；`check_layers.py` / `check_arch.py` OK。

**待真机**：本轮是 2026-12-11 23:04 之后才改的 CSS，18:18 出的 APK 不含这些修复；
真机接回后必须重出包再截图复核（流程同 8.5 末尾）。

### 8.8 设置页返回键是死键（2026-12-12 真机发现，已修）

真机验收时点「我的 → 齿轮 → 设置」，再点左上圆钮返回，连点两次都停在设置页
（`08-after-back1.png` / `09-after-back2.png` 两张截图完全一样）。

**根因不在主题**：`23-cover-tint.js` 的「设置页返回」捕获处理器把
`document.querySelector('.settings-pane.active')` 当成「已经在分组里」。
可设置列表态下 `#pane-play` 也一直挂着 `.active`（页面 `data-mt-pane` 是空的），
于是每次点返回都只跑 `setSettingsMode(page, '')`（空键 = 什么都不变），
后面「回到 settingsFrom」的分支永远走不到。系统返回键走的是
`17-mobile-nav` 的 `handleAndroidBack`，判的是 `page.dataset.mtPane`，所以没中招。

**修法**：分组态只认 `page.dataset.mtPane`（`src/player-js/23-cover-tint.js`）。

**门禁**：`check_mobile_ui.mjs` me 组新增
「设置列表没进分组时，圆钮返回要回到来路（不是死键）」——先在修之前跑红
（`listHash=#/settings`，点完仍 `#/settings`），修完转绿。真触摸点的是壳里可见那颗齿轮
（`#mtHomeActions [data-route="settings"]`；`.me-settings` 在壳里有 0×0 隐藏副本，
`querySelector` 先命中它，按坐标点会落在 0,0）。

### 8.9 真机验收（2026-12-12，已完成，结论见 8.12）

**环境**：Redmi 2407FRK8EC / Android 16（SDK 36）/ 1220×2712，`wm density` 临时改 **500**
（390.4dp，对齐原型 390dp），cover-tint 主题 + 用户真实数据（3 个订阅），未种任何种子。
安装 `app-arm64-release.apk`（12-12 00:43，apksigner 通过，Android Debug 证书）。

**沉浸式**：首页封面内容透到状态栏图标下方，我的/搜索/设置/发现背景连续。
用 `.tmp-audit/statusbar-scan.py` 对 5 张真机截图的状态栏区（y 0–129dp）取左右边缘条带
逐行算亮度，**没有 ≥5/255 的整宽台阶**——即没有硬色带（文字/图标造成的行内起伏不算）。

**我的**：月卡与分组卡横向 `20.2..370.2dp`（原型 `.me-month`/`.me-sec` 是 20..370）；
四宫格四列 `19.2..100.8 / 109.1..190.7 / 199.4..281.0 / 289.3..371.2`（原型 20/110/200/290
起、宽 80），**最大偏差 1.2dp**。

**设置**：列表卡同样 `20.2..370.2`；行值右缘、箭头右缘与浏览器 `ctpar` 断言一致
（截图 `05-settings.png` / `09-after-back2.png`）。

**发现页**：`06-discover.png` 已取，排行榜入口/分类 chip 位置待与
`proto/discover.png` 逐项量。

**待完成**：~~发现页量测、本地文件页、单集页截图对账；新包上复验「设置圆钮返回」~~
——已完成，见 8.12（含 43 张真机截图逐屏对账与三处修复）。

**旁注**：设备截图左上有一条 `2.5dp × 62dp` 的白色圆头竖条（x≈6–8.5dp）。原型截图与
同尺寸浏览器渲染都没有，且 12-11 之前的旧包截图（`dev/after-cancel.png`）在同一位置也有——
**不属于本轮改动**。9 张截图的实测：x 稳定在 6–8.5dp；y 会变（首页/发现 `66.9..128.0`、
设置/搜索 `66.2..128.6`、发现第二次 `85.4..146.6`、我的只检出 `103..128.6`）；同一棕色底上
亮度也不一样（发现第二次 217、设置 124），说明它有自己的透明度/位置状态，不是固定底纹。
应用 DOM 里查不到对应元素（`find-bar.mjs` 全页 rect 无命中）。**结论：HyperOS「全局侧边栏」
贴边手柄**（系统叠加层，非应用元素）——量背景一律取 `x ≥ 15dp`，基色取 `x=350dp`。


### 8.10 浏览器端 17 屏复核 + P1-5 定性（2026-12-12）

真机掉线（`adb devices` 空）期间，先把渲染级对账跑了一遍全量：
`.tmp-audit/geo-text-parity.mjs`（原型与实现同为 390×844 @2x、`--safe-t: 44.8px`、同一份 demo 数据，
主题 `ct-pack-cover-tint`），17 屏共 **23 条左缘差 > 2.5px**，逐条判完 **没有一条是布局缺陷**：

| 组 | 条数 | 为什么不是错位 |
|---|---|---|
| `.mp-setval` 设置行值 | 3 | 右对齐列：原型 `右缘 328`、实现 `328`，差的是文案宽度（「双语并排 · 关闭」vs 本机值） |
| `.st-show-h` 统计行 | 2 | 右对齐列：两边右缘都是 370 |
| 发现 `.mp-more` 排行榜入口 | 1 | 右对齐，两边右缘都是 370；宽度差来自文案（「本站 · 按集数」） |
| 搜索 `.mp-chip` | 5 | 实现没有「最近搜索」记录（演示数据为空态），「试试搜索」整行上移 93.7px；分类条本身在 `y≈116.5`，与原型 `116.8` 一致 |
| 单集 `.mp-epflag` / `.mp-btn` / `.mp-chip` | 6 | 跟在前面的标题文字后面（行内），标题长度不同 → 左缘天然不同；`.mp-btn` 宽度含图标 |
| 单集 `.mp-ephead` / `.mp-epsub` | 2 | 居中文本：实现中心 195、原型中心 195 |
| 单集 `.mp-chap-name` 空态 | 1 | 原型 6 章 / 实现「这一集没有标注章节」，文案与字号都不是同一元素 |
| 单集 `.mp-more`「读全文」 | 1 | 与下一条同源：原型 `右缘 350`、实现 `370` |
| 单集 h2（探针 `sec-probe.mjs` 另测） | 3 | 原型 `40`、实现 `20` —— 见下 |

**P1-5 定性（结论：实现保持 20，不改回 40）**：原型 `.mp-sec` 带 `mp-sec-pad`（左右 20）时，
它的 `.mp-head` 又写 `padding: 0 20px 10px`，两者叠加 → 只在这一屏把「章节 / 文字稿 / 节目说明」
推到 40，而同一屏的章节行、文字稿卡、节目说明正文都在 20。也就是说 **原型自己这一屏就不齐**：
截图 `proto/episode.png` 里「章节」明显比下面「1 开场…」右移 20。实现统一到 20 后，
三个标题与章节号、卡片左缘同一条线（`a-episode.png` 可直接看出来）。
这是「照抄原型」会抄进 bug 的反例：**先看原型这一屏内所有左缘是否同一条，再决定抄哪个值**。
宿主 `site/player-mobile.css:5987-5992` 已经用 `(0,4,x)` 权重把这条压成 20 并写了注释，
`themes/cover-tint.css` 不要再补 `.mp-head` 的 20。同理 `.mp-more`「读全文」在原型是 350
（同一条 40 缩进），实现 370 与「文字稿」标题右缘对齐。

**真机仍待做**（设备接回后按顺序）：

1. `adb install -r app-arm64-release.apk`（12-12 00:43 那个，含死键修复）→ 我的 → 齿轮 → 设置 → 左圆钮
   → 断言回到「我的」（对照 `device/09-after-back2.png`，那张是修前死键的证据）；
2. 发现页：排行榜入口右缘 370、分类 chip 行 y；本地文件：按钮 108×36 / gap 6；单集页：`.mp-epflag` 间距；
3. 左侧 2.5dp×62dp 白色圆头竖条：滚到顶/底各截一张，看它是否跟内容移动（跟 → 应用元素；不动 → 系统/WebView 浮层）；
4. 收尾 `adb shell wm density 520`、`adb forward --remove tcp:9444`。


### 8.11 「顶栏和下面分层」：宿主不透明底 vs 原型顶纱（2026-12-12）

**用户原话**：「为什么原型顶栏和下面没有明显分层，app 上就很明显」。

**根因（两条，都是「多画了一层」）**：

1. 一级页（首页 / 播客库 / 发现）的顶栏：宿主 `site/player-mobile.css:7874` 给 `#mtHomeHead`
   画的是**不透明** `linear-gradient(var(--bg) 0%, var(--bg) 88%, transparent 100%)`——等于在标题区
   盖一张和页面同色的板、到 88% 才硬收边。原型 `.hdr::before`（`screens.css:59-70`）是**半透明纱**：
   `rgba(6,6,8,.70) 0% → .54 55% → 0` + `blur(26px) saturate(150%)` + 同向 mask，一路化进主色。
   真机上那 88% 的收边线就是用户看到的「分层」。
2. 二级页（设置 / 下载 / 书签 / 收藏 / 历史 / 统计 / 收听模式 / 本地文件 / 笔记本…）的顶栏：
   主题把宿主 `.topbar` 的底色撤成透明（`cover-tint.css:281`），但原型二级页的顶纱是画在
   `.crumb` 自己身上的 `linear-gradient(180deg, rgba(6,6,8,.72), transparent)`（`screens.css:106`）。
   少了这一条，顶栏顶部只剩主色，而下面的封面 bleed 自带一层 0.5 深纱 → 顶栏比正文亮一块。

**修法**：

- 一级页（`me` / `search` 除外）：`#mtHomeHead:not([data-ct-wall="1"])` 的 `background` 换成原型的
  半透明纱 + `backdrop-filter`（与墙态同一条曲线）。**画在元素自身背景上，不另起 `::before`**：
  宿主 53 节注释写明 sticky 元素的 `::before{z-index:-1}` 在部分内核会被提到内容之上盖掉标题，
  门禁 `check_mobile_ui` 也钉了 `backgroundImage !== 'none'`。
- 二级页：`.topbar::before` 补 `.crumb` 那条 108px 渐变（`rgba(6,6,8,.72) → 0`）。
- `me`（原型 `app.js:1005` `header:''`）与 `search`（原型无顶纱）保持平色：实测
  `proto/me.png`、`proto/search.png` 0–160dp 都是 `(30,62,89)` 一条直线，加了纱反而错。
- 节目页 `.mp-podhead::before` 的白色径向光晕（主题自创，原型 `.mp-podhead` 无背景）删除。
  它从 podhead 顶边（y≈107dp）才开始画，在正文起点横出一条更亮的带子；删后 `a-show` 竖剖
  y≈107 的 +29.7 亮度跳变消失（同一位置的 `p-show` 本来就没有）。

**验证方法（可复用）**：`.tmp-audit/veil-probe.mjs` 对同一页拍三张——
① 正常；② `::before{display:none} + background:none`（无纱底）；③ 只换成元素背景版。
①③ 在 0–160dp **逐像素相同（最大差 0）**，说明换宿主不产生任何观感变化；②③ 的差反推
alpha 曲线，与 `proto/settings.png` 逐 10dp 对得上（`0:(12,21,30) … 110:(28,58,84)`）。

**结果**：浏览器 17 屏 × 390×844@2x 采样，一级页 0–184dp 采样点与原型最大偏差 1–2/255
（色相差异来自 tint 源不同）；二级页（设置/本地/下载/书签/收藏/历史/统计/收听）与
`proto/settings.png` 的曲线一致。真机（density 500）：设置 `0:(14,20,25) → 110:(40,55,61)`
后转平，`me` 0–90dp 恒为 `(38,61,87)`，节目页（Fresh Air）x=10dp 最大背景跳变 8/255（无 y≈107 硬边）。
门禁：`check_mobile_ui` 345/345、`check_theme_specificity` 0、`check_cover_tint_parity --strict` 0、
`run_tests.sh` 55 Python + 8 Node 全绿。


### 8.12 真机 43 屏逐屏对账 + 本轮四处实修（2026-12-12 收尾）

**取证**：`D:\tmp\ct\device3\` 01–43 共 **35 张** + `50-restored`（含 `23-wall`/`27-ep`/`32-show`/
`37-downloads`/`39-stats`/`41-listening`/`43-radio`），density 500（390.4dp），用户真实数据 4 个订阅，
未种任何种子；原型 `D:\tmp\ct\proto\` 50 张（780×1688）。设备已还原并交还（`wm density 520`、
`adb forward` 已撤）。

> **`42-notes.png` 实际拍到的是统计页**（与 `39-stats.png` 同屏）——笔记页真机图缺失，
> 下次接设备补拍；该屏目前只有浏览器渲染证据（`geo` 的 `notes` 组 0 flag）。

**逐屏结论（真机 vs 原型，已扣状态栏 12dp 差，见方法论 7.7）**：

| 屏 | 结论 |
|---|---|
| 墙 / 播客库网格 | 大标题真机 `46.1..73.9dp` vs 原型 `55..77.5dp`，扣状态栏差后 **1–2dp**；网格卡左缘/封面齐平 |
| 我的 | 月卡、分组卡 `20.2..370.2`；四宫格四列最大偏差 **1.2dp** |
| 搜索 | 顶行终态 `#page-search x=0`、`.ms-back 16..54`、`.ms-field 62..328`、`.ms-cancel 336..374`，与原型逐条相等 |
| 单集 | `.mp-epflag` 高 `18.6dp` / 宽 `55.7dp` / 与「50 分钟」间距 `7.7dp`（浏览器 18.0 / 55.6 / 7.0）；按钮/chips 修复见下 |
| 节目页 / 发现 / 设置 / 统计 / 收听 / 电台 / 下载 / 历史 / 队列 | 左缘 20/40 系全部对齐；设置返回键整条可点（8.8）；电台行状态按正在播渲染 |
| 播放器 / 阅读页 | 芯片一律弹浮层；控制条为手机专用 `.mt-rd-bar`（不借桌面 footer） |

**四处实修（都是实测定罪，不是“看着差”）**：

1. **单集页按钮 / chips 整体低 16px**：宿主 `.mp-epbig { margin-top:16px; padding-top:18px }`
   （`player-mobile.css:5654`）+ 主题 `padding:18px 20px 0` → 两轴叠加 34，原型只有 padding 18。
   主题 `.mp-epbig` 补 `margin-top: 0` 后，同尺寸渲染 播放/读文字稿 `y=402.8`（原型 `402.5`）、
   chips `y=459.4`（原型 `459.3`），**+16.3 归零**。（真机侧量为修前值，设备已交还未重拍。）
2. **搜索 `.ms-field` 右缘少 8px**：主题在 `gap:8px` 之上又给 `.ms-cancel` 写了
   `margin-left:8px` → 字段 `258` 宽、右缘 `320`；删掉后 `62..328 / w=266`，与原型一字不差
   （`.tmp-audit/search-box.mjs` 两侧打印）。
3. **一级页副标题左缘 40 而非 20**：`.mt-home-kicker` 在 `.mt-tb-big` 内部，而 `.mt-tb-big`
   已给 `padding-left:20`，主题再给 20 变成双份——真机实测墙态副标题左缘 **40.3dp**，原型
   `17.5–20dp`。改成 `padding: 0 4px 0 0` 后同尺寸渲染 `me/discover` 副标题左缘 **20.0**
   （原型 `20.5 / 20.0`），右侧补 4 让右缘同为 370。声明级脚本里已登记为「已知结构差异」，
   `--strict` 保持 0。
4. **空章节行居中 + 字号掉档**：宿主 `.empty, .empty-line { justify-content:center;
   font-size:13.5px; text-align:center }` 按类名命中了 `.mp-chap.empty`（实测文案 `x=136.5`、
   13px/500、`flex-direction:column`）。原型 `.mp-chap` 是 `flex-direction:row` 的章节行，
   名字 `15px/400`、左对齐、`--ct-t3`。主题补 `flex-direction:row; justify-content:flex-start;
   15px/400; text-align:left` 后 `x=20`。
   注：原型 `.mp-chap.empty` 只有一条 CSS 钩子、**没有任何标记**（`app.js` 只渲染有章节的
   `.mp-chap`），所以「原型名字列 x=56（20+24+12）」不能拿来量空态；空态只按声明核对，
   `geo` 里这一条保留为内容差异型假红。

**渲染级复核（17 屏、等动画停住后）**：`geo-text-parity` flags **29 → 23**，逐条对完
**0 条真错位**：

| 组 | 条数 | 判据 |
|---|---|---|
| `settings` / `settings-pane-play` 的 `.mp-setval` | 3 | 右对齐列右缘同为 328；其中两条是探针没切到 settings-pane-play（y 177/234 vs 198/426） |
| `stats` `.st-show-h` | 2 | 右对齐，右缘同为 370 |
| `discover` `.mp-more` | 1 | 右对齐，右缘同为 370（宽度差来自文案） |
| `search` `.mp-chip` | 5 | 演示数据没有「最近搜索」，整行上移 93.7px；分类条本行与原型同 y（116.8） |
| `show` `.mp-epflag` / `.mp-btn` | 6 | 行内跟在标题后，标题长度不同 → 左缘天然不同；右对齐的「已订阅」右缘 327.5 vs 321（文案宽） |
| `episode` `.mp-ephead` / `.mp-epsub` | 2 | 居中文本，中心同为 195 |
| `episode` `.mp-chip` / `.mp-btn` | 4 | **纵向已归零**（459.4/459.3、402.8/402.5）；横向差来自第 5 枚 chip（加入列表）与字体栈 4px |
| `episode` `.mp-chap-name`（空态） | 1 | 原型该屏有 6 章、实现是空态，非同类元素 |
| `episode` `.mp-more` | 1 | 右对齐，实现 370、原型 350（P1-5 有意分歧，见 8.10） |

**仍属非缺陷（不改）**：P0-3 墙态无视图切换、P1-3 节目页 meta、P1-4 视频芯片、P1-9 角标、
P2 大标题行高/字号（原型「我的」28px 与别屏 24px 自相矛盾）、P2 播放器绝对 y、
排行榜浏览器回落、全量集数 vs 原型 6 条、网格副行缺 `freq`。

**门禁（本轮最终）**：`check_mobile_ui` **349/0**（本轮新增 4 条 1:1 钉：副标题左缘 20、
单集 `.mp-epbig` 只吃 padding 18、章节行 row/15px/400、搜索顶行 `62..W-62 / 右缘 W-16`）、
`test_mobile_shell_guards` **63 OK**、`check_theme_specificity` **0**、
`check_cover_tint_parity --strict` **0（未解释值差 0）**、`run_tests.sh` **55 Python + 8 Node 全绿**。


### 8.13 质感：整屏糊封面把主色洗成灰绿（2026-12-12 收尾后追加）

用户的原话是「为什么质感和原型差很多」——不是哪一处错位，是整屏观感。逐屏 rect 全对，
差异只能在**颜色**上，于是按「右缘 10dp 取样」把三列（原型 / 浏览器 / 真机）逐 y 对齐量：

| 屏 · y | 原型（780×1688 /2） | 真机 `23-wall`（1220×2712 /3.125） | 差 |
|---|---|---|---|
| 我的 y200 | `(27,58,83)` | `(39,54,56)` | 色相 207°→187°，红 +12 →**灰绿** |
| 我的 y400 | `(25,54,77)` | `(32,47,61)` | 蓝 −16 |
| 我的 y800 | `(20,45,66)` | `(23,35,47)` | 蓝 −19，整页发脏 |

同一屏在**浏览器**里与原型逐通道相等（`me` y200 `(27,58,83)`）。差异只在真机出现，因为
浏览器探针没触发 `paintCoverTone()`（`--cover-tint`/`--cover-art` 为空）。手动把 `--cover-art`
设成当前封面后，浏览器立刻复现真机：y200 `(34,52,55)`、y400 `(26,46,62)` —— 根因锁定在
主题的 `.main::before`：

```css
/* 旧 */
background: var(--cover-art, none) center / cover no-repeat;
filter: blur(60px) saturate(140%) brightness(0.30);
opacity: 0.4;                     /* + .main::after 黑色 42% 压底 */
```

原型根本没有这一层。`prototypes/cover-tint-2026/theme.css:123` 的 `.screen::before` 是
「透明 → `--ct-deep` 的渐变、整层 55%」，`--ct-deep` 是**封面主色的同族深色 c2**（`app.js:200`
写 `--ct-tint: c1; --ct-deep: c2`），不是封面的模糊图。把黄底海报糊一遍再压到 30% 亮度，
等于把蓝主色（#1E3E59）里混进封面的大面积黄 → 色相偏绿、饱和度掉光，整页就是「脏」。

**修法（对齐原型，三处）**：

1. `themes/cover-tint.css`：`.main::before` 改成原型那条渐变 `transparent → var(--ct-deep)`、
   `opacity:.55`，删掉 `filter` / `transform` / `--cover-art`；`.main::after` 的黑色 42% 整块删除
   （压深改由 c2 渐变承担）；`--ct-deep` 改 `var(--accent-runtime-deep, rgba(0,0,0,.55))`（原型同款兜底）。
2. `src/player-js/21-mobile-shell.js`：`paintCoverTone()` 成对写 c1/c2——`--cover-tint` +
   `--accent-runtime-deep`。内置 14 个节目新增 `CT_BUILTIN_DEEP` 表，直接用原型 `data.js` 的
   成对 c2（hwmym `#1E3E59`→`#0B1F2E`，不是统一系数：红通道 0.37、绿 0.50、蓝 0.52）；外站节目
   才退回 `ctShade(c1, .45)`。没封面时 c2 取主题解析后的 `--ct-tint` 再压深（不能让底部落回黑色，
   实测会把中下段再压暗 15 个蓝通道）。`--cover-art` 只保留给节目页 `.mp-podbleed`
   （原型这一处本来就有封面）；播放封面页已不再消费它，见 8.13.1。
3. `scripts/check_mobile_ui.mjs` ctpar 组 +3 条钉：`.main::before` 只有 `linear-gradient`、
   `filter:none`、`opacity:.55`；设 `--cover-art` 后 `background-image` **不变**；
   `--ct-tint/--ct-deep` 分别等于 `#1E3E59/#0B1F2E`、渐变终点是 `rgb(11,31,46)`。

**修后数字（同尺寸浏览器渲染，DSF 2，右缘 x=W−20）**：

| 屏 · y | 原型 | 修前（设了 `--cover-art`） | 修后 |
|---|---|---|---|
| 我的 y200 | `(27,58,83)` | `(34,52,55)` | `(27,58,83)` |
| 我的 y400 | `(25,54,77)` | `(26,46,62)` | `(25,53,77)` |
| 我的 y800 | `(20,45,66)` | `(18,33,46)` | `(19,45,66)` |
| 设置 y200/800 | `(27,58,83)/(20,45,66)` | 顶部 `(39,54,56)` 系 | `(28,57,82)/(21,43,62)` |
| 节目页 y800 | 随 c1 变 | 灰蓝 | SmartLess `(44,25,5)` = 原型 c2 `#2C1905` |

逐通道最大差 **4/255**（来自「没封面时 c2 走 ×0.45」这一档；真机有在播封面时用成对值，
差 ≤1）。“我的”整屏从灰绿回到 #1E3E59 的蓝，底部到 c2 的深蓝，和原型同一条色带。

**门禁（本轮最终）**：`check_mobile_ui` **358/0**（ctpar 49/49，本轮 +5；disc +1）、
`test_mobile_shell_guards` **65 OK**、`check_theme_specificity` **0**、
`check_cover_tint_parity --strict` **0（未解释 0）**、`run_tests.sh` **55 Python + 8 Node 全绿**。
真机图未重拍（本次只改前端资源，APK 未重出）：验证据是同一视口 390×844、DSF 2 的
浏览器渲染 + 计算样式；真机复验留到下次出包窗口。

### 8.13.1 播放封面页多糊了一层封面：顶部偏 9 个通道（2026-12-12 补）

整屏染色的同一个根因在播放封面页（`.mt-pcover`）又犯了一次：原型这一屏**没有任何封面图**，
只有 `tint(c1) + .screen::before(透明→c2 @55%) + 自身黑纱(.18→.42)` 三层；实现却把
`--cover-art` 糊成 `blur(60px) saturate(180%) brightness(.36)`、`opacity:.52` 铺满。
hwmym 封面大面积黄绿，顶部实测偏成 `(30,39,29)`，原型 `(21,44,63)`。

修法是按原型栈顺序重写两枚伪元素（`themes/cover-tint.css` 第 10 节）：

| 层 | 值 |
|---|---|
| `.mt-pcover` | `background-color: var(--ct-tint)`；`background-image: none` |
| `::before` | `linear-gradient(180deg, transparent, var(--ct-deep))`、`opacity:.55`、`z-index:-2` |
| `::after` | `linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,.42))`、`z-index:-1` |

同屏还有一处阴影比原型大一圈：封面 `.mt-pc-art` 写的是 `0 30px 60px -28px rgba(0,0,0,.8)`，
原型 `.cover`（`theme.css:137`）是 `0 10px 24px -14px rgba(0,0,0,.7)`。60px 的模糊半径越过
318 宽的封面、漫到屏幕左缘，把 y=200~400 的背景多压暗 3 个通道——**这才是「左缘 −3」的真凶**
（早先改完伪元素仍读到 −3，是因为探针连到了还带旧主题包的残留 Edge 实例）。

**修后数字（390×844 / DSF 2，x=20dp 逐 y 取样）**：

| y | 原型 | 实现 | 差 |
|---|---|---|---|
| 2 | `(25,51,73)` | `(24,50,73)` | ≤1 |
| 50 | `(23,49,70)` | `(23,49,70)` | 0 |
| 200 | `(21,44,63)` | `(20,44,64)` | ≤1 |
| 400 | `(18,38,54)` | `(17,38,54)` | ≤1 |
| 600 | `(14,32,47)` | `(14,32,47)` | 0 |
| 800 | `(12,27,39)` | `(11,26,39)` | ≤1 |

`check_mobile_ui` ctpar 组 +3 条钉住伪元素栈：`::before` 是渐变、无 `url(`、无 `blur`；
`::after` 是 `.18→.42` 黑纱；把 `--cover-art` 换成探针图后 `::before` 不变。
`test_mobile_shell_guards.py` 另有一条静态守卫禁止 `.mt-pcover::before` 再出现
`--cover-art` / `blur(`。

### 8.13.2 `--ct-a-30` 是不存在的档位：两条声明静默作废（2026-12-12 补）

原型 alpha 档只有 `.04/.06/.10/.14/.22/.28` 六档（`theme.css:83-88`），主题里有两处写了
`var(--ct-a-30)`：`.mt-sht-field:focus-within` 的 1.5px 内描边、`.mt-share-art` 的渐变底。
自定义属性未定义时整条声明在计算期作废，**控制台零报错**——搜索框聚焦没有描边、分享卡
封面块没有底色。已改 `--ct-a-28`（两处），`build_theme_packs.py` 重跑。

`check_mobile_ui` 现造节点量最终计算值：聚焦态 `box-shadow` 必含 `1.5px`、`.mt-share-art`
的 `background-image` 必是渐变；`test_mobile_shell_guards.py` 再加一条扫全表：CSS 里
`var(--ct-a-*)` 引用的每一档都必须真有定义。

### 8.13.3 17 屏计算样式对账：非字体样式差只剩 2 条，都是状态差（2026-12-12 补）

`geo-style-parity.mjs` 全量重跑（`D:\tmp\ct\geo3`）：几何 XX 26 条、`TOTAL FLAGS 26`。
这 26 条是 **rect 差**（`|Δleft| > 2.5`），逐条看都是内容/配对差：同一 `.mp-chip` 在两边
条数不同时脚本会按序号兜底配对、历史/搜索的条目数与滚动位置不同、分段条默认档位不同。
它们不改版式规则，也不是「样式写错」。

真正按「同文案 + 同属性」比的样式差里，除字体栈（原型 `-apple-system`、真机
`HarmonyOS Sans SC`，平台差）外**只剩 2 条**：

| 样式差 | 结论 |
|---|---|
| 下载页「下载当前单集」`opacity 1 → .45` | **状态差**：没有在播单集时 `disabled`（主题 `.mp-dlnow[disabled]` 的置灰），原型 demo 恒有在播集 |
| 节目页「已订阅」多一圈 `inset 0 0 0 1px rgba(255,255,255,.22)` | **状态差**：原型 `.mp-btn.soft.on`（`screens.css:193`）本来就是这条 `inset 0 0 0 1px var(--ct-a-22)`；proto 探针抓到的是未订阅态的「订阅」，自然 `none`。主题与原型逐值一致 |

发现页「科技」chip 那条颜色差（原型选中白底深字、实现灰底白字）在本轮 8.13.4 修掉后
已从样式差里消失——两边的选中态现在同色。

### 8.13.4 发现页默认不预选「科技」：首屏八枚灰胶囊（2026-12-12 补）

原型发现页首屏就预选「科技」，那枚白胶囊是这一屏唯一的视觉锚点。实现原来的默认值要求
「科技」这一档**至少两个节目**才预选——理由是真实目录里这一档只剩一行、副标题写
「1 个节目」看着像坏了。结果真机目录恰好只有 1 个 `Technology` 节目（`Tech News` 译作
「科技新闻」，不算这一档），于是首屏八枚全灰，和原型右上那张白块完全不是一回事。

改为**这一档有节目就预选**，真的一档都没有才不选（那是唯一「选了也什么都没变」的情况）。
「本站目录」因此只剩 1 行是**内容差**（原型 demo 有 4 个科技节目），不是版式差；
`check_mobile_ui` disc 组新增断言：进入发现页时 `[data-discchip].on` 必须是「科技」，
静态守卫同步改成 `>= 1` 并把理由写进 docstring。

### 8.13.5 手指点过的地方多一圈白框：`:focus-visible` 在 WebView 里的判定差（2026-12-12 补）

真机反馈「焦点框有一个大白框不符合安卓应用触屏的逻辑」。两处白环来源都在代码里查得到：
`player-mobile.css` 第 51 节与 `themes/cover-tint.css` 第 18 节，都是
`outline: 2px solid var(--on-surface)`，而封面染色主题里 `--on-surface` 就是 `#fff`。

为什么手指点按也会命中：桌面浏览器里 `:focus-visible` 由启发式决定（鼠标点按钮不算），
但安卓 WebView 有两条不同路径——**文本控件获得焦点恒命中**（规范如此），
关闭浮层时脚本 `01` / `07` 的 `.focus()` 还原焦点也可能命中（Blink 的 `had_keyboard_event`
被软键盘打字置真之后）。于是搜索框、按钮外都会留一圈 2px 白描边。原型是纯触摸设计，
`app.js` 里根本没有焦点环。

修法是**按输入模态画环**，而不是删掉可达性：

- `21-mobile-shell.js` 的 `mtBindFocusModality()` 在 capture 阶段听 `keydown`，只认导航键
  （Tab / 方向键 / Home / End / PageUp / PageDown / Escape）写 `<html data-mt-kbd="1">`；
  `pointerdown` / `touchstart` 立刻 `delete`。**字符键不算**——软键盘打字也发 `keydown`，
  拿它当键盘态等于「输入完关浮层又闪回白框」。
- `player-mobile.css` 第 54 节：
  `html[data-ui="mobile"]:not([data-mt-kbd="1"]) … :focus-visible { outline: none }`。
  权重 (0,5,1) 压过第 51 节 (0,4,1) 与主题的 `button:focus-visible` (0,3,2)，
  所以触摸态连主题那圈纯白一起收；键盘用户仍有 2px 环。
- 主题焦点环以后**不许加 `!important`**，否则第 54 节压不回来（静态守卫拦）。

实测（`scripts/check_mobile_ui.mjs --only=focus`，375×834 手机形态）：

| 场景 | `:focus-visible` | `data-mt-kbd` | `outline` |
| --- | --- | --- | --- |
| Tab 后脚本聚焦按钮 | true | `1` | `solid 2px`（保留） |
| 同上但摘掉标记（等价 pointerdown） | true | `''` | `none` |
| 搜索框触摸聚焦 | true | `''` | `none` |
| 搜索框键盘聚焦 | true | `1` | `solid 2px` |
| 真触摸一按 | — | `''` | — |
| 字符键 `a` | — | `''`（不点亮） | — |

`tests/test_mobile_shell_guards.py::TouchFocusRingTests` 三条静态守卫：标记只来自导航键、
第 54 节规则存在且只压 `:focus-visible`、主题环不是 `!important`。

**真机取证（2026-12-13，2407FRK8EC / 1220×2712 / 520dpi ≈ 375dp，Android 16）**：
release 包的 WebView 不开 devtools（`webview_devtools_remote_*` socket 不存在），
所以真机只能靠「截图 + 物理按键」取证：

| 操作 | 结果 |
| --- | --- |
| 手指点搜索页输入框 | 白框消失。输入框区域近白像素 **3429 → 195**（剩下的 195 是光标与抗锯齿） |
| `adb shell input keyevent 61`（Tab） | 焦点移到「取消」，2px 白环照常画出来（键盘用户不受影响） |
| 装包后 | `4 个订阅` 与「继续收听 / 剩 24 分钟」都在（`install -r` 同签名，数据未动），crash buffer 无本包记录 |

同一组截图还顺带复核了 8.13 的整屏染色：搜索页左缘背景由旧包的 `(44,58,61)`（灰绿，饱和度低）
变成 `(40,61,84)`（蓝，色相 190° → 207°），与原型取样一致——说明糊封面那层确实已经不在包里了。

证据图：`D:\tmp\dev-focus-before.png`（旧包·有白框）、`D:\tmp\after-touch-focus.png`（新包·无白框）、
`D:\tmp\after-kbd-tab.png`（新包·Tab 后「取消」有环）、`D:\tmp\focus-before-after.png`（同一区域上下对照）。


### 8.14 底栏展开后收不回 / 长按胶囊没反应 / 顶栏两枚圆钮贴在一起（2026-12-13）

真机反馈三连：「底栏展开后不能收回，而且没法长按出菜单了，右上角两个按钮太近了」。
三条都能在浏览器里用真触摸（`Input.dispatchTouchEvent`）复现，数字如下（390×844，
cover-tint 主题，demo 种子）：

| 症状 | 复现（改前） | 根因 |
| --- | --- | --- |
| 展开后收不回 | `data-dock=tabs` 时左/右圆钮 `display:none`、宽高 0；从首页第一次点「播客」格只会 `#/home → #/library`，第二次才收起 | 主题第 20 节 `[data-dock="tabs"] > .mt-ib { display:none }` 把两枚圆钮一起藏掉；原型「再点当前标签收起」的判定是 **`S.route === 目标`**，但宿主把首页也映射成「播客」高亮格（`tabOf()`），高亮格点下去却是切页 |
| 长按胶囊没反应 | 按住 `#dockPill` 900ms，`#mtCtMenu` 仍 `hidden`；按住左圆钮同样时长则正常弹出（`menuKey=library`） | 宿主骨架的 `#dockPill` **没有 `data-dockkey`**（原型有 `data-dockkey="pill"`），`bindDock` 的 `closest('[data-dockkey]')` 永远命不中；展开态又只剩胶囊可长按 → 整屏没有长按入口 |
| 右上两枚圆钮太近 | `.mt-tb-actions` 计算 `gap: normal`；两枚 38 宽圆钮 `x=298..336 / 336..374`，中间 **0px** | 基础 `player-mobile.css` 只写了 `display:flex; margin-left:auto`，原型 `.hdr-acts` 是 `gap:8px` |

修法（最终形态，两轮反馈合并）：

1. **长按入口**：`ensureDock()` 给宿主胶囊补 `data-dockkey="pill"`；`ctTabsHTML()` 给展开态
   三格各补 `data-dockkey`（原型 `keyOf`：播客→`library`、电台→`radio`、搜索→`search`）。
   `bindDock()` 另加 capture 的 `contextmenu`（安卓长按 500ms 会先发 contextmenu、部分机型
   随后 `pointercancel`，只靠 460ms 计时器在真机上「有时弹有时不弹」）。底栏基础规则
   `user-select: none`，否则 WebView 会先选中胶囊标题、在菜单上叠一条原生「复制/全选」选择条。
2. **收回**：用户明确「不要下箭头按钮收回，而是过一段时间没操作自动收回」。展开态两枚圆钮
   都收起（回到原型形态），`syncDock()` 不再换 chevron；`armDockIdle()` 在 `tabs` 态挂
   5 秒计时，任何点在底栏上的动作、导航、菜单关闭都重新计时，到点 `tabs → compact`；
   菜单开着时不收。点当前标签收起（原型行为）保留。
3. **顶栏间距**：`player-mobile.css` 的 `html[data-ui="mobile"] .mt-tb-actions` 补 `gap: 8px`。

改后实测（headless 375×834，真触摸，`.tmp-audit/dock-final.mjs`；数字为 `data-dock` /
`display` / rect）：

| 断言 | 改前 | 改后 |
| --- | --- | --- |
| 展开态两枚圆钮 | 左/右都 `none`（0×0），无任何收回入口 | 都 `none`，左钮文案仍是「展开底栏」、图标 `#i-library`（没有下箭头） |
| 展开态胶囊 | 满宽 347（375 − 28） | 满宽 347、`x=14`、右缘 361，三格同宽 |
| 长按「播客」格 800ms | 菜单不出现、松手直接切页 | `menuKey=library`，`hash` 仍是 `#/home`（点击被吞） |
| 长按「电台」格 | 同上报废 | `menuKey=radio`，`hash` 不变 |
| 长按「搜索」格 | 同上报废 | `menuKey=search`，`hash` 不变 |
| 展开后静置 5.6s | 一直撑着 | `compact`，三格与「下一集」一起消失 |
| 展开 3s 内点一次底栏再等 3s | — | 仍 `tabs`（计时被操作顺延） |
| 顶栏两枚圆钮 | `gap: normal`、间距 0 | `gap: 8px`、两钮间距 8（右缘留 16） |

门禁：`check_mobile_ui` 全量 **373 通过 / 0 失败**（`dockpill` 组 22 条：两钮收起 / 胶囊满宽 /
三格菜单键 / 胶囊与三格长按 4 条 / 5 秒自动收回 / 顺延后仍展开 / 点当前格收起）；
`tests/test_mobile_shell_guards.py` **73 OK**（`CoverTintDockContractTests` 五条：胶囊 dockkey +
contextmenu、三格菜单键映射、不许 chevron + 必须有闲置计时、顶栏 8px、底栏禁选中）；
`run_tests.sh` 55 Python + 8 Node 全绿；`check_theme_specificity.mjs` 15 主题 OK；
严格对账 `check_cover_tint_parity.py --strict` 未解释 0。

复现/取证脚本：`.tmp-audit/dock-verify.mjs`（第一轮改前）、`.tmp-audit/dock-collapse.mjs`
（「点一次只是切页」）、`.tmp-audit/dock-final.mjs`（最终三格菜单 + 自动收回）；截图在
`D:/tmp/ct/dock/`、`D:/tmp/ct/dock2/`、`D:/tmp/ct/dock3/`。

真机状态：第一轮三项在 release 包上验过（展开/收回、胶囊菜单、顶栏间距），并由此发现
「长按叠出原生复制条」；第二轮的「三格长按 + 闲置收回」按用户要求改为浏览器真触摸取证，
没有继续占用真机。debug 包已用同一 debug keystore 签名 `install -r` 覆盖安装（不卸载、
不丢 4 个订阅与收听记录），留作后续 devtools 走查。

### 8.15 底栏交互逐项对账：菜单开着、返回键、搜索圆钮、胶囊本体与菜单行（2026-12-13 晚）

底栏形态定下来之后，把原型 `dock()` / `dockMenuHTML()` / 点击委派（app.js 549-668、2542-2554、
2585-2614、2640-2651）和实现逐条对了一遍。取证全部在 headless 375×834、真触摸
（`Input.dispatchTouchEvent`）、demo 种子；探针 `.tmp-audit/interaction-audit.mjs`
（A–H 组）与 `.tmp-audit/pill-menu-audit.mjs`（P0–P5）。

| # | 症状（改前实测） | 原型规则 | 改后实测 |
| --- | --- | --- | --- |
| 1 | 收起态点「搜索」圆钮：落在 `#/library`，且 `libView` 从 grid 被弹回 wall | `data-route="search"`，底栏点击不改视图形态 | `#/search`，`libView` 仍 `grid` |
| 2 | 菜单开着点页内卡片：菜单收了，**同时**跳到 `#/podcast/smartless` | 菜单外点击「只收菜单、吞掉这次点击」（app.js 2545-2550） | hash 与 `data-dock` 都不变，只收菜单 |
| 2b | 同上的吞点击只 `stopPropagation`：同一节点上的其它 document 委托（视图切换等）照样执行 | 同上 | 改 `stopImmediatePropagation()`；门禁用顶栏视图钮验「点了菜单外按钮，视图仍 grid」 |
| 3 | 菜单开着点胶囊 / 当前格：底栏 `tabs → compact`，菜单还悬着（悬在收起后的底栏上方） | 同 2 | 只收菜单，`data-dock` 保持 `tabs` |
| 4 | menus 开着按 Esc / 安卓返回：整页退掉（`#/library → #/home`） | 浮层优先关闭 | `closeTopOverlay()` 先查 `#mtCtMenu`，只收菜单、hash 不变 |
| 5 | 单集页封面 `clickable:false`（整块封面点了没反应） | `epScreen` 封面是 `data-route="podcast"` 入口 | `.mp-eph` 补 `data-open-podcast` + `role=button` + `tabindex`，点进 `#/podcast/...` |
| 6 | 胶囊菜单「睡眠定时 / 播放速度」冷启动在首页点：`{sheet:false}`，无 toast | `dockMenuAct` → `S.pcOpen` + `pcs` | `mtPcSheet` 去掉「必须存在 `#mtPlayerCover`」的前置，`{sheet:true,title:"睡眠定时"}` |
| 7 | 菜单「收藏这一集」只弹「收藏入口要先打开播放页」 | 直接翻转 `S.favEps[k]` | 直接 `toggleFavorite` 写库，`fav 0→1`、toast「已收藏这一集」，再点回落 |
| 8 | 菜单「分享」只把 `location.href` 塞剪贴板（在首页复制的是首页地址） | 开四行分享抽屉 | 走 `mtPcAction('share')`，`.mt-sht` 标题「分享」 |
| 9 | 菜单「清空最近搜索」写 `myt-recent-search`（真键是 `myt-search-recent`）：弹了「已清空」但搜索页行还在 | `S.recent = []` | 走 `mtClearRecentSearches()`：`[]`、`#mtSearchBody` 行 0、toast「最近搜索已清空」 |
| 10 | 播客组菜单标题写「播客」 | `title = '浏览'` | 「浏览」 |
| 11 | 胶囊菜单右侧没有当前值（睡眠 / 倍速恒空，收藏永远写「收藏」） | `dm-val`：关闭 / N 分钟、N×、取消收藏这一集 | 三项都按真实状态渲染（探针复验） |
| 12 | `aria-expanded` 全为 false（菜单开着也一样） | 每个 `data-dockkey` 都带 `aria-expanded` | 只在按住那颗上为 true，收起后全回 false |
| 13 | 点胶囊本体：只把焦点丢给桌面 `#play`（手机上不可见），`#/home` 不动 | `data-act="openPlayer"` | `#/player/<slug>/<ep>`、`player-open=true`；直播态进直播页 |
| 14 | 在听直播时胶囊菜单仍是「正在播放」六行（睡眠 / 倍速 / 收藏对伪 current 无意义） | `isLive()` 分支：标题「正在直播」+ 电台详情 / 排行榜 / 分享 | 标题「正在直播」、三行 `station,chart,share`；「分享」开抽屉；点胶囊进直播页 |
| 15 | 无当前单集时开分享抽屉抛 `TypeError: Cannot read properties of undefined (reading 'id')`（`mtPcCurrent() \|\| {}` 让空值检查失效） | — | `if (!cur) return null`，落「还没有可分享的内容」toast |

门禁：`check_mobile_ui` 全量 **409 通过 / 0 失败**（`dockpill` 组 58 条，本轮新增 36 条：
搜索圆钮保形态 / 菜单外点击吞掉 / 点胶囊与当前格只收菜单 / Esc 与 `__mtAndroidBack` 只收菜单 /
`.mp-eph` 进节目页 / 胶囊本体回播放页 / 胶囊菜单六行与真实值 / 睡眠浮层 / 收藏翻转与还原 /
aria 开合 / 清空最近搜索真清 / 直播态三行 + 分享 + 进直播页）；
`tests/test_mobile_shell_guards.py` **81 OK**（`CoverTintDockMenuBehaviorTests` 八条）；
`run_tests.sh` 55 Python + 8 Node；`check_layers` / `check_arch` / `check_theme_specificity` 全绿。

**注意（踩过的坑）**：菜单外点击必须用 `stopImmediatePropagation`——`stopPropagation` 只挡
别的节点，21 / 23 都挂在 document 上，同节点监听器照样跑（表格第 2b 行）。另外门禁里量
`window.state` 是无效的：`00-runtime` 没把 `state` 挂到 window，直播态要看
`body.live-stream` 与胶囊标题。

### 8.16 全站死键扫描：157 次真触摸，suspects 41 → 0（2026-12-13 深夜）

前一轮是「一屏一屏对原型」，这一轮换了个方向：不再拿原型猜，而是**把全站每个能点的东西都点一遍**，
用 12 项签名判断这次点击到底有没有引发变化。探针 `.tmp-audit/deadkey-sweep.mjs`：

- 19 条路由（home / library / discover / radio / me / settings / search / queue / stats /
  listening / downloads / bookmarks / notes / playlists / history / inbox / episode / podcast /
  player），种子走 `demo-state.json` + 本地 fixture 单集 + 门禁电台缓存；
- 每轮枚举可见可点元素（`button / a[href] / [role=button] / [tabindex]`），排除输入框、
  外链、`#mtCtMenu/.mt-sht/#mtPcSheet/#toast/#mtCtDock/footer.dock` 内部；
- 点前 `scrollIntoView`，`elementFromPoint` 校验没被遮挡，再发真触摸
  （`Input.dispatchTouchEvent`），比对 **12 项签名**：
  `hash / body.className / html dataset / 可见浮层集合 / toast / 滚动位置 / DOM 长度 /
  选中态集合 / audio 的 paused·t·src`；
- 点完按 Esc 收浮层、hash 变了就回路由，保证下一颗按钮从干净状态开始。

三轮收敛过程（每轮 3–5 分钟，157 次有效点击）：

| 轮次 | suspects | 原因 |
| --- | --- | --- |
| 首轮 | 41 | 横向滚动区里的 chip 没先滚进来（miss）、已选中 chip 点它本来就不该变、置灰键被当成死键 |
| 二轮 | 4 | 修掉滚动 / 选中态误报后剩下的真嫌疑 |
| 三轮 | **0** | 下面三处实修 + 两条口径修正 |

四条真问题（改前 → 改后，全部浏览器 375×834 真触摸取证）：

| # | 症状（改前实测） | 原因 | 改后实测 |
| --- | --- | --- | --- |
| 1 | 分享 / 睡眠 / 榜单 / 台详情 / 直播 / 笔记浮层开着按返回或 Esc：整页退掉，浮层还挂在 body 上（分享抽屉：`#/player/…` → `#/home`，`.mt-sht` 仍在） | 21 画的浮层都不在 17 的 `OVERLAY_IDS` 里，`closeTopOverlay()` 走完宿主那张表就退路由 | 新增 `mtCloseTopSheet()`（按原型 2640-2651 的顺序一次收一层），17 在宿主 id 之前调它；Esc 也改走 `closeTopOverlay()` |
| 2 | 发现页榜单卡「已订阅」点下去：无变化（suspects 里 `BUTTON.mp-btn "已订阅"`） | 10 层退订先弹 `window.confirm`，WebView 原生确认框阻塞渲染线程（与 `playPlaylist` 同坑） | 手机按 `dataset.ui` 分流：直接退订 + 「已取消订阅…撤销」toast；`myt-subs` 4 → 3、按钮文案 →「订阅」 |
| 3 | 下载页「刷新下载」点下去：无变化 | 只调了桌面的 `refreshOffline()`（异步读本机文件），没有任何反馈 | 读完再 `paintDownloadsMobile()` + toast「已刷新 · 本机有 N 集下载 / 还没有下载到本机的单集。」 |
| 4 | 电台页顶栏「＋（添加电台）」（非墙态）打开的是播客「添加订阅」抽屉 | `[data-mtadd]` 一律 `mtOpenAddFeed()`，没按路由分流 | `#/radio` → `mtRadioAddSheet()`（搜索 / 按城市 / 直播流 / OPML） |

两条口径修正（不是 bug，写进探针而不是改代码）：

- **置灰的键**（无在播单集时的「下载当前单集」）本来就该没反应，`disabled` 直接跳过；
- **拖动排序手柄** `.mp-qdrag` 只认手势，单击无动作是设计，跳过。

剩下的 2 条 `miss` 都是播客库列表行滚到 `y≈778/850` 时**正好压在迷你药丸下面**——
`elementFromPoint` 拿到的是药丸（原型 `.minibar` 本身就是 `bottom:96px` 浮在滚动区上），
不是死键；用户会先滚一下再点，与 8.14 那条「药丸穿透」是同一件事。

门禁：`check_mobile_ui` 新增 `backsheet` 组 27 条（分享抽屉 / 睡眠浮层 / 榜单浮层（Esc）/
笔记浮层 / 台详情两层叠放（返回一次收一层）/ 已订阅退订 / 刷新下载 toast，每条都断言
「浮层没了且 hash 没动」）；`tests/test_mobile_shell_guards.py` 新增
`MobileShellOverlayBackTests` 五条（17 的收口接线、21 每层都有 close 路径、手机不弹
confirm、电台「＋」落点、刷新有反馈 + 置灰口径）。

本轮收尾的全量数字：`check_mobile_ui` **434 通过 / 0 失败**（203 → 434 是这些轮次累加，
不是这一轮新增）；`--only=dockpill` 59、`--only=backsheet` 27；
`tests/test_mobile_shell_guards.py` **88 OK**；`run_tests.sh` 55 个 Python 文件 + 8 个
Node 契约测试全通过。另外 `tests/test_player.py` 那条「退订永远先确认」按新契约改成
`test_unsubscribe_asks_for_confirmation_on_desktop_only`（桌面两个入口仍确认，手机分支由
`ask` 放行），否则静态测试会把「手机不弹 confirm」的修复判成回归。

### 8.17 空态 / 错误态 / 极端情况：19 条路由逐条量（2026-12-14）

上一轮扫的是「画了控件没人接」，这一轮反过来：**没有数据、接口失败、数据形状不对时，
屏幕上还剩什么**。三条原则，全部用截图 + rect 取证：

1. 空态不能是死胡同：说明旁边要有能点的真出口（不是「去某页」而那一页根本没有入口）；
2. 错误态不能静默降级：接口挂了要能看见、给中文、给重试，不能换成假数据装作加载完了；
3. 极端输入不能把开发者的错误甩给用户：坏 `localStorage`、缺文件、渲染抛异常，
   界面上要留人话和下一步，堆栈进控制台。

探针 `.tmp-audit/empty-state-probe.mjs`（8882）：用 `Page.addScriptToEvaluateOnNewDocument`
把 `myt-subs / myt-progress / myt-favorites` 清空后逐路由（19 条）量所有 `.mp-empty*`
节点的 y / h / 文本 / 子按钮；错误场景单独跑 8 组（电台断网 → 重试 → 仍断网 → 成功桩恢复、
榜单接口失败、指向已删文件的本地单集）。

#### 11 处实修（改前 → 改后，全部浏览器 375×834 实测）

| # | 症状（改前实测） | 原因 | 改后实测 |
| --- | --- | --- | --- |
| 1 | 首页 / 播客库没订阅时只有一行 14px 灰字（y=116 h=46 w=375，**0 个按钮**）；「发现」在这套底栏里没有独立标签，看完这句话无处可去 | 空态是一句 `mp-empty` 文本 | `mtEmptySubsHTML()`：图标 + 标题「还没有订阅」+ 说明 + 两颗按钮（去发现页 / 添加订阅）；首页 y=116 h=305、播客库 y=110 h=305 |
| 2 | 统计 / 历史 / 下载 / 收藏 / 收件箱 / 队列 / 书签 7 个空态都只有说明，没有出口 | 同上，各自写了一句灰字 | 统一补 `.mp-empty-act`（h=42 的真按钮）：统计 → 播客库、历史 → 播客库、下载 → 播客库、收藏 → 播客库、收件箱 → 设置、队列 → 播客库、书签 → 模块开关（`data-mt-pane="modules"`） |
| 3 | 电台目录断网：先转 17s「正在拉电台目录…」，然后**静默**换成内置公共台；用户以为加载完了，也没有重试 | `store.error` 只有桌面 `#radioStatus` 读，手机壳一个字都不画 | 错误条（墙态绝对定位在胶囊上方）：y=660 h=54，文案「目录暂时连不上，先放内置公共台。」+「重试」56×34；点重试先 toast「正在重新连接电台目录…」，仍在断网时错误条会回来；成功桩恢复后 `status=""`、墙上有 305 格 |
| 4 | 电台错误文案拼 `err.message` → 「…：Failed to fetch / error sending request」 | 直接把异常写进 UI | 固定中文 + `console.warn('[radio] 目录加载失败', err)` 留证据 |
| 5 | 榜单接口失败：浮层里写「Apple 榜单：fetch failed」 | 原文拼接 | `chartErrorText()`：超时 / 网络连不上分别给人话，浮层里补「下面是本站按集数排的前八档」+ 重试 |
| 6 | 空闲时底栏胶囊没有在播单集：`cover-tint` 的 `display:block!important` 把空 `src` 画成碎图，标题还是上一集的 | `syncDockPill` 只清文字 | 空闲态用 1×1 透明 GIF + 标题「还没有在播的单集」/ 副标题「去播客库挑一集」 |
| 7 | 本地文件页每一行点了都没反应，只剩行尾 × 能删 | `const attrs = …` 算出来了，`return` 却写死 `'<div class="mp-row">'`，属性没落进 DOM | 拼进 DOM（`'<div class="mp-row" ' + attrs + '>'`），行可点、能起播 |
| 8 | `myt-notes` 是 `{}` 时点本地单集 → toast「这一集打不开：(app.notes \|\| []).filter is not a function」，文件本身没坏 | `loadLocalState` 直接 `readJSON(...) \|\| []`，`{}` 是真值；`new Set({})` 还会在启动时直接抛 | `asArr / asObj` 形状容错（数组/对象各自收敛，坏值退回空值、不静默写回） |
| 9 | 指向已删文件的单集：toast「音频加载失败（错误码 4），点击提示可重试。」 | 错误码是 `MEDIA_ERR_SRC_NOT_SUPPORTED`，用户看不出该重新导入还是再试 | 本地文件：「本机文件可能被移动或删除，重新导入后再试。」在线：「点这条提示再试一次。」错误码进 `console.warn` |
| 10 | 四处宿主渲染兜底把异常写到屏幕上：`host.textContent = 'ERR ' + err.message`（收听模式 / 收件箱 / 历史 / 收藏） | 调试期的兜底没换 | `mtPaintFailed()`：一句「这一页没画出来，重试一下。」+ 重试按钮，堆栈进控制台 |
| 11 | 电台非墙态点「谈话」分类没有结果，列表区写「还没有收藏的电台」——看起来像收藏丢了 | 列表空态硬编码了那句话，`emptyLabel` 只在墙态用 | 列表态也用 `emptyLabel`（收藏为空 / 分类无台 / 正在拉目录），三件事分开说 |

#### 最隐蔽的一处：绑定标记撞上选择器，整站点不动

第 3 条的重试委托要在捕获阶段截住（20 层的委托挂在 `#page-radio` 上），实现时把
`document.body.dataset.mtRadioRetry = '1'` 当「已绑定」标记——落成
`<body data-mt-radio-retry="1">`。而判断是否点中重试写的是
`event.target.closest('[data-mt-radio-retry]')`：`closest()` 从目标一路走到 `body`，
**任何一次点击都命中**，然后 `stopPropagation()` 把同一个事件掐掉。

表现极具迷惑性：首页空态的「去发现页」`elementFromPoint` 命中的确实是那颗
`<button class="btn primary" data-route="discover">`，捕获阶段的日志也到了 `document`，
但冒泡阶段的委托一个都没跑——hash 纹丝不动。`--only=empty` 单跑时它还是绿的，
只有全量跑到这一组（前面几组先把电台页开过一轮、绑定标记落到 body 上）才红。

改法：标记改名 `data-mtRadioRetryBound`（不再和任何选择器同名），并在
`test_mobile_shell_guards.py` 加一条静态守卫：`document.body.dataset.*` 的每个标记
都不许与代码里 `'[data-…]'` 选择器同名。

#### 门禁自己的两个坑（同一轮踩到并修掉）

1. **「零订阅首页」量到了新手卡**：首次启动 `myt-onboard-done` 不是 `1` 时，首页画的是
   三步引导卡（`renderHomeOnboard`），订阅空态 hero 根本不在 DOM。`--only=empty` 单跑
   之所以绿，是因为这台机器的 profile 里还留着上次的「不再提示」；全量换成新 profile
   就红，报出来的 `hero:false` 看起来像空态没画。修法：种空数据时一并
   `myt-onboard-done=1` / `myt-onboard-tour=0`（收尾按原值还原）——门禁量的前提是
   「已过引导的零订阅」，不是「第一次打开」。
2. **「重试有反馈」只读一次 toast 会偶发空串**：toast 会被同屏其他提示挤掉、进场也可能
   晚几十毫秒；而「错误条还在」并不能证明重试真的重拉了（它可能一直没消失）。改成两条
   独立断言：桩里数 `window.__mtRadioFetches` 前后次数（证明真的又发了一次目录请求）+
   toast 轮询 3 秒。

#### 门禁

`check_mobile_ui` 新增 `empty` / `radioerr` 两组 19 条：首页 / 播客库空态双出口且
**点了真的落地**（hash 变到 `#/discover`；「添加订阅」打开的是有输入框的真抽屉）、
统计 / 历史有出口、电台错误条可见可重试 + 断网仍报错 + 成功桩恢复；
`tests/test_mobile_shell_guards.py` 新增 `EmptyAndErrorStateTests`（空态双出口、统计/历史
出口、电台错误可见可重试、榜单中文、收藏文案指向真按钮、空闲胶囊无破图、本地行可播、
坏数据形状容错、音频失败文案可执行、渲染兜底无 `ERR`、电台列表空态分因、body 标记不撞
选择器）。

数字：`--only=empty` 19/19；`tests/test_mobile_shell_guards.py` **100 OK**；
全量 `check_mobile_ui` 见 8.18（同一轮收尾）。

### 8.18 坏数据 / 极端数据：把 localStorage 逐键写坏再逐页看（2026-12-14）

空态是「没有数据」，这一轮是「数据坏了」：手改、同步覆盖、老版本字段、别人写进来的
形状，都可能让一份 `localStorage` 不再是代码假设的那个类型。探针
`.tmp-audit/bad-data-probe.mjs`（8884 / CDP 9568）用 `Page.addScriptToEvaluateOnNewDocument`
在每次导航前重写一组键，逐路由读 `rowCount / text / 捕获异常`，结果落
`D:/tmp/ct/bad/probe.json`。10 组用例里真出问题的四类：

| 坏数据 | 用户看到什么 | 根因 |
| --- | --- | --- |
| `myt-subs` 写成对象 `{"smartless":true}` | 启动直接断：`(readJSON(...)\|\|[]).map is not a function`，整页退回空态，订阅全「丢」 | `06` 的 `loadLocalState` 直接 `.map` |
| `myt-subs` 里一条查不到的订阅 `[{"key":"no-such-show"}]` | 播客库画出 **305 张空白封面格**（大字「10」/NS），顶栏写「1 个订阅」 | `subs` 只按 key 映射，`externalShow` 对空记录照样铺墙 |
| `myt-progress` 写成数组 `[{"t":30,…},2]` | 历史页一行标题 `undefined`、「听到 00:00」的死条目；统计榜上没有节目名 | store `normalize` 对数组返回 `null`（=「判定无效，保留原样」），等于没收敛 |
| `myt-inbox` 写成 `5` | 收件箱 `rows.map is not a function`，两条未捕获异常 | `21` 在 `app.inbox` 为空时回落 `readJSON('myt-inbox',[])` 拿到数字 |
| 本地文件记录丢了 `localPath` | 点进去停在播放页 00:00，无 toast 无提示，像死键 | `playTarget` 只查 id 存在；`selectEpisode` 拿不到 `audioUrl` 就不设 `src`，也不会触发 `error` |

改法（都落在「数据入口收敛 + 渲染前守卫」两处，不在每个渲染点打补丁）：

1. `15-store`：`myt-progress` 升 **v3**——必须是对象表（数组 → `{}`），`t/d` 收敛成有限数字
   （`{"t":"abc"}` 不再算成「听到 00:00」）。注意 `normalize` 返回 `null` 的语义是「保留原样」，
   要清空必须返回 `{}`。`myt-subs` **不在这里升版本**：这层不知道目录，按「有没有 key」删会
   把只有 `feedUrl` 的老订阅一起丢掉（`tests/store-migrations.test.mjs` 钉着「迁移只删非对象条目」）。
2. `06`：`asArr(readJSON(SUBS_KEY,[]))` 兜形状；只有 `feedUrl` 的老记录用 `extSlug(feed)` 补出 key；
   `builtin` 以目录为权威（`!!builtin`），目录里已没有的降级成站外订阅；目录就绪后剔掉
   「查不到节目、又没有 feed」的记录（既不能刷新也不能播放）并 `saveSubs()` 落盘，
   让计数与列表同源。
3. `01`：`progressAll()` 的内存缓存也挡数组（15 层迁移只覆盖启动那一次）。
4. `21`：收件箱兜底只认数组（不再回落裸 `readJSON`）；历史页只画「对象记录且 `t/d` 有一个 > 0」
   的条目，标题缺字段时退回节目名，两样都没有就不画这行；统计页先过滤非对象记录，
   「听最多的节目」按 `key.split(':')[0]` 查显示名（原来会把 `smartless:ep1` 这种内部键印在榜上）。
5. `05`：本地单集没有 `localPath`/`url` 时再查一次离线副本，都没有就返回
   `local-removed`，文案改成「这个本地文件已经打不开了（可能被移动或删除）。重新导入后再试。」
6. `16`：手机点击层先 `playTarget(key, ep)`，`ok === false` 就不再 600ms 后推进播放页——
   10 层的委托已经给过 toast，别让用户进一个停在 00:00 的空播放器再被弹回来。

探针复跑 `flagged: (none)`：四类全部只剩空态 / 中文提示，捕获异常与未处理 rejection 归零。
门禁侧新增 `check_mobile_ui --only=bad` 五组场景（9 条断言：订阅是对象、查不到的订阅、进度是数组、
收件箱是数字、失效本地文件行可点且有提示且退回列表），每组都用
`Page.addScriptToEvaluateOnNewDocument` 种、`Page.removeScriptToEvaluateOnNewDocument` 收，
最后按原值还原六个键并 `Page.reload`；并顺手修了门禁自己的一个坑——
`badEmpty()` 原来固定去 `.mt-home-body` 里找空态，可 `#/history`、`#/inbox` 的空态在各自
宿主里，断言永远是 `hero:false`，现在按宿主选择器传入。静态守卫加
`BrokenStoredDataTests` 五条（v3 形状、`asArr`、`filter(rec => rec.key && (rec.builtin || rec.feed))`、
收件箱/统计守卫、本地无源不静默）。

数字：`--only=bad` 9/9、`--only=empty` 21/21、`--only=stats` 13/13；`tests/test_mobile_shell_guards.py`
**104 OK**；全量 `check_mobile_ui` **458 通过 / 0 失败**；`run_tests.sh` 55 Python + 8 Node 全通过。

#### 全量里偶发的一条：合成触摸被丢，不是 App 不响应

第一次全量跑到 `empty` 组时，「重试先给反馈」与「重试真的又拉了一次目录」两条红：
`fetchesBefore=fetchesAfter=2`、toast 空，但 `「重试」可命中` 刚才是绿的；单跑
`--only=radioerr` 必绿。电台目录失败时 `list` 里是公共台兜底，页面处于墙态，
重绘与挂墙都在这几毫秒里；`Input.dispatchTouchEvent` 合成的那一下偶尔落在换节点
的瞬间，浏览器不再合成 `click`——handler 根本没被调用，界面上自然什么都不动。

门禁侧加了取证而不是放宽断言：桩里挂一条捕获监听记 `window.__mtClicks`
（`{retry, tag, cls}`），先点一次；900ms 内没有 toast 再补点一次（3s 轮询）。
第二次全量里 `clicks` 只有一条 `{retry:true, tag:'BUTTON'}`、`fetches 2 → 4`，
一次就过——确认是合成触摸偶发丢失，不是 App 的问题。若哪天 `clicks` 记到按钮
而仍无 toast，那就是 handler 真没跑，按真 bug 查。


### 8.19 提示条（toast）：半屏宽度 / 点不动的「撤销」/ 失效的语义色（2026-12-15）

空态与错误态之后，最后一屏的反馈是 `#toast`。探针 `.tmp-audit/toast-probe.mjs`
（8768 / CDP 9336）和 `.tmp-audit/toast-tint-probe.mjs`（8772 / 9340，cover-tint 主题）
在 375×834 下逐项量，5 处实测缺陷：

| # | 实测 | 根因 |
| --- | --- | --- |
| 1 | 长文案 toast 宽 **187.5px**（正文区一半），3 行窄胶囊、`border-radius:999px` 变豆形、`text-align:start` | `.toast{left:50%}` + `transform:translate(-50%)`：收缩宽度只拿到半屏，`max-width:86vw` 形同虚设 |
| 2 | 动作按钮 `pointer-events:none`、合成触摸后回调 **0** 次、toast 仍 `on`；尺寸 26×18 裸文字、换到第二行 | 手机端 `.toast{pointer-events:none}`（盖住播放页芯片时点击要能穿透），`.toast-act` 没单独放开命中；且手机只挂 `player-mobile.css`（`player.html` 19-30 行 `desk.disabled=true`），`.toast-text/.toast-act` 在手机端**一条样式都没有** |
| 3 | `showToast(text,'warn')` 后 class 仍只有 `toast on`，`bg` 恒 `rgb(35,37,44)`；手动加 `.warn/.err` 才变 `rgb(138,90,0)` / `rgb(179,38,30)` | 第二参历史上是毫秒，全仓 **43 处**把 `'warn'` 当类型传；旧实现 `if (typeof ms !== 'number') ms = 6500` 把类型吞了 |
| 4 | 手机 toast `bottom:176px`（`--nav-h`88 + 88），播放页 619.8–658 **压住芯片行** 588.1–628.1 | 比原型 `bottom:96px` 高 80px；`box-shadow:none` |
| 5 | `showToast('')` 画出一条 32×20 的空胶囊 | 没判空文案（模型/接口偶尔 throw 空 message） |
| 6 | 进场 120ms 时 `visibility:hidden` 而 `opacity:.95` | `transition: visibility 0s linear var(--dur-1)` 在 `.toast.on` 没被覆盖，整段淡入被延迟隐藏吞掉 |

改法：

1. `01-theme-reader-shell.js` 的 `showToast(text, typeOrMs, action)`：字符串按
   `TOAST_MS = {ok:4000, warn:6500, err:8000}` 当语义色+时长，数字当毫秒；落
   `warn/err/has-act` class；空文案且无动作直接 `return`；换行（行高层数 > 1.5）补
   `multi`；`audioFail` 改 `showToast(msg, 12000, {label:'重试', run: retryCurrentAudio})`，
   文案从「点这条提示」改成「点「重试」」；`04` 插件宿主的 `toast(message,type)` 把
   `'warn'` 原样透传（不再 `5000`）。
2. `site/player-mobile.css` 第 2290 段重写 `.toast`：`left:20px;right:20px;
   bottom:calc(var(--nav-h)+var(--safe-b)+16px);width:fit-content;margin:0 auto;
   text-align:center;box-shadow:0 8px 24px rgba(16,14,10,.22);pointer-events:none`；
   补 `.toast-text{overflow-wrap:anywhere}`、`.toast.multi{border-radius:18px;text-align:left}`、
   `.toast.has-act`、`.toast-act{min-height:30px;pointer-events:auto;touch-action:manipulation}`
   + `::before{inset:-7px -4px}`（命中区 ≈44px）；第 7161 段动效改 `translateY`，
   `.toast.on` 覆盖 `visibility 0s`（进场立刻可见、退场仍延迟隐藏）。
3. `site/player.css` 桌面 `.toast` 同步改 `left/right:16px + margin:0 auto`（数值，不改选择器）。
4. cover-tint 展开态底栏比收起态高 58px（实测收起 743–812、展开 677–812）：`#toast`
   在 `#shellMount` 下、和 `#app` 平级，**选不到 `.dock` 的兄弟**（`#mtCtDock` 在 `#app` 里），
   由 `23-cover-tint.js` 的 `syncDock()/teardownDock()` 写 `<html data-ct-dock>`，
   `themes/cover-tint.css` 加 `html[data-theme][data-ui="mobile"][data-ct-dock="tabs"] .toast
   { bottom: calc(var(--nav-h) + var(--safe-b) + 80px) }`。

改后实测（同探针）：

| 项 | 改前 | 改后 |
| --- | --- | --- |
| 长文案 | 187.5px / 3 行 / 999 胶囊 | **335px**（20–355）/ 2 行 / `18px` + 左对齐 / 文本 299px |
| 动作按钮 | 26×18、`pe:none`、点击 0 次 | **50×30**、`pe:auto`、触控命中 → 回调 1 次、toast 收起 |
| 短文案位置（news） | bottom 176 → 619.8–658（压芯片） | bottom 104 → **691.2–730**，底栏 746 上方 16px |
| cover-tint 收起 | — | 胶囊 743–812，toast 730（13px 间隙） |
| cover-tint 展开 | toast 691–730 压在胶囊 677–746 上 | bottom 168 → toast **627.2–666**，胶囊 677 上方 11px |
| `warn` / `err` | class 不进、bg 不变 | `rgb(138,90,0)` / `rgb(179,38,30)`（= `--danger`） |
| `showToast('')` | 36×20 空胶囊 | `on=false`、`visibility:hidden` |
| 进场 120ms | `vis:hidden, opacity .946` | `vis:visible, opacity .947` |

门禁：`check_mobile_ui.mjs` 新增 `--only=toast` 组 12 条断言（短胶囊、位置、容器不吃点击、
长文案满宽、multi、warn/err 真变色、动作按钮尺寸/命中/回调/收起、空文案不弹、播放页不压
播放键与芯片）；`backsheet` 组补 3 条真流程断言（退订 → 点「撤销」→ `myt-subs` 回到 1 条、
toast 报「已恢复订阅」）。静态守卫 `ToastPresentationTests` 6 条并更新
`test_audio_failure_copy_is_actionable`（文案改为「点「重试」再试一次」+ 带 `label:'重试'`）。

数字：`--only=toast` 15/15、`--only=backsheet` 30/30；全量 `check_mobile_ui` **473 通过 / 0 失败**；
`tests/test_mobile_shell_guards.py` **109 OK**；`run_tests.sh` 55 Python + 8 Node 全通过；
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。


### 8.20 自主审计一轮：无图迷你条封面 / 强调色 AA / 搜索框命名 / 小控件命中区（2026-12-16）

提示条之后用一次性探针 `.tmp-audit/ux-quality-probe.mjs`（CDP 9343 / 静态服务 8775）
扫了 20 条手机路由 × 375×834 与 320×568：两档宽度都无横向溢出、无出框、无「可点但无可读
名称」的控件；但扫出四类可证的细节缺口：

| # | 实测（改前） | 根因 |
| --- | --- | --- |
| 1 | `#miniCover` 无封面图（`local-files` 这类本地/站外单集）是白字首字母 `S` 压在 `rgb(242,240,234)` 灰底上，对比 **1.14:1**；所有有 `state.current` 的页面都受影响 | `09-player-integration.js` 的 `syncMini` 只写 `img + span`，底留 `.mini-cover{background:var(--surface-3)}`；列表封面走 `coverGrad` 渐变，迷你条没有 |
| 2 | `--accent:#d9442b`：白字压它 **4.36:1**、它压 `--bg #fbfaf7` **4.18:1**；6 个强调文字类（`.mp-qclear/.mp-qnow-kicker/.mp-podmore/.mp-epbadges/.mp-link/.mp-fav-star`）硬编码 `#D9442B` 压浅底同为 4.18:1，全部低于 AA 4.5 | 主题注释还写着原型 `accent D9442B`；`.mp-epbtn.play` 已经单独压深到 `#cf3c24`，其余没跟；`COVER_GRADS[5]` 亮端 `#9a8240` 上白字首字母只有 3.72:1 |
| 3 | 4 个搜索框（`#mtDiscQ/#mtLibQ/#mtSearchQ/#mtSetQ`）`aria-label` 全空，只有 `placeholder` | 模板里没写可读名称；placeholder 一输入就消失，读屏与无障碍审计读不到名字 |
| 4 | 小控件视觉尺寸不足 44：`.mp-newchip` 26.7×23.3、`.ms-back` 36×44、`.ms-cancel` 30×39.3、`.st-day` 36.7×119（七列周图）、`.mp-live-btn` 36 高；其中前四都不在第 50 节命中区补丁名单里 | 50 节 `:is(...)` 白名单漏了后来新增的控件 |

改法（不改变视觉尺寸 / DOM 结构，只补底、收色、补名称与透明命中区）：

1. `09-player-integration.js` `syncMini()`：无图时 `miniCover.setAttribute('style', coverGrad(show.key || slug || name || title))`，
   有图清空内联 style；`site/player-mobile.css` `.mini-cover` 兜底改深色渐变
   `linear-gradient(145deg,#2b3347,#141a2b)`；`06` 的 `COVER_GRADS[5]` 亮端 `#9a8240 → #7d6832`。
2. `player-mobile.css` 根令牌 `--primary/--accent: #cf3c24`（白字 4.86:1 / 压 `--bg` 4.65:1）；
   白字实心钮（`.mp-live-btn` / `.mt-pc-play` / `.mp-epbtn.play`）统一 `background:var(--accent);color:var(--on-primary,#fff)`；
   6 个强调文字类统一 `color:var(--accent-ink)`（6.62:1，压 `--accent-container` 5.8:1）。
3. `21-mobile-shell.js` 四个 `<input>` 各加与 placeholder 同文的 `aria-label`。
4. 50 节 `:is(...)` 位置规则与 `::after` 44×44 补丁并入 `.mp-newchip, .ms-back, .ms-cancel, .st-day, .mp-live-btn`。

改后实测（门禁 `--only=ux` 与探针）：

| 项 | 改前 | 改后 |
| --- | --- | --- |
| 无图迷你条封面 | `bgImage:none`、灰底、白字 1.14:1 | `linear-gradient(145deg, rgb(15,26,32), rgb(63,122,138))`，最差端点 4.81:1；`44×44`、白字 `rgb(255,255,255)` |
| `--accent` | `#d9442b` 白字 4.36 / 压 bg 4.18 | `#cf3c24` 白字 **4.86** / 压 bg **4.65** |
| 强调文字 6 类 | `rgb(217,68,43)` 4.18:1 | `rgb(165,48,28)` **6.62:1** |
| 搜索框可读名称 | 4/4 空 | 4/4 有 `aria-label`（与 placeholder 同文） |
| 小控件命中区 | `.mp-newchip/ms-back/ms-cancel/st-day/mp-live-btn` `::after` 不存在（`content:none,w:0`） | 5 个 `position:relative` + `::after` **44×44**；搜索页返回/取消视觉外 2px 处 `elementFromPoint` 命中按钮 |

门禁：`check_mobile_ui.mjs` 新增 `--only=ux` 组 8 条（无图迷你条渐变+对比 ≥4.5、强调令牌两项、
6 个强调文字类 ≥4.5、四搜索框命名、返回/取消外扩命中、5 个小控件 `::after` ≥44）；
`tests/test_mobile_shell_guards.py` 新增 `UxQualityGuardTests` 5 条（迷你条不再用灰底 + syncMini
必须用 `coverGrad`；强调令牌与文字不得退回 4.5 以下；8 组 `COVER_GRADS` 白字均 ≥4.5；
四输入必须有 `aria-label`；小控件必须在 50 节名单里）。

数字：`--only=ux` 11/11；全量 `check_mobile_ui` **481 通过 / 0 失败**；
`tests/test_mobile_shell_guards.py` **114 OK**；`run_tests.sh` 55 Python + 8 Node 全通过；
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。截图：
`D:/tmp/audit-next/after-discover.png`、`after-library.png`（预览，未出 APK）。

### 8.21 全主题对比度：令牌桥漏 `--variant` / 角标白字压浅强调色 / 播放页写死浅底（2026-12-16）

字号与对比度这一轮不再只看 news（基线），而是把「手机端真正注入的那一层」逐主题量了一遍：
`.tmp-audit/theme-sweep-probe.mjs`（静态 8776 / CDP 9344，10 主题 × 8 路由 × 375×834，
`--scheme=dark` 可切系统深色）。要点是主题包在手机上只注入
`mobileTokenBridge(包 CSS)` + （mobileOnly 包吃整包，其余吃 `<slug>-mobile.css`），
所以桌面 CSS 里的令牌看不出来问题。**80 次扫描全部低对比 0、无横向溢出、无未捕获异常**。

四类可证的问题：

| # | 实测（改前） | 根因 |
| --- | --- | --- |
| 1 | 暗色包的三级文字整片落回基线灰 `rgb(111,108,103)`：liquid-glass 压底 **3.79** / 压卡片 3.55 → 3.23；mono-tech 3.81、surveillance 3.73、folia-poster 3.85、glass2 3.87。统计页单主题 **17 条**、设置页 **11 条**、单集页 3 条（`.st-tile>span` / `.mp-sec-hint` / `.mp-setval` / `.mp-epsub` / `.mp-chap-name` / `.st-day>small`）| `13-theme.js` 的 `mobileTokenBridge()` 只桥 `--bg/--ink/--muted/--accent/--line`，**没映射 `--variant`**；包自己的 `--dim/--meta` 在手机上根本没注入 |
| 2 | 底栏未读角标（`.nav-badge`）白字压浅强调色：liquid-glass **1.44**、mono-tech **1.18**、folia-poster 3.09、surveillance 3.55 | 规则写 `color: var(--on-accent, #fff)`，十个包里只有 glass-record 给 `--on-accent`，其余全落白字 |
| 3 | 暗色包下手机播放页整页白底白字：`#mtPcTitle` liquid-glass **1.06**、mono-tech 1.17、folia-poster 1.05；skip 键 1.94 / 1.03 / 2.7 | `.mt-pcover { background: #FBFAF7 }` 写死浅底 |
| 4 | glass2 自身令牌偏浅：`--muted #5b6a85` 压 `#e9eef7` **4.49**、压 surface-1 4.17、压 chips 3.87；`--accent #3356ff` 压 16% 自身容器 **3.71**。celadon 播放页（body 上另起深色 M3）语义令牌没跟着重解：`--on-surface` 1.09、chip 2.8、`--variant` 3.57，12 条 | 桥只在 html 上解一次 `var()`；celadon 只重定义了 `--m3-*` 与 `--bg/--ink/--accent` |

改法：

1. `src/player-js/13-theme.js` `mobileTokenBridge()`：加 `contrast()/ensure()`，
   按「桥自己产出的 bg + surface-1/2/3 里最差的那层」二分混到 `--ink` 方向——
   `--on-surface-variant` 目标 5.4、`--variant` 目标 4.8（来源 `--variant → --dim → --muted`）、
   `--accent-ink` 目标 4.8（同时检查 `--bg` 与 `--accent-container`，不再直接等于 `--accent`）。
   解析不出来的值（`var(--m3-xxx)`）返回 null、原样交给包，不动 celadon。
2. `site/player-mobile.css`：`.mt-pcover` 底色 `#FBFAF7 → var(--bg)`；`.nav-badge`
   颜色 `var(--on-accent,#fff) → var(--on-primary, var(--on-accent, #fff))`；
   10–10.5px 的三处收尾（角标 10→11、`.me-grid b` 10.5→11、七日柱星期 10→11）。
3. `themes/glass-record.css`：包内 22 处手写半透明白字抬到 0.5（`--variant 0.44→0.5`、
   `--dim/--meta→0.5`；`.mp-setchev/.mp-epmore` 是图标，抬到 0.4 = 3.73:1 足够）。
4. `themes/celadon.css`：M3 角色 → 语义令牌的映射补到 `--on-surface/--on-surface-variant/
   --variant/--surface-1..3/--line-strong/--on-primary/--accent-container`，并在
   `body.player-open` 里同一层再解一遍（自定义属性只在声明它的元素上解析）。

改后实测（同探针 + `--only=themes` 门禁）：

| 项 | 改前 | 改后 |
| --- | --- | --- |
| 10 主题 × 8 路由低对比条目 | 暗色包 stats 17 / settings 11 / episode 3；celadon player 12 | **全部 0**（系统深色方案下再扫一遍也是 0） |
| `--variant`（压 bg / 压 surface-3） | 3.23–3.85 / 3.0 左右 | **5.01–20.23 / 4.56–8.18**（glass-record 4.56、liquid-glass 4.82） |
| `--on-surface-variant` 压 surface-3 | 3.79（glass2 4.17） | **5.39–8.18** |
| `--accent-ink` 压 `--accent-container` | glass2 **3.71** | **4.85**（其余 5.04–13.56） |
| `--on-primary` 压 `--accent` | 1.66（celadon player）/ 1:1（glass-record 角标） | **4.61–21** |
| 底栏未读角标 | 1.18 / 1.44 / 3.09 / 3.55 | **4.61（glass2）– 21（glass-record）**，字号 10→11 |
| 播放页标题压页面底 | 1.05–1.17 | **13.62–20.23**；`.mt-pcover` 底色 = 该页自己的 `--bg` |
| celadon 播放页 | 标题 1.09、chip 2.8、`--variant` 3.57 | 标题 **14.41**、`--variant` **11.02**、低对比 0 |
| 手机壳最小字号 | 角标 10 / `.me-grid b` 10.5 / 七日柱 10 / glass-record 底栏标签 10 | **全部 ≥11**（底栏 em = 原型 `design.css` 的 `.nav button` 11px；glass-record 包内 10px 覆写也抬到 11；cover-tint 的 9–10px 是原型 `screens.css` 的 `max(9px, 9px*--wz)`，保留） |

门禁：`check_mobile_ui.mjs` 新增 `--only=themes` 组 16 条（5 套代表性包：liquid-glass 暗色漏桥、
glass2 浅色弱对比、mono-tech 荧光强调、celadon 播放页独立深色、glass-record mobileOnly 手写 alpha；
每套断言令牌五对 ≥4.5 + 角标白字 ≥4.5 且 ≥11px（两位数不裁切）+ 播放页底色 = `--bg` 且标题 ≥4.5；
末尾再量一次 11px 小字的行盒：宫格计数 / 现造的七日柱星期 / 底栏标签 `scrollWidth ≤ clientWidth`
且整页无横向溢出）；
`tests/test_mobile_shell_guards.py` 新增 `ThemeContrastBridgeTests` 9 条（桥必须产出 `--variant`
且不得原样透传、`--accent-ink` 不得等于 `--accent`、`.mt-pcover` 不许写死浅底、`.nav-badge`
必须走 `--on-primary`、四个小字号选择器 ≥11px、glass-record 文字 alpha ≥0.4 且 `--variant` ≥0.5、
celadon 播放页必须重解语义令牌、主题包不许把底栏标签缩回 10px）。

数字：`--only=themes` 19/19（16 条断言 + 形态前置与异常兜底）；全量 `check_mobile_ui`
**497 通过 / 0 失败**；`tests/test_mobile_shell_guards.py` **123 OK**；`run_tests.sh` 55 Python + 8 Node 全通过；
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。

### 8.22 海报墙主题的手机首页：整份 cssMobile 一条都不命中（2026-12-16）

`themes/folia-poster-mobile.css` 原来只覆盖 `#homeRecommended` / `.dock` / `.detail-hero` 这些
**桌面选择器**。手机上 `site/player.css` 整份被禁用、桌面首页整块被宿主藏掉，实测
`#homeRecommended` 375×0、`.dock` / `.detail-hero` 在手机壳 DOM 里根本不存在——
这档主题在手机上等于「通用 mp-* 首页 + 深色令牌」，跟桌面那面海报墙毫无关系。

于是 21 层自己画一版真的手机海报墙（`paintPosterHome` + `themes/folia-poster-mobile.css` 第 60 节），
数据仍取 `app.builtinShows`（和桌面同源，按 slug 排序），不复用桌面 `.pod-card`：

| 元素 | 实现 |
| --- | --- |
| 报头 | `.mt-tb-big` 改 `column-reverse` 把日期提到标题上方，标题 34px；滚过 48px 收成大标题 0 高（`data-mt-poster-tight`），省 65px |
| 继续收听 hero | 整块 `data-resume`（委托进播放页）+ 84×84 封面 + 进度条 20% + 独立播放键；模糊封面铺底只留色彩 |
| 瓦片墙 | 2 列出血（187 + 2 + 187 = 375），`gap 2px`，比例 1:1；每 7 张的第 3 张 16:9 宽幅（落在行首） |
| 瓦片信息 | 编号 01–14（等宽 + 薄暗底，宽幅顶上是白图也不消失）、未读角标、名字 + 「N 集未读 / 刚刚更新」 |
| 正在播放 | `::before` z4 的 inset 描边 + 「正在播放」标签只切 `visibility`（不顶动名字） |
| 脚注 | 本周收听 / 连续收听 / 待听新单集，至少两格（本周 0 写「— · 本周还没收听」） |
| 反馈 | 整块按钮 `:active` 压暗缩、`prefers-reduced-motion` 退化；点瓦片进 `#/podcast/<slug>`，点 hero 进播放页 |

实测（`--only=poster`，375×834）：`cols 2 / gap 2px / first 0–187 / second 189–375 / wide 375×211`、
`tiles 14 / wide 2`、每行宽度合计 374–375（无空洞）、`hero 84×84` + bar 20%、报头 125px →
滚过一屏收成 66px、`overflowX false`、运行期异常 0。

三处踩过的坑（都已进 AGENTS.md）：`#mtHomeHead` 在 `#page-home` **之外**（`:has(墙)` 命不中，
标记要打在 head 元素上）；宽幅 `span 2` 落到第二格会把左边顶成一块空黑（改 `i % 7 === 2` 只放行首）；
描边写 `outline` / 外层 `box-shadow` 会被 `::after` 暗纱与高 z-index 子节点盖掉（挪进 `::before{z4}`）。

门禁：`check_mobile_ui.mjs` 新增 `--only=poster` 组 16 条（主题命中且通用分区为 0、两列出血无横向溢出、
宽幅数与比例、每行铺满无空洞、编号连续、报头 34px、hero 结构与进度、未读角标、脚注至少两格、
正在播放描边层级与标签切换、点瓦片 / 点 hero 的落点、返回后墙还在、滚过一屏报头收起、
换主题后墙与两处标记一起摘掉、运行期无异常）；
`tests/test_mobile_shell_guards.py` 新增 `PosterHomeMobileTests` 10 条（主题判定只读 dataset、
墙让位给首跑三步卡、周统计只算一份两处共用、瓦片必须是 `<button>` + `coverHTML`、
宽幅只在行首、`data-mt-poster` 有摘除分支、`myt:theme-change` 要重画、空目录要有出口、
压字暗纱 / 编号薄底 / 描边 z4 / 模糊底隐藏首字母、规则必须挂在手机主题作用域下）。

数字：`--only=poster` **20 通过 / 0 失败**；全量 `check_mobile_ui` **514 通过 / 0 失败**；
`tests/test_mobile_shell_guards.py` **133 OK**；`run_tests.sh` 55 Python + 8 Node 全通过；
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。截图（`preview_mobile` 与探针，未出 APK）：
`D:/tmp/audit-next/poster/real-folia-poster.png`、`real-folia-poster-full.png`、`crop-hero3.png`、`crop-play4.png`、`crop-wide.png`。

### 8.23 设计师评审后的海报墙打磨（2026-12-16）

第八轮把墙画出来之后，以设计师视角按 7 个维度逐张裁图评审（截图 + 实测 + CSS 计算），这一轮
只改评审里能数值化的问题，**不动** 2px 缝 + 出血、1:1 瓦片、宽幅每 7 张一张且落行首、34px 报头、
hero 84 封面与暗纱、编号薄底、描边 z4 / `visibility` 标签、11px 字号下限：

| 问题（改前实测） | 改法（落点） | 改后实测 |
| --- | --- | --- |
| 双行名首行在 66% 处暗纱 α≈0.38 → 白封面最坏 2.7:1；宽幅 22px 名 α≈0.30 → 2.1:1 | `.mp-pt-tile::after` 改 `0@34% → .28@52% → .58@62% → .78@76% → .88@100%`；宽幅 `0@28 → .26@46 → .6@60 → .78@76 → .9@100` | 66% 处 α **0.637**、宽幅 61.5% 处 α **0.617**（白封面最坏 **≈6:1**）；上半张 <34% 不压色 |
| 10 张有图封面里 8 张自带大号台名，再压 15px/800 名字「台名压台名」 | 有封面瓦片压字降成界面标签：13px/700 + meta 上方 1px `rgba(255,255,255,.22)` 细线；无封面瓦片走 `.is-fallback` 书封式（藏水印首字母/同心圆，强调细线 24×2 + 类别小字 + 18px/800 台名） | 非 fallback 瓦片 `font-size 13px / weight 700 / meta border-top 1px`；fallback 水印 `display:none` |
| 「1 个月前更新」在 14 格出现 8 次；未读既画角标又在 meta 写「N 集未读」 | `mtPosterRecent()` 只给 14 天内更新写「刚刚更新 / N 天前更新」；过期退到类别（无图且有集数写「N 集」）；meta 不再碰 unread（未读只留角标与 aria-label） | 14 格 meta 全是类别（历史/新闻/科技…），0 个「集未读」、0 个「个月前更新」 |
| 编号 01–14 实际是 slug 字母序，读起来像名次却无语义 | `paintPosterHome()` 按 `mtPosterLatestAt()` 降序（同日 slug 兜底），瓦片带 `data-latest` 给门禁验序 | 01 = The Rest Is History（最新更新），14 = Programming Throwdown（最老），时间戳单调不增 |
| 宽幅名 22px 比主行动 hero 标题 20px 还大；宽幅 16:9 居中裁掉 44% 高度（只剩一截头顶） | hero 标题 20→22px；宽幅名 22→18px；宽幅方图 `object-position: 50% 26%` | `hero 22px > wide 18px`；`wideImgPos = 50% 26%` |
| 首屏强调红出现约 8 处（眉标 / hero 进度条 / 播放键 / 4 角标 / 底栏角标） | 报头眉标改 `var(--variant)`、hero 眉标改 `rgba(255,255,255,.8)`、hero 进度条改 `rgba(255,255,255,.86)`；红只留播放键 + 角标（+ 正在播脉冲点） | `heroBarBg = rgba(255,255,255,.86)`、`heroKickerColor = rgba(255,255,255,.8)` |
| 瓦片缺收听进度：只有 hero 看得出哪档听到一半 | `mtPosterProgressByShow()` 按 show 取最近一条 `0<t<d` 进度（≥1% 才出），瓦片底边 `.mp-pt-prog` 2px 轨道 + 填充；写完进 aria-label | 种 SmartLess 2/10 → `prog 2px / width 20%`，已听完不标 |
| 脚注是两张 14px 圆角灰卡 + 20px「—」，和 0 圆角方砖不是一套语汇 | `.mp-pt-foot` 改细线分栏平铺（`border-top` + 格间 `border-left`，0 圆角、透明底、等宽 `var(--mono)` 数字，左右 20px 页边）；0 分钟改「0 分钟」 | `footStyle radius 0px / bg transparent / font ui-monospace`；脚注两格「0 分钟 本周还没收听 / 4 条未听新单集」 |

门禁：`check_mobile_ui.mjs --only=poster` 增 7 条（暗纱 α≥0.55 双点、标签 13px/700 + 细线且 meta 无重复、
按最新更新排序、hero/宽幅层级 + 26% 裁切、红色收敛、2px 进度线 20%、脚注平铺且无「—」），共 22 条断言；
`tests/test_mobile_shell_guards.py` 的 `PosterHomeMobileTests` 增 5 条（同样五组静态约定）。

数字：`--only=poster` **27 通过 / 0 失败**；全量 `check_mobile_ui` 在后台跑到 387 条全绿后被环境时限截断，余下组各自单跑全绿
（backsheet 30 / toast 15 / bad 9 / ux 11 / themes 19 / poster 27，均为 0 失败；合并去重即 521 条）；
`tests/test_mobile_shell_guards.py` **138 OK**；`run_tests.sh` 55 Python + 8 Node 全通过；
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。新截图：
`D:/tmp/audit-next/poster/real-folia-poster.png`、`insp9-bottom.png`、`insp9-mid.png`。

### 8.24 自查：书封兜底不能只认 `!show.artwork`（2026-12-17）

第九轮把「无封面瓦片」做成 `.is-fallback` 书封式，但真实目录 `site/catalog.json` 里 **14 档全都有 `artwork`**，
所以 `.is-fallback` 正常情况下一次都不命中；截图里看到的「渐变 + 水印首字母」其实是 CDN 图加载失败/离线，
用户看到的是墙上一片没加载出来的空洞，P0 实际没解决。

第一版修法是「宿主捕获监听 img 的 `error`/`load`」，门禁合成事件绿了，但用 CDP `Network.setBlockedURLs`
把 9 个封面 host 全拦掉（真实离线）一量只有 **6/14** 格切成书封，另外 **8/14** 还是空渐变：

| 目录里封面 host | `smallArtwork` | `coverFallbackAllowed` | 失败时 04 层行为 |
| --- | --- | --- | --- |
| simplecastcdn / imgix / mzstatic | 能改小图（`data-small=1`） | true | 先换上原图重试；原图也失败才 `img.remove()` |
| buzzsprout / pippa / castfire / omnycontent / podbean / 自托管… | 改不了（`data-small=0`） | false（px 360 < 400） | 第一次 error 直接 `img.remove()` |

`error` 在 document 捕获阶段由 04 层先处理、把 `img` 从 DOM 摘掉；21 层挂在宿主上的监听随后才跑，
此时 `img.closest('.mp-pt-tile')` 已是 `null`，兜底不生效。6 个命中的只是「小图失败、原图也被拦」那一类
（第一次 error 已标上 fallback，第二次被移除也无所谓）。

最终改法：

- **04 层让出时机**：`coverOnError` 在准备 `img.remove()` 前问 `window.__mtCoverGiveUp(img)`；
  宿主接管（返回 `true`）就保留 `img` 交给 CSS 藏掉，否则按原样摘除。非海报墙永远返回 `false`，行为不变。
- `21` 层 `mtPosterWatchCovers(host)` 注册 `__mtCoverGiveUp`：此时 `img` 仍在 DOM，能 `closest` 到瓦片，
  调 `mtPosterSetFallback(tile, true)` → `.is-fallback` + `data-mt-art-fallback="1"`；`load` 捕获监听负责恢复后切回标签。
  `paintPosterHome()` 末尾补扫 `img.complete && !img.naturalWidth` 的缓存失败。
- 类别小字 `.mp-pt-cat` **始终渲染**：有封面时 CSS 默认 `display: none`，`.is-fallback` 才 `display: block`；
  `.is-fallback .mp-pt-art img { display: none }` 藏掉裂图；台名从 13px/700 标签升回 18px/800 书封标题。
- 退成书封后类别小字已在标题上方，而「有封面瓦片」的 meta 本来就只是类别 → 会重复「历史 / 名 / 历史」；
  `mtPosterSetFallback()` 在 `cat.textContent === meta.textContent` 时写 `data-mt-meta-dup="1"`，
  CSS `.is-fallback[data-mt-meta-dup="1"] .mp-pt-meta { display: none }`，恢复时清标记（带「N 集」/具体更新时间的 meta 不受影响）。

实测（`.tmp-audit/poster-offline.mjs` 拦掉全部封面 host；`.tmp-audit/poster-broken.mjs` 合成两下 error）：

| 场景 | fallbacks / tiles | cat 显示 | 台名 | img |
| --- | --- | --- | --- | --- |
| 改前，CDN 全拦 | **6 / 14**（8 格空渐变 + 水印） | 6 | 命中格 18px/800 | 失败即被 04 摘掉 |
| 改后，CDN 全拦 | **14 / 14** | 14（block） | 18px / 800 | 保留（none） |
| 合成 error×2 后 | true，flag=1 | block（历史/新闻） | 18px / 800 | none，水印 none，重复 meta 隐藏 |
| 再合成 load 后 | false | none | 13px / 700 | block，重复标记已清 |

门禁：`check_mobile_ui.mjs --only=poster` 增 1 条（error×2 → 书封式、load → 切回标签，含重复 meta 藏显）；
`tests/test_mobile_shell_guards.py` 的 `PosterHomeMobileTests` 增 1 条静态守卫（04 先问 `__mtCoverGiveUp`
再 `remove()` / 21 注册回调并 `return true` / 始终渲染类别 / 默认隐藏 / 坏图隐藏 / 重复类别标记与清理）。
数字：`--only=poster` **28 通过 / 0 失败**；`test_mobile_shell_guards.py` **139 OK**；
`run_tests.sh` 55 Python + 8 Node 全通过；`check_layers` / `check_arch` / `check_theme_specificity` 全绿。
截图：`D:/tmp/audit-next/poster-offline/offline-before.png`（03 格空渐变）→ `offline-after.png`（14 格全为书封），
`D:/tmp/audit-next/poster-broken/broken3.png`。
