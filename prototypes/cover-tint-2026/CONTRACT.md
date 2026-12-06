# 封面染色原型 · 移植契约

> 这份文件是「原型 → 应用」的接口。原型里每个可点元素都在这里有一行：
> **挂点是什么、点了改哪个状态、跳哪页**。没接通的写 `data-stub` 并说明「不实现」，
> 不留「能按但没动作」的按钮。
>
> 关键前提（决定了为什么契约长这样）：**手机端页面的 DOM 由 `21-mobile-shell.js`
> 运行时生成**，主题只能改 CSS（`themes/*.json` 的 `cssMobile`）+ 5 个骨架 region。
> 所以可移植面是 **CSS 选择器 + data-\* 挂点**，不是 HTML 结构。
> 原型因此全部镜像真实类名（`mp-*` / `mt-*` / `st-*` / `ms-*` / `msheet-*` / `me-*`）。

## 1. 真实类名对照（原型用的都是这些）

| 原型用的类 | 真实出处 | 说明 |
|---|---|---|
| `mp-sec` / `mp-head` / `mp-rows` / `mp-row` / `mp-row-main` / `mp-row-t` / `mp-row-s` / `mp-rowsep` | `21-mobile-shell.js` | 区块与列表行 |
| `mp-pgrid` / `mp-pcell` / `mp-cell-wrap` / `mp-cell-badge` / `mp-pname` / `mp-pmeta` | 播客库网格 | 未读角标在 `mp-cell-badge` |
| `mp-hero` / `mp-hero-top` / `mp-hero-txt` / `mp-hero-show` / `mp-hero-title` / `mp-hero-prog` / `mp-hero-act` | 首页继续收听 | `mp-prog > i` 是进度 |
| `mp-qcard` / `mp-q-t` / `mp-q-m` | 首页接下来播放 | 横滑卡 |
| `mp-week` / `mp-week-nums` / `mp-week-big` / `mp-week-sub` / `mp-week-bars` | 首页本周收听 | 7 根柱 |
| `mp-rec` / `mp-rec-top` / `mp-rec-txt` / `mp-rec-t` / `mp-rec-s` / `mp-rec-d` / `mp-rec-foot` | 首页为你推荐 | |
| `mp-onboard` / `mp-steps` / `mp-step` / `mp-step-n` / `mp-step-t` | 首页空态三步引导 | |
| `mp-chart` / `mp-chart-hit` / `mp-rank` / `mp-chart-name` / `mp-chart-host` / `mp-chart-sub` | 发现排行榜 | 名次压在封面左下 |
| `mp-collect` / `mp-collect-h` / `mp-collect-t` / `mp-collect-s` / `mp-collect-b` / `mp-collect-row` / `mp-collect-cell` | 发现精选合集 | |
| `mp-live` / `mp-live-main` / `mp-live-logo` / `mp-live-text` / `mp-live-kicker` / `mp-live-sub` / `mp-live-bar` / `mp-live-foot` / `mp-live-btn` | 电台直播 hero | 宿主 `paintRadioMobile` 的 hero；原型电台页已改成墙，只留 `mp-live-logo` / `mp-live-bar`（直播播放页用） |
| `mp-rrow` / `mp-rlogo` / `mp-rtext` / `mp-rname` / `mp-rstar` / `mp-rprog` / `mp-rmeta` / `mp-rchev` / `mp-rrow-dot` | 电台台列表（搜索结果）/ 电台封面墙格子 | `mp-rstar` 收藏星，`mp-rrow-dot` 正在播红点；墙上格子内容是 `.mp-cell-wrap` + `.mp-cell-art` 满铺台标封面 + 左下角 `.mp-rlogo` 徽标，`.on` 换成徽标外一圈薄荷环 |
| `mp-podhead` / `mp-podart` / `mp-podtext` / `mp-podmeta` / `mp-podacts` / `mp-poddesc` / `mp-podmore` / `mp-podchips` | 节目页 | |
| `mp-epcard` / `mp-epmeta` / `mp-eptitle` / `mp-epbadges` / `mp-badge` / `mp-epprog` / `mp-epacts` / `mp-epbtn` / `mp-epmore` | 单集卡 | `mp-epbtn.play` / `.soft` |
| `mp-eph` / `mp-epart` / `mp-ephead` / `mp-epsub` / `mp-epbig` / `mp-epchips` / `mp-chapters` / `mp-chap` / `mp-chap-num` / `mp-chap-name` / `mp-chap-time` | 单集页 | 章节行是 `<button>` |
| `mp-tx` / `mp-txline` / `mp-txq` / `mp-txzh` | 单集页文字稿预览 | |
| `mp-qnow` / `mp-qnow-text` / `mp-qnow-kicker` / `mp-qnow-play` / `mp-lrows` / `q-rows` / `mp-qrow` / `mp-qdrag` / `mp-qtext` / `mp-qname` / `mp-qmeta` / `mp-qx` / `mp-qnote` / `mp-qnote-handle` | 队列页 | 拖动把手是 `mp-qdrag` |
| `st-tiles` / `st-tile` / `st-shows` / `st-show` / `st-show-name` / `st-show-bar` / `st-show-h` / `st-week` / `st-day` / `st-day-bar` / `st-detail` / `st-year` / `st-ycard` / `st-y-m` / `st-y-b` / `st-y-l` | 统计页 | 柱子是 `<button class="st-day">` |
| `mp-ncard` / `mp-nc-q` / `mp-nc-line` / `mp-nc-f` | 书签 / 笔记引用卡 | 真机 `mtNoteCard`；卡片本身带 `data-resume` |
| `ms-top` / `ms-back` / `ms-field` / `ms-cancel` / `ms-chips` / `ms-recent` / `ms-label` / `ms-row` / `ms-clock` / `ms-term` / `ms-x` / `ms-hint` / `ms-tries` / `ms-trychips` | 搜索页 | |
| `mp-setlist` / `mp-setrow` / `mp-icbox` / `mp-setname` / `mp-setval` / `mp-setchev` / `mp-setnote` | 设置页 9 行 | |
| `mt-pc-*`（grab/close/kicker/more/artbox/title/show/seek/track/knob/times/ctl/btn/play/chips） | 播放封面页 | `#mtPlayerCover` |
| `mt-pcs` / `mt-pcs-scrim` / `mt-pcs-panel` / `mt-pcs-row` | 播放页芯片浮层（真机 `mtPcSheet`）：全屏浮层 + 底部抽屉 + 竖排行，行是 `<button class="mt-pcs-row">` 带 `<span>` 与 `<i>当前</i>` | 结构照 `21-mobile-shell.js` 的 `mtPcSheet` |
| `mt-rd` / `mt-rd-top` / `mt-rd-ib` / `mt-rd-title` / `mt-rd-tabs` / `mt-rd-tab` / `mt-rd-panel` / `mt-rd-list` / `mt-rd-item` / `mt-rd-ic` / `mt-rd-body` / `mt-rd-t` / `mt-rd-s` / `mt-rd-d` | 阅读页 | 5 标签在 `mt-rd-tabs` |
| `msheet` / `msheet-scrim` / `msheet-panel` / `msheet-handle` / `msheet-head` / `msheet-close` / `msheet-body` / `msheet-quick` / `msheet-group` / `msheet-gtitle` / `msheet-add` | 全部功能面板 | |
| `me-head` / `me-id` / `me-month` / `me-grid` / `me-qi` / `me-sec` / `me-row` / `me-foot` / `mm-k` / `mm-big` / `mm-bars` / `mm-stats` | 我的页 | `mm-*` 是月卡 |
| `nav` / `nav-ico` / `nav-badge` / `nav-slot-fixed` / `#mobileNav` | 底栏 | 原型底栏按你的要求保留三段形态，类名仍用 `nav` 体系 |
| `mt-home-head` / `mt-tb-big` / `mt-home-title` / `mt-home-kicker` / `mt-ib` / `mt-back` | 顶栏 | `mt-ib` 是顶栏圆钮；**两面墙不产出 `mt-home-kicker`**（副标题那行不要，`header({ sub: '' })`），其余屏照旧 |

