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
| `mp-herocell` / `mp-herocell-scrim` / `mp-herocell-kicker` / `mp-herocell-main` / `mp-herocell-title` / `mp-herocell-show` / `mp-herocell-more` / `mp-herocell-foot` / `mp-herocell-bar` / `mp-herocell-left` / `mp-herocell-play` | **封面墙上的「继续收听」hero 格**（本版新增，墙＝首页） | 2 栏宽格子（`HERO_R=2 / HERO_K=1`），挂在 `.mp-pcell.mp-herocell[data-wall]` 上而不是 `button[data-open-podcast]`；宿主落地时由 `paintHomeMobile` 那条「继续收听」横滑卡搬进墙格 |
| `.wall-recenter`（`button[data-wall-recenter]`） | 墙拖远后浮出的「‹ 继续收听」找回入口 | **本版新增**；真机无对应，落地时同批加（`position:fixed`，底栏上方） |
| `mp-hero` / `mp-hero-top` / `mp-hero-txt` / `mp-hero-show` / `mp-hero-title` / `mp-hero-prog` / `mp-hero-act` | 首页继续收听（**原型已无独立首页**，宿主仍有） | `mp-prog > i` 是进度；原型改为 `.mp-herocell`，这组只在移植时对齐宿主旧结构用 |
| `mp-qcard` / `mp-q-t` / `mp-q-m` | 首页接下来播放（**原型已无独立首页**） | 横滑卡；落点改为胶囊 + 队列 |
| `mp-week` / `mp-week-nums` / `mp-week-big` / `mp-week-sub` / `mp-week-bars` | 首页本周收听（**原型已无独立首页**） | 7 根柱；落点改为我的月卡 + 统计页 |
| `mp-rec` / `mp-rec-top` / `mp-rec-txt` / `mp-rec-t` / `mp-rec-s` / `mp-rec-d` / `mp-rec-foot` | 首页为你推荐（**原型已无独立首页**） | 落点改为发现页 |
| `mp-onboard` / `mp-steps` / `mp-step` / `mp-step-n` / `mp-step-t` | 首页空态三步引导（**原型已无独立首页**） | 仍走 `sheet2=onboard` |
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
| `mt-home-head` / `mt-tb-big` / `mt-home-title` / `mt-home-kicker` / `mt-ib` / `mt-back` | 顶栏 | `mt-ib` 是顶栏圆钮；**封面墙现在有副行**（`mt-home-kicker`，写未读统计「15 个新单集 · 7 个节目有更新」），电台墙仍不画副行，其余屏照旧 |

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

长按（460ms，移动 >8px 取消）任一颗带 `data-dockkey` 的底栏件，在底栏上沿弹 `#dockMenu`：

| 按住 | 菜单 | 挂点 / 落点 |
|---|---|---|
| `data-dockkey="library"` | 封面墙 / 网格视图 / 列表视图 / 发现 / 排行榜 / 本周收听 | `wall\|libgrid\|liblist\|discover\|chart\|stats` → `S.libView`（前三个都在 `wall` 路由里）+ `S.route` |
| `data-dockkey="pill"` | 睡眠定时 / 播放速度 / 收藏 / 加入队列 / 看文字稿 / 分享 | `sleep\|rate\|fav\|queueadd\|reader\|share` → `S.pcs` / `S.favEps` / `S.queue` / `S.rdOpen` / `S.sheet2` |
| `data-dockkey="search"` | 清空最近搜索 / 发现 / 排行榜 / 收件箱 / 下载管理 | `searchclear\|discover\|chart\|inbox\|downloads` → `S.recent` / `S.route` / `S.chart` |
| `data-dockkey="radio"`（仅 tabs 形态的「电台」标签） | 发现 / 排行榜 / 播客库 / 本周收听 / 下载管理 | `discover\|chart\|library\|stats\|downloads` |

两条硬规则（门禁兜）：

1. **当前屏已有的入口不进菜单**：电台分类 chip（`rseg:*`）、播客库的 ＋RSS（`addrss`）、
   底栏形态切换（`dockform`，那是左钮自己的 click）、胶囊上的播放键（`toggle`）、
   搜索钮本身（`searchgo`）都在 `shot.mjs` 的 `dockMenuBad()` 里列为禁止项；
2. **播客栏要能从网格/列表回封面墙，且形态不被「返回/点底栏」重置**：网格/列表是 tab 根，
   顶栏标题是纯文本——**不放 ‹ 假返回、不放点了没反应的 ▾ 装饰箭头**；回封面墙走长按左钮菜单的
   「封面墙」一行（`S.libView` 固定，底栏任何一次点击都不改它）。`--all` 断言
   `libView`（切换钮在）+ `hdrChev`（标题里没有装饰箭头）。

tabs 形态的三个标签带 `data-dockkey`（播客→`library`、电台→`radio`、搜索→`search`），按住照样弹；
菜单按 `data-menu` 对齐：`library` 靠左、`search` 靠右、`pill` / `radio` 居中。

菜单不是页面：`position:absolute; bottom: calc(100% + 12px)` 挂在 `footer.dock` 上，按被按住的那颗
左/右/居中对齐；出现是 260ms `dmIn`（26px 上浮 + 0.9→1 + 渐入，`cubic-bezier(.16,1,.3,1)`）
+ 行级 `dmRow` 240ms / 22ms 步进。**观感必须能看出来**：`motion-check` 的 `menu-enter` 三条读的是
真实时间线（`0.26s`、存在 0<opacity<0.9 的中间帧、首帧比末帧低），不是读代码。
**菜单外的任何一次点击只收起菜单并吞掉那一下**（不顺手触发底下的按钮，同系统 popover；长按后 600ms
内的 click 同样被吞，菜单内的行例外），点 ✕ 收起（`data-dockmenu-close`）。
真机若照搬，挂在 `#mobileNav` 上即可，但要先确认五项底栏的 `data-dockkey` 映射。

**视图形态是固定状态，不是一次性跳转**：`S.libView = 'wall' | 'grid' | 'list'`（默认 `wall`），
三者共用 `wall` 路由（`wallScreen()` 在 `libView !== 'wall'` 时直接调 `libraryScreen()`）；
进单集/节目页再返回、切标签再回来都保持原形态。`route=library` 是旧链接，boot 时折成 `wall` + 网格。
`data-act="libview"` 只在网格 ↔ 列表之间切；顶栏标题是纯文本（无 ‹、无 ▾），**回墙只走长按左钮菜单的
「封面墙」一行**。

### 2.2 播客库 / 封面墙 / 电台墙