## 2. 挂点契约（每个可点元素一行）

`S` = 原型状态对象（对应真机的 `app` + `state`）。「真机」列写的是这个挂点在
`21-mobile-shell.js` / `17-mobile-nav.js` 里被谁接走。

### 2.1 底栏（原型保留三段形态，类名走 `nav` 体系）

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-act="dock"]`（左圆钮） | `S.dock` 在 `compact` / `tabs` 间切 | 原型专属；真机底栏是固定五项 `#mobileNav button[data-route]` |
| `button[data-act="tab"][data-arg]`（标签） | `S.route = arg`；已是当前标签且处于展开态则收起 | 真机是 `data-route` |
| `.pill[data-act="openPlayer"]` | `S.route` → `lyrics`（或 `live`） | 真机点胶囊进 `#mtPlayerCover` |
| `span[data-act="toggle"]` | `S.playing.playing` 翻转 / `S.livePlaying` 翻转 | 真机 `data-mtpc-toggle` → `click('play')` |
| `span[data-act="next"]` | `S.playing.ep` +1 | 真机 `data-mtpc-next` → `click('nextEpBtn')` |

> 底栏形态是**刻意保留的原型决策**（见 §5 白名单）。要落到真机需要改
> `17-mobile-nav.js` 的 `BOTTOM_DEFAULT`，属于改应用而不是改主题。