播客与电台是同一面二维墙（`wallHTML('shows'|'radio')`），格子分别用
`.mp-pcell[data-open-podcast]` 与 `.mp-rrow[data-radio-row]`；定位靠原型专属的
`[data-wall]`（见 §5.1），真机是有限网格，不需要。**两面墙走同一条渲染路径**：
同一套 `ROWS` 拼贴（1 / 2 格宽）、同一套几何与拖拽，只有内容池和格子内容不同——
播客格是节目封面，电台格是满铺的台标封面 + 左下角圆形台标徽标（`.mp-rlogo`）+ 台名。

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-open-podcast]`（值 = 节目 id） | `S.route='show'`, `S.arg=id` | 真机同名（`07-routes-pages.js` 全局委派） |
| `div.mp-herocell[data-wall][data-play-episode][data-key][data-t]` | 从 `data-t` 续播（`S.playing.t = data-t`）并进播放器（`S.route='lyrics'`，`S.pcOpen=true`）；不是 `button`，整格点击 | **本版新增**；真机落地：`paintHomeMobile` 的「继续收听」卡搬进墙格后接 `data-play-episode` + `data-t` |
| `button.mp-herocell-more[data-sheet2="continue"]` | 开「继续收听」浮层（多集列表，行内各自从 `data-t` 续播），不跳页（`stopPropagation` 防误触整格） | **本版新增**；对应宿主旧首页那条横滑列表 |
| `button[data-wall-home]` | 强制回墙本身：`S.route='wall'` + `S.libView='wall'` + `S.wseg='all'` + 把 hero 停到首屏（`panWallHome()`） | **本版新增**；落在「我的 → 首页」与全部功能面板的「首页」项 |
| `button[data-wall-recenter]` | 把墙 260ms 动画移回 hero（`wallPark()`）；chip 在 hero ≥50% 可见时收起 | **本版新增**；`paintWallOnly()` 每帧同步显隐 |
| `button[data-radio-row]`（值 = 台 id） | `S.route='station'`, `S.arg=id` | 真机同名 |
| `button[data-act="seg"][data-arg]` | `S.seg = arg`（`new`/`shows`/`eps`/`hosts`）；`new` 额外把 `S.wseg='new'`，其余分段复位 `wseg='all'` | 真机 `data-libchip`（全部/最近更新/有未读/按分类） |
| `button[data-act="rseg"][data-arg]` | `S.rseg = arg`（全部/收藏/新闻/音乐/谈话），电台墙按它过滤 | 真机 `data-radio-chip` |
| `button[data-act="libview"]` | 网格 ↔ 列表 | 真机 `data-libview` |
| `button[data-mtadd]` | `data-stub`：弹 toast「原型不实现添加流程」 | 真机 `data-mtadd` → `mtOpenAddFeed()` |

> 电台（`#/radio`）**就是这面墙**，不再是 hero + 行列表：顶栏 chip 是
> 全部/收藏/新闻/音乐/谈话，格子是满铺台标封面 + 左下角圆形台标徽标 + 台名，
> 正在听的那格加 `.on`（徽标外一圈薄荷环）、台名后跟 `.mp-rrow-dot`、右下角放音柱。

> 播客墙 **就是首页**（本版 IA）：`#/home` 折回 `wall`，`data-wall-home` 强制回墙本身；
> 首屏 hero 格停顶栏下方，拖远后 `data-wall-recenter` 浮出找回。顶栏带副行（未读统计）。
> 「新 N」（`S.wseg='new'`）**不是墙筛选**，是这些节目未读单集的原生列表（`mp-rows`）：
> 7 个有更新的节目铺满一屏会让同一封面重复四五次，已实测改为列表；N 仍是节目数。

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
| `button[data-act="back"]` | 按 `S.route` 逐级回退（只出现在二级页 crumb）。一条特例：设置页退回**进设置前那一页**（`S.settingsFrom`，不再一律回「我的」）。网格/列表没有 ‹，`S.wallFrom` 已删 | 真机 `#mtBack` / `goBack()`；来源要各自记账 |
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

节目页版式（换尺寸时按这三条量，别再回到「400pt 空底纹」）：

- 底纹 `.bleed` **210pt**（窄屏 170pt），`mask-image` 58% 起渐隐；`.show-scroll` 顶部 padding **128pt**（窄屏 112pt），
  封面 84pt 正好压在底纹里，第一张单集卡在 390×844 上从约 290pt 开始；
- 两枚主按钮在 `.mp-podtext` 的 `.podacts-row` 里（真机排法），等宽 32pt，把垂直空间让给列表；
- 单集是 `.mp-epcard` 卡（12pt 圆角、`var(--card)` 底、8pt 间距、9/12pt 内边距），
  元信息一行：时间 · 时长 + `有文字稿` / `已听完` 两枚小旗（10.5pt，不再单独占一行 badge）；
  `data-on="1"` 用内描边 + 音柱标出正在播的那一集。密度基线：一屏 ≥ 4 张整卡（390×844）。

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

### 2.6 封面墙＝首页 / 发现 / 我的 / 设置 / 二级页