### 2.2 播客库 / 封面墙 / 电台墙

播客与电台是同一面二维墙（`wallHTML('shows'|'radio')`），格子分别用
`.mp-pcell[data-open-podcast]` 与 `.mp-rrow[data-radio-row]`；定位靠原型专属的
`[data-wall]`（见 §5.1），真机是有限网格，不需要。**两面墙走同一条渲染路径**：
同一套 `ROWS` 拼贴（1 / 2 格宽）、同一套几何与拖拽，只有内容池和格子内容不同——
播客格是节目封面，电台格是满铺的台标封面 + 左下角圆形台标徽标（`.mp-rlogo`）+ 台名。

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-open-podcast]`（值 = 节目 id） | `S.route='show'`, `S.arg=id` | 真机同名（`07-routes-pages.js` 全局委派） |
| `button[data-radio-row]`（值 = 台 id） | `S.route='station'`, `S.arg=id` | 真机同名 |
| `button[data-act="seg"][data-arg]` | `S.seg = arg`（节目/单集/主播） | 真机 `data-libchip`（全部/最近更新/有未读/按分类） |
| `button[data-act="rseg"][data-arg]` | `S.rseg = arg`（全部/收藏/新闻/音乐/谈话），电台墙按它过滤 | 真机 `data-radio-chip` |
| `button[data-act="libview"]` | 网格 ↔ 列表 | 真机 `data-libview` |
| `button[data-mtadd]` | `data-stub`：弹 toast「原型不实现添加流程」 | 真机 `data-mtadd` → `mtOpenAddFeed()` |

> 电台（`#/radio`）**就是这面墙**，不再是 hero + 行列表：顶栏 chip 是
> 全部/收藏/新闻/音乐/谈话，格子是满铺台标封面 + 左下角圆形台标徽标 + 台名，
> 正在听的那格加 `.on`（徽标外一圈薄荷环）、台名后跟 `.mp-rrow-dot`、右下角放音柱。

格子里的信息量按镜头档位增减（`.wall-cells[data-density]`，`tiny|mid|big`，由 1 栏边长换算）：

| 档 | 电台格画什么 | 落到真机时 |
| --- | --- | --- |
| `tiny`（≤74pt，6/8 栏） | 只画缩写大字；scrim / 徽标 / 台名全收（`.on` 改一圈内描边 + 音柱） | 真机是有限网格，最小格 ~95dp，一般不会落到这档；真接捏合时光放缩写 |
| `mid`（4/5 栏） | 1 格：徽标 + 缩写，不画台名；2 格宽（`.mp-rrow[data-sp="2"]`）：徽标 + 完整台名 | 与现计划一致 |
| `big`（≥118pt，2/3 栏） | 徽标 34pt + 台名 13–14pt 折行 + 一行「现在播的那档」（`.mp-rnow`，10pt 白 74%） | 大格视图 |

> 真机 `paintRadioMobile` 现在仍是 hero + `.mp-radio-list`，
> 落地时把这一页换成墙；`screens.css` 里 `.mp-live*` 那组规则留给宿主现有 hero（原型不再渲染）。

### 2.2.1 封面（真图，不再是占位）

播客格 / 列表行 / hero / 播放封面页里的封面都是同一套结构：

```
div.cover[.has-art]                       ← 渐变兜底层（图挂了就是它）
  b                                      ← 缩写大字（有真图时被 <img> 盖住，看不见）
  img.cover-img[src=covers/<id>.jpg]     ← 真封面，object-fit: cover
```

- `img.cover-img` 一定带 `draggable="false"`，且 CSS 里 `pointer-events: none`——
  封面墙要吃两指捏合，图片不能被浏览器原生拖拽截胡；
- `onerror` 先给父节点打 `data-cover-fail="1"` 再摘掉自己（不留空方块，也不让门禁被骗过去）；
- **染色色 `--c1/--c2` 来自这张封面**，但是在离线算好写进 `data.js` 的：
  `file://` 下把本地图读进 canvas 会 taint，`getImageData` 抛错。真机落地时在 `coverHTML` 那步取色即可；
- 取色钳的是**相对亮度**（`c1` ≈ 0.11、`c2` ≈ 0.022），不是 HSL 的 `l`；
  按 `l` 钳会让黄封面的屏白字糊掉（首页被染成橄榄黄就是这种翻车）。

### 2.2.2 编辑卡（重复格换排版）

墙格有两种形态，同一个挂点 `button[data-open-podcast]`：

| 形态 | 结构 | 何时出现 |
| --- | --- | --- |
| 封面格 | `.mp-pcell > .mp-cell-wrap > .mp-cell-art.cover[.has-art]` | 默认 |
| 编辑卡 | `.mp-pcell.mp-pcard[data-card="1"] > .mp-cell-wrap`（`.mp-card-kicker` / `.mp-card-name` / `.mp-card-ep` / `.mp-card-meta`） | `mod(r·3 + b·7 + k·11, 5) === 0` 且密度档不是 `tiny` |

- 变体是**位置纯函数**，不是「第几次出现」：否则拖动时同一格会在封面/卡片之间翻脸；
- 卡片底色用该节目的 `--c1/--c2`，所以「颜色只来自封面」这条没破；
- `tiny` 档（6/8 栏）没有卡片，只有封面；
- 门禁：`wall.cards` 在 `tiny` 必须为 0、在 `mid/big` 必须 > 0（`densBad` 里按 `wall.kind` 分开断言）。

### 2.2.3 台标（电台）

有官方图形标的台走 `.mp-cell-art.cover.has-mark > img.st-mark`（白色单色 SVG，`marks/`），
`onerror` 打 `data-mark-fail` 退化成字标 `<b>`。BBC / NPR / KEXP 三个有真标，ABC / FIP / M24 是字标
（本来也就是字母品牌，不伪造图形标）。门禁看 `wall.marks` 与 `wall.markDegraded`。

### 2.3 节目页 / 单集页

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-act="back"]` | 按 `S.route` 逐级回退 | 真机 `#mtBack` / `goBack()` |
| `button[data-act="playEp"][data-arg="show:idx"]` | `S.playing = {show, ep:idx, t:0, playing:true}` | 真机 `data-play-episode` + `data-key`/`data-ep` |
| `button[data-act="openEp"][data-arg="show:idx"]` | `S.route='episode'` | 真机 `data-open-episode` |
| `button[data-act="subToggle"][data-arg]` | `S.subs[id]` 翻转 | 真机 `data-sub-toggle` |
| `button[data-act="podFilter"][data-arg]` | `S.epFilter = arg` | 真机 `data-pod-filter` |
| `button[data-act="podPlay"]` | 播最新一集 | 真机 `data-pod-play` |
| `button[data-mtchap][data-mtchap-start]` | `S.playing.t = start`（跳到该章） | 真机同名挂点，`mtSeekChapter()` |
| `button[data-queue-episode]` | `S.queue.push(...)`，行数 +1 | 真机同名 |
| `button[data-offline-episode]` | `data-stub`：toast「原型不实现下载」 | 真机同名 |
| `button[data-fav-episode]` | `S.fav[show:ep]` 翻转 | 真机同名 |
| `button[data-copy-link]` | `data-stub`：toast | 真机同名 |
| `button[data-read-episode]` | 进阅读页 | 真机同名 → `mtSetReaderMode(true)` |