| 挂点 | 点了发生什么 | 真机 |
|---|---|---|
| `button[data-route]` | `S.route = 值`；只有「已经停在这个路由」再点一次当前底栏标签才收起底栏（判定是 `S.route === 目标`，不是 `tabOf()`——否则从墙点「播客」会被当成再点当前标签）。**进任何页面都不改 `S.libView`**（唯一例外是 `data-wall-home`） | 真机同名，10 的全局委派 |
| 任意可点元素（`button` / `[role=button]` / 上表所有 `data-*` 挂点 / `.mp-pcell` 等行与卡） | 按下：`.is-press` + `scale .96` + `brightness(1.14)`；抬起即还原。`bindPress(phone)` 在 `pointerdown` 打类，`pointermove`>10px / `pointerup` / `pointercancel` / `scroll` 摘掉。只做视觉，不拦事件 | 真机靠 `:active` 与 MD3 state layer，同语义 |
| `div[data-open-podcast]` / `.mp-podartbox[data-open-episode]` | **封面即入口**：单集页封面 → 节目页；节目页封面 → 最新一集 | 真机 `.mp-epart` 现在没有挂点（同位置点击无响应），搬到应用时同批补 |
| `button[data-mt-onboard]` | 打开 `sheet2=onboard` 三步引导 | 真机同名（builtin/rss/discover 三步） |
| `button[data-discchip]` | `S.discChip = 值` | 真机同名 |
| `button[data-stday]` | 展开当天明细到 `#mtStDay` | 真机同名 → `mtStatsDay()` |
| `button[data-setpane]` | `S.setPane = 值` + `S.route='settings'`（分组优先于路由，同一个按钮可以既进设置又落组） | 真机同名 → `switchSettingsPane()` |
| `button[data-setrow]` | 分组页里的一行：开关拨 `S.tog`，其余开 `sheet2` | 真机同位置是各 pane 里的真实控件 |
| `button[data-settings-anchor]` | 切设置分组 | 真机同名 |
| `button[data-qidx]` / `[data-remove-queue]` | 队列重排 / 移除 | 真机同名 |
| `button[data-ms-run]` / `[data-ms-del]` / `[data-ms-tab]` / `[data-ms-back]` / `[data-ms-cancel]` | 搜索：跑词 / 删记录 / 切作用域 / 返回 / 取消 | 真机同名 |
| `button[data-inbox-played]` / `[data-inbox-remove]` | 收件箱标已读 / 移除 | 真机同名 |
| `div[data-resume][data-key][data-ep][data-t]` | 书签 / 笔记引用卡：回到那一集的原文位置（`S.route='lyrics'` + `S.playing.t`） | 真机同名（`07-routes-pages.js` 的 `[data-resume]`） |
| `button[data-radio-fav]` / `[data-radio-play]` / `[data-radio-hero]` | 电台详情里收藏 / 收听 / 直播 hero 的收听键 | 真机同名 |
| `button[data-quick]` | 全部功能面板里的快捷项（speed/theme/downloads/player/reader/notes/share） | 真机同名（前三项） |
| `button[data-action="add-feed"]` | 开 `sheet2=addrss` | 真机同名 |
| `[data-sheet2="<id>"]` | 开功能浮层 `#msheet2`（id 见 §5.2 表） | 真机没有这张通用浮层，是各功能自己的页面/面板 |
| `[data-sheet2-close]` | 关浮层（scrim 与 ✕ 都能关） | — |
| `button[data-sheet-act]` | 浮层里的一行：`run` 就地改状态 / 再开一层 / 跳路由 | — |
| `span[data-tog]` | 开关本体（`data-on="1|0"`），点滑块直接拨 | 真机 `.switch` |
| `button[data-msheet-close]` / `div[data-msheet-close]` | 关面板 | 真机同名 |
| `button[data-mobile-more]` | 打开全部功能面板 | 真机同名 |
| `button[data-mtchip]` | 我的页快捷瓦片 | 真机同名 |
| `button#meThemeBtn` / `#meAllBtn` | 主题外观 / 全部功能 | 真机同名 |
| `#mtSetQ` / `#mtLibQ` / `#mtDiscQ` / `#mtSearchQ` | 输入框，边输入边筛 | 真机同名 |
| `button[data-chart-open]` / `[data-chart-close]` | 发现页「排行榜」开/关 `#mtChartSheet`（带值时先开节目页再关浮层） | 真机同名 → `mtChartSheet` |
| `button[data-chart-region]` / `[data-chart-tab]` / `[data-chart-sub]` | 榜单地区 / 总榜·分类 / 行内订阅 | 真机同位置 |
| `button[data-line-close]` / `[data-line-act]` | 长按句卡关闭 / 复制·笔记·书签·朗读·跳句 | 真机 `.mt-sht` |
| `.tl-line[data-li]` / `.mp-txline[data-li]` | 长按 450ms 弹 `#mtLineSheet`（移动 >8px 或 pointercancel 取消） | 真机同名长按 |
| `button[data-dl-add]` / `[data-dl-remove]` / `[data-dl-clear]` | 下载当前单集 / 删一集 / 清空 | 真机下载队列 |
| `button[data-local-batch]` / `[data-local-del]` | 批量转写 / 移除本地文件 | 真机本地转写 |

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
| `S.libView` / `S.libChip` / `S.discChip` / `S.rseg` / `S.wseg` | `21-mobile-shell.js` 里的模块级 `let`（`radioChip` / `libChip` / `discChip`）；`wseg`（`all` / `new`，封面墙「新 N」= 未读单集列表）是本版新增 | 运行时 |
| `S.wall.{x,y}` | **原型专属**（无限封面墙偏移） | 无 |
| `S.wall.z` | **原型专属**（镜头档位，`4 / 屏幕可见栏数`；2/3/4/5/6/8 栏固定六档） | 无 |
| `S.setPane` | `#pane-<key>` 的 `.active` | 运行时 |
| `S.tog` | 各 pane 里开关的真实取值 | `myt-prefs` / `myt-reader` 等 |
| `S.sheet2` | **原型专属**（通用功能浮层；真机是各功能自己的页面） | 无 |
| `S.chart` / `S.chartRegion` / `S.chartTab` | `#mtChartSheet` 开着与选中项 | 运行时 |
| `S.lineMenu` | 长按句卡（`t/en/zh`） | 运行时 |
| `S.setQ` | 设置页搜索词（筛 9 行 + 更多分组） | 运行时 |
| `S.dl` / `S.locals` | 下载队列 / 本地文件列表 | `myt-offline` / `myt-local`（原型只做种子数据） |

DOM 上反射的可断言状态（门禁就靠这些，不靠比对截图）：

| 反射 | 含义 |
|---|---|
| `data-state="playing\|paused"` 在 `.screen` 上 | 播放态 |
| `data-state="open\|closed"` 在 `#msheet` 上 | 全部功能面板 |
| `#mtSetPaneTitle` 的文本 | 当前设置分组（不存在＝在分组列表） |
| `span[data-tog][data-on="1\|0"]` | 开关状态 |
| `#msheet2` + `#msheet2Title` | 功能浮层开着没有、是哪一张 |
| `[data-stub]` 计数 | 必须为 0：不许留「点了只弹提示」的假按钮 |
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

`motion-check.mjs` 断言 FLIP 配对与时长，50 项。

`shot.mjs --pinch "d0,d1;…"`（真实触摸事件）额外断言镜头：过程中格子边长连续变化、
松手后 `cellW` 等于固定六档之一、两指中点下的封面自始至终不换（读渲染器反射的
`.wall-cells[data-center]`）、吸附后无空洞，以及**信息密度档与格子边长一致**
（`data-density` ↔ `cellW`，`tiny` 档下真实可见的台名条数必须为 0）。

封面另有独立断言：每条路由（`--all` 76 条 × 两个尺寸）都要过 `img.cover-img` 的
`complete && naturalWidth > 0` 与「有没有被 `onerror` 摘掉」，`ok/total` 打在每行末尾。
纯文字渐变兜底不算通过——门禁就是防「接上真图之后其实全是空方块」。

入口另有独立断言：每条路由都要 `[data-stub]` 为 0；带 `pane=` 的路由必须真的渲染出
`#mtSetPaneTitle` 且分组里至少 3 行；带 `sheet2=` 的路由必须真的开着 `#msheet2`、
有标题、至少一行、面板高度 > 40。11 个设置分组 + 12 张功能浮层各有自己的一行。