### 2.4 播放页（`#mtPlayerCover`）

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-mtpc-close]` | `S.route` 回上一页 | 真机同名 → `goBack()` |
| `button[data-mtpc-more]` | `data-stub`：toast | 真机同名 → `mtPcAction('more')` |
| `#mtPcArt` / `#mtPcTitle` | 进阅读页 | 真机同名 → `mtSetReaderMode(true)` |
| `div[data-mtpc-seek]` | `S.playing.t = pct × dur` | 真机同名，`pointerdown` + `pointermove` |
| `button[data-mtpc-prev]` / `[data-mtpc-next]` | `S.playing.ep` ∓1 | 真机同名 → `click('prevEpBtn'/'nextEpBtn')` |
| `button[data-mtpc-back]` / `[data-mtpc-forward]` | `S.playing.t` ∓15 / +30 | 真机同名 → `click('back'/'forward')` |
| `button[data-mtpc-toggle]` | 播放/暂停 | 真机同名 → `click('play')` |
| `button[data-mtpc-action="rate"]` | 打开 `.mt-pcs` 浮层（`mtPcSheet('播放速度', …)`），行 `data-pcs="i"` | 真机同名 → `mtPcAction('rate')` → `mtPcSheet` |
| `button[data-mtpc-action="sleep"]` | 打开睡眠浮层，选档写 `S.sleep` | 真机同名 |
| `button[data-mtpc-action="chapter"]` | 打开章节浮层，点行 seek | 真机同名 |
| `button[data-mtpc-action="queue"]` | `S.route='queue'` | 真机同名 |
| `button[data-mtpc-action="translate"]` | `S.zh` 在 `both`/`en` 间切 | 真机同名 |
| `button[data-mtpc-action="download"]` | `data-stub`：toast | 真机同名 |
| `button[data-mtpc-action="share"]` | `data-stub`：toast | 真机同名 |
| `button[data-mtpc-action="star"]` | `S.star` 翻转 | 真机同名 |
| `button.mt-pcs-row[data-pcs="i"]` | 面板里选第 i 行（索引，取值回调存在 `PCS_ROWS`，对应真机 `mtPcSheet` 闭包里的 `rows`） | 真机同名 |
| `div[data-pcs-close]` | 点遮罩关面板 | 真机同名（`.mt-pcs-scrim`） |

### 2.5 阅读页（`.mt-rd`）

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-rd-collapse]` | 退出阅读页 | 真机同名 → `mtSetReaderMode(false)` |
| `button[data-rd-find]` | `data-stub`：toast「原型不实现查找」 | 真机同名 → `openFind()` |
| `button[data-rd-type]` | `data-stub`：toast「原型不实现阅读设置」 | 真机同名 → 跳设置页 reader 分组 |
| `button[data-rd-more]` | `data-stub`：toast | 真机同名 → `click('dockToolsBtn')` |
| `button[data-rd-tab][data-rd-tab]` | `S.rdTab = tab`，换面板 | 真机同名，5 个值 `text/notes/marks/vocab/series` |
| `button[data-rd-seek]` | `S.playing.t = 值` | 真机同名 → `seekBy()` |
| `.ln[data-seek]`（文字稿句） | `S.playing.t = 值` | 真机是 `#transcript` 里的 cue，点击跳播 |