本轮新增断言：`chart=1` 要 `#mtChartSheet` 有 `.mp-crow` 行且面板 > 200 高；`line=1` 要
`#mtLineSheet` 在；`setq=字幕` 要筛到 1–6 行（不筛就 9 行）、`setq=zzzz` 要出 `#mtSetEmpty`；
`route=downloads` 要有 `[data-dl-remove]` 行；`route=local` 要有 `[data-local-del]` 行；
`route=stats` 要有 12 张 `.st-ycard`；`route=video` 要有 `.vid-stage`；`route=plugin` 要有 `.plug-head`。

底栏长按单独一条：`--hold "39,797"` 用真实触摸按住 620ms，必须弹出 `.dockmenu`
（`rows ≥ 3` 且 `top < dockTop`），并打印 `HOLD PASS <key> … 贴底栏 Npx`；
三个渲染态 `dockmenu=library|search|pill` 加 tabs 形态的 `dockmenu=radio` 已进 `--all`（76 条）。
`--all` 对菜单另有两类断言：贴底栏 + 行数 + 宽（`dockMenuBad`），以及「不许重复当前屏已有入口」
与「`route=library` 必须有视图切换钮（`libView`）」、全站「标题里不许有装饰箭头（`hdrChev`）」
（键盘 Enter/Space 也只挂在真按钮上，不再有「标题当按钮」的隐藏返回）。
`--tap` / `--hold` 都走 `Input.dispatchTouchEvent`，程序化 `.click()` 测不出手势层。

`motion-check` 另有三组行为断言（50 项）：`menu-enter` 面板 260ms + 半透明中间帧 + 首帧更低；
`flow-settings` 从「我的」进设置、返回回「我的」；`flow-grid` 节目页返回仍是网格、点底栏不重置回封面墙。

**墙＝首页的找回回路**也进了门禁：墙跑 `--pan` 时打 `RECENTER PASS`，断言「hero 至少一半在视口里
⇔ 「‹ 继续收听」chip 收起」，浮出时命中区 ≥32pt、不压底栏；`--all` 里 `route=wall` 那几条同样过这条。

**封面可点**也进了门禁：`wall` / `library` / `episode` / `show` 四条路由在跑完断言后用
`Input.dispatchTouchEvent` 真手指点一次封面（不是 `element.click()`，那会绕过 pointer capture
和手势层），分别要求落进节目页 / 单集页；行长末尾打 `tap=节目页|单集页`。

**按下反馈**每条路由都测：从当前屏挑 3–6 个可见的可点元素，派发 `pointerdown` 后要求
`.is-press` 在、计算样式真变、`offset*` 布局盒零位移，`pointerup` 后类必须摘掉；
行长末尾打 `press=测到/候选`。`.screen` 容器（也带 `data-route`）被显式排除——
按空白处不该整屏缩放。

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

### 5.2 只做到「入口」的功能（点得进去，不落真实行为）

原型把每个功能的入口都接上了：从「我的 → 全部功能」或对应页面上的按钮点进去，
都能落到一屏（分组页或动作浮层），退得回来。**动作本身仍不落真实行为**：