### 2.6 首页 / 发现 / 我的 / 设置 / 二级页

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-route]` | `S.route = 值` | 真机同名，10 的全局委派 |
| `button[data-mt-onboard]` | `data-stub`：toast | 真机同名（builtin/rss/discover 三步） |
| `button[data-discchip]` | `S.discChip = 值` | 真机同名 |
| `button[data-stday]` | 展开当天明细到 `#mtStDay` | 真机同名 → `mtStatsDay()` |
| `button[data-setpane]` | 打开对应设置分组 | 真机同名 → `switchSettingsPane()` |
| `button[data-settings-anchor]` | 切设置分组 | 真机同名 |
| `button[data-qidx]` / `[data-remove-queue]` | 队列重排 / 移除 | 真机同名 |
| `button[data-ms-run]` / `[data-ms-del]` / `[data-ms-tab]` / `[data-ms-back]` / `[data-ms-cancel]` | 搜索：跑词 / 删记录 / 切作用域 / 返回 / 取消 | 真机同名 |
| `button[data-inbox-played]` / `[data-inbox-remove]` | 收件箱标已读 / 移除 | 真机同名 |
| `div[data-resume][data-key][data-ep][data-t]` | 书签 / 笔记引用卡：回到那一集的原文位置（`S.route='lyrics'` + `S.playing.t`） | 真机同名（`07-routes-pages.js` 的 `[data-resume]`） |
| `button[data-radio-fav]` / `[data-radio-play]` / `[data-radio-hero]` | 电台详情里收藏 / 收听 / 直播 hero 的收听键 | 真机同名 |
| `button[data-quick]` | 全部功能面板里的快捷项 | 真机同名（speed/theme/downloads） |
| `button[data-action="add-feed"]` | `data-stub`：toast | 真机同名 |
| `button[data-msheet-close]` / `div[data-msheet-close]` | 关面板 | 真机同名 |
| `button[data-mobile-more]` | 打开全部功能面板 | 真机同名 |
| `button[data-mtchip]` | 我的页快捷瓦片 | 真机同名 |
| `button#meThemeBtn` / `#meAllBtn` | 主题外观 / 全部功能 | 真机同名 |
| `#mtSetQ` / `#mtLibQ` / `#mtDiscQ` / `#mtSearchQ` | 输入框，边输入边筛 | 真机同名 |

## 3. 状态契约

一处显式状态，所有交互只改它再渲染回去。原型 `S` 的字段与真机对应：

| 原型 `S` 字段 | 真机 | 存哪 |
|---|---|---|
| `S.route` / `S.arg` | `location.hash` → `parseRoute()` | URL |
| `S.playing.{show,ep,t,playing}` | `state.current` / `state.show` / `audio.currentTime` | 运行时 |
| `S.radio` / `S.livePlaying` | `state.stream` / `radioPlay()` | 运行时 |
| `S.subs` | `app.subs` | `myt-subs` |
| `S.queue` | `app.queue` | `myt-queue` |
| `S.fav` | `app.favorites` | `myt-fav` |
| `S.inbox` | `app.inbox` | `myt-inbox` |
| `S.notes` / `S.bookmarks` / `S.vocab` | `app.notes` / `app.bookmarks` / `myt-study-vocab` | 对应 key |
| `S.progress` | `readAllProgress()` | `myt-progress` |
| `S.rate` / `S.sleep` / `S.zh` | `myt-prefs` / `myt-reader` | 对应 key |
| `S.libView` / `S.libChip` / `S.discChip` / `S.rseg` | `21-mobile-shell.js` 里的模块级 `let`（`radioChip` / `libChip` / `discChip`） | 运行时 |
| `S.wall.{x,y}` | **原型专属**（无限封面墙偏移） | 无 |
| `S.wall.z` | **原型专属**（镜头档位，`4 / 屏幕可见栏数`；2/3/4/5/6/8 栏固定六档） | 无 |

DOM 上反射的可断言状态（门禁就靠这些，不靠比对截图）：

| 反射 | 含义 |
|---|---|
| `data-state="playing\|paused"` 在 `.screen` 上 | 播放态 |
| `data-state="open\|closed"` 在 `#msheet` 上 | 全部功能面板 |
| `data-state="open\|closed"` 在 `#mtPlayerCover` 上 | 播放封面页 |
| `data-state="open\|closed"` 在 `.mt-rd` 上 | 阅读页 |
| `data-route` 在 `.screen` 上 | 当前路由 |
| `.mp-chip.on` / `.mt-rd-tab.on` / `.st-day.on` | 选中态 |
| `data-on="1"` 在 `.eq` 父行上 | 正在播放的那一行 |

## 4. 门禁（原型自带，移植时原样搬）

`shot.mjs` 每条路由断言 5 类，全部基于真实类名与真实挂点：

1. **元素存在**：该页必需的类名/挂点都在（如播客库必须有 `.mp-pcell[data-open-podcast]`）
2. **状态增量**：点一下 `data-state` / `.on` / 行数确实变了
3. **横向溢出**：`scrollWidth - clientWidth > 1` 且 `overflow-x` 不是 `hidden`/`clip`
4. **触摸目标**：可点元素 `getBoundingClientRect().height >= 32`
5. **文字被切**：文本节点高度不足半行

`motion-check.mjs` 断言 FLIP 配对与时长，40 项。

`shot.mjs --pinch "d0,d1;…"`（真实触摸事件）额外断言镜头：过程中格子边长连续变化、
松手后 `cellW` 等于固定六档之一、两指中点下的封面自始至终不换（读渲染器反射的
`.wall-cells[data-center]`）、吸附后无空洞，以及**信息密度档与格子边长一致**
（`data-density` ↔ `cellW`，`tiny` 档下真实可见的台名条数必须为 0）。

封面另有独立断言：每条路由（`--all` 40 条 × 两个尺寸）都要过 `img.cover-img` 的
`complete && naturalWidth > 0` 与「有没有被 `onerror` 摘掉」，`ok/total` 打在每行末尾。
纯文字渐变兜底不算通过——门禁就是防「接上真图之后其实全是空方块」。

`?seed=demo`（原型用 `?q=` 参数）：无网络可跑，数据全在 `data.js`。

## 5. 交付差异白名单

### 5.1 刻意保留（原型有、产品不做）

| 项 | 原因 |
|---|---|
| **底栏三段形态**（圆钮 + 胶囊 + 圆钮 / 三段展开） | 你明确要求按之前做。真机是固定五项 `#mobileNav`，要落需改 `17-mobile-nav.js` 的 `BOTTOM_DEFAULT` |
| **二维无限封面墙** | 片子里的效果。播客与电台共用一面墙；真机播客库是有限网格 `.mp-pgrid`、电台是 hero + 行列表，无限墙需要虚拟化 + 真实内容池 |
| **双指捏合 + 固定镜头档位** | 镜头只在 2/3/4/5/6/8 栏六档间跳（`z = 4 / 栏数`），捏合时实时预览、松手吸附；逻辑网格始终是 4 栏拼贴，只改格子边长，缝恒 3pt。真机没有墙，也就无从谈镜头 |
| **整屏染色**（`--ct-tint` 铺满） | 主题主张。真机靠 `paintPlayerAccent()` 写 `--accent-runtime`，只在播放页染色 |
| **没有浅色模式** | 浅色会破坏「颜色只来自封面」 |

### 5.2 尚未实现（`data-stub`，点了只弹 toast）

`data-mtadd`（添加播客/电台）、`data-offline-episode`（下载）、`data-copy-link`（分享）、
`data-rd-find`（查找）、`data-rd-type`（阅读设置）、`data-rd-more`、`data-mtpc-more`、
`data-action="add-feed"`、`data-mt-onboard`（三步引导）、直播页的「下一台」。

### 5.3 简化

- 播客封面是**真实的发行封面**（`covers/`，14 张，来自 `site/<slug>/feed.xml` 的频道 `itunes:image`，
  三张走 iTunes `artworkUrl600` 兜底）；移植时把 `img.cover-img` 换成宿主的封面字段即可，
  `theme.css` 里 `.cover-img` 那条规则也不用搬（宿主已有图片规则），要搬的是圆角 / 比例 / 染色阴影
- 电台格里的「封面」不是封面：真机只有圆形台标图，没有方形封面。原型用品牌色块 + 声波纹理 + 徽标做「频道卡」，
  落地时要么把台标图铺满方格（圆图铺方格会留四角），要么按台标主色生成方形封面再压徽标
- 染色色是**离线算好**写进 `data.js` 的（`fetch-covers.ps1` + `apply-colors.mjs`）；真机要在 `coverHTML` 那步取色，
  不要在原型里指望 `getImageData`（`file://` 会被 taint）
- 文字稿 13 句、词级时间按均分，真机读 `data/<slug>/` 的词级 JSON
- 电台节目单是演示数据，真机 `20-radio.js` 的 `rows`
- 原型的「主播」分段真机没有（真机是「按分类」chip）