| 入口 | 落点 |
|---|---|
| 设置 9 行 / 全部功能·设置组 / 我的·主题外观 | `settings` + `S.setPane` → 分组页（11 组，`#mtSetPaneTitle`），组内开关可拨（`S.tog`）、行可再开一层；搜索框按词筛，零命中出空态 |
| 播客库「＋」/ 全部功能「＋ 添加 RSS」/ 设置·订阅行 | `sheet2=addrss`（地址输入 + OPML + 推荐两档） |
| 单集「下载」/ 播放页芯片「下载」 | `sheet2=download`（下载本集 / 连文字稿 / 仅 Wi-Fi / 下载队列） |
| 单集、节目页「分享」/ 播放页「更多 → 分享」 | `sheet2=share`（链接 / 带时间戳 / 系统分享 / 分享卡） |
| 播放页右上「⋯」 | `sheet2=pcmore`（查看节目 / 收藏 / 睡眠 / 速度 / 文字稿 / 分享） |
| 阅读页「查找 / Aa / 更多」 | `sheet2=find` / `reader` / `rdmore` |
| 本地文件「导入音频」 | `sheet2=import`（文件 / 链接 / 录一段） |
| 引导 `data-mt-onboard` | `sheet2=onboard` |
| 设置·外观「镜头档位」 | `sheet2=wallcols`（六档，选中会真的改 `S.wall.z`） |
| 发现·排行榜胶囊 | `#mtChartSheet`（22 地区 × 总榜 + 10 分类，前 50 / 25 行，行内订阅会真的写 `S.subs`） |
| 句子长按（阅读页 / 视频页） | `#mtLineSheet`（复制 / 笔记 / 书签 / 朗读 / 跳句，后三项写 `S.notes` / `S.bookmarks` / `S.playing.t`） |
| 下载管理 | `downloads` 真实列表（删单集 / 清空会改 `S.dl`） |
| 本地文件 | `local` 真实列表（批量转写会改 `S.locals` 状态） |
| 单集「视频」芯片 / 全部功能·正在播放「视频播放」 | `video` 页（空壳：舞台 + 字幕，不播视频） |
| 全部功能·插件「学习卡片页」 | `plugin` 页（空壳：不加载插件脚本） |

真实下载、上传、调系统分享、调模型接口、清数据这些**都不执行**，行内 toast 会说明。
`data-stub` 这个「点了只弹一句原型不实现」的标记已全部清除，门禁断言它必须为 0。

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

## 6. 视觉不变量（移植时必须一起搬）

这几条不是「样式偏好」，是审计后定下的硬约束；只搬颜色不搬它们，对比度会立刻回到 394/812 不达标。

| 不变量 | 规则 | 为什么 |
|---|---|---|
| 染色亮度上限 | `c1` 相对亮度 ≤ **0.045**，`c2` ≤ **0.012**（固定色相/饱和度，二分 HSL 的 `l`） | 纯 `c1` 上白字约 11:1；叠 6% 卡片、10% 玻璃、14% 选中白之后仍 ≥5:1。旧值 0.11 在叠层后只剩 3–4:1 |
| 四档白字 | `1 / .78 / .66 / .28`；`.28` 只做非文本 | `.62` 落在 0.15–0.23 的叠层上只有 3.6:1；`.66` 是 12px 次要信息的下限 |
| 表面叠层 | 卡片 6%、二级卡 4%、玻璃 10%、描边 14%、选中 22%、把手 28% | 六个数走 `--ct-a-*`，不许再出现 `.1` 与 `.10` 两种写法 |
| 封面底纹压纱 | `.bleed:not(.st)::after` 顶段 `rgba(4,8,12,.5)` → 52% 处 `.16` → 78% 透明 | 黄底海报铺顶会把状态栏与白钮冲掉；遮罩渐隐处正好接整屏染色 |
| 浮层压纱 | `.msheet-panel` 上叠 `rgba(4,8,12,.5→.66)` | 10% 白玻璃压不住长列表，底下封面透成亮斑把行文字冲掉 |
| 名次压纱 | `.mp-chart-hit::after` 底部 72px 渐变 | 白字号名次压亮封面只有 1.5–2:1 |
| 色块内文字 | 品牌色实色头带（电台节目单等）必须同时压亮度；白字不得低于 `--ct-t3` | 2.9:1 是「今天节目单」踩出来的 |
| 可见焦点 | 所有 `<button>` 与 `data-*` 挂点补 `:focus-visible`：2px 白 outline + offset 2 | 143 个 button 原先 0 条焦点样式，键盘/读屏用户找不到焦点 |
| 减少动效 | `prefers-reduced-motion: reduce` 下过渡/动画归零，按压只提亮不缩放 | 前庭敏感用户不该被整屏缩放与 FLIP 推着走 |
| 柱状图语义 | 「听过」= `sec > 0`，「今天」只加粗标签 | `.on` 曾按 `i === 0` 判今天：今天 0 秒一根亮柱、真正听过的那天一根灰柱 |




