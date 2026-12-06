# 安卓端 UI/UX 优化点清单 · 第二轮

- 盘点日期：2026-12-05
- 基线：`docs/android-ux-2026-12-05.md` 的 15 条**已全部实现并提交**（`1fd5601b` 返回键、`8a21bd75` 44dp、
  `55b60370` 溢出/字号/窄屏/横屏、`9d05879e` 首屏与空态、`bc3fde8c` 更多面板），另新增了
  `CaptionOverlay.kt` / `MediaActionReceiver.kt` / `MediaBridge.kt` / `ShareBridge.kt`
- 口径：安卓端（`data-ui="mobile"` → `site/player-mobile.css` + `src/player-js/16/17/18` + `android-overlay/kotlin`）
- 验证：`scripts/preview_mobile.mjs` 出图（375×834 / 320×640 / 834×375），
  加 `.tmp-probe/probe_touch.mjs`（触控/溢出/字号）、`.tmp-probe/probe_dark.mjs`（暗色对比度）
- 状态：**2026-12-05 已按「建议动手顺序」全部落地**（见文末「落地记录」；仅动 `player-mobile.css` 与 `07/17` 两个分片，未出包）

## 复现命令

```bash
export MSYS_NO_PATHCONV=1          # Git Bash 会把 "#/home" 当路径转换，必须关掉
node scripts/preview_mobile.mjs "#/home"     D:/tmp/mt-ux/v2-home.png     --wait 1500
node scripts/preview_mobile.mjs "#/settings" D:/tmp/mt-ux/v2-320.png  --width 320 --height 640
node scripts/preview_mobile.mjs "#/home"     D:/tmp/mt-ux/v2-land.png --width 834 --height 375
node scripts/preview_mobile.mjs "#/home"     D:/tmp/mt-ux/v2-more.png --eval "document.getElementById('mobileMoreBtn').click()"

node .tmp-probe/probe_touch.mjs "#/home" "#/library" "#/discover" "#/settings" "#/player" "#/stats" "#/search" "#/inbox"
node .tmp-probe/probe_dark.mjs  "#/player" D:/tmp/mt-ux/v2-player-dark.png
```

局限同上一轮：`data/` 与 `json/` 在 `data` 分支，本地稀疏检出没有节目数据，所有页面是**空态**——
真实内容下的密度（长标题、长列表、逐字稿）没验到。**播放页传输条的三行标题就是靠本地一条真实单集标题验出来的**，
说明这类问题只能靠真实数据暴露。

---

## 上一轮 15 条的复核结果

| # | 项 | 状态 | 实测 |
| --- | --- | --- | --- |
| 1 | 返回键 | ✅ | 提交 `1fd5601b` |
| 2/3/4/7 | 44dp 触控 | ✅ 主体 | `--tap` 已引入；设置页 12 chip、播客库/发现页按钮、迷你播放器、传输条三键全部达标 |
| 5 | 首页 4px 溢出 | ✅ | `scrollW=375 clientW=375`，越界元素 0 |
| 6 | 10px 字号 | ✅ | 除播放页 `−15″/+30″`（10.5px）外全部达标 |
| 8 | 320 窄屏 | ✅ | 设置页 chip 改 3 列网格，12 项齐整无孤悬 |
| 9 | 横屏 | ✅ | 已改左侧 nav rail，内容区高度多出 64px，效果好 |
| 10 | 更多面板 | ✅ | 改 2 列网格 + 三个快捷 chip（播放速度/主题/下载），一屏放完 |
| 11/12/13 | 首屏与空态 | ⚠️ 部分 | 引导卡已横排压缩、空态已去边框；但**引导卡未完成时仍占首屏 360px**、**重复 CTA 仍在**（见下 P1-2/3） |
| 14 | 手机端主题 | ❓ 未验 | `--theme` 参数不走 `13-theme.js` 注入，需真机或走主题 API 才能断言 |
| 15 | 设置入口 | ✅ | 更多面板加了三个高频快捷 chip |

暗色复测：首页 / 播放页 / 收听模式页 **0 处**低于 WCAG AA。

---

## P0 · 会直接伤到可用性

### 1. 播放页传输条：标题换三行把控件挤窄，控件组贴到右缘

`v2-player.png` / `v2-player-dark.png` 实测（真实单集标题 `How We Met Under the Table | S4E6 "Happily Ever After"`）：

- `.ptitle` 的 `-webkit-line-clamp: 3`（`player-mobile.css:1826`）让标题占三行，
  `.dockrow` 被撑高到约 96px，传输条整体高度逼近 130px；
- 三个控件（`−15″` / 播放 / `+30″`）被标题挤到只剩右侧约 150px，
  播放键 48px 两侧各留 44px 的 `−15″`/`+30″`，**三者间距几乎为 0**（`.pcontrols { gap: 0 }`）；
- `⋯`（`dockToolsBtn`）被推到 `x=310`，距右缘只剩 25px，视觉上像贴边；
- 进度条 `.track` 高 18px（`:1794`），`#seek` 用 `inset:0` 覆盖（`:1805`）——
  **可拖区域只有 18px 高**，远低于 44dp，拖进度是这台应用里最高频的手势之一。

建议：
- 标题 `line-clamp` 降到 2 行（移动端 mini player 的通行做法），或标题独占一行、控件独占下一行；
- `.pcontrols` 给 `gap: 4px`，播放键两侧留呼吸；
- 进度条 `.track` 抬到 44px（视觉仍是 3px 细线，`::before` 控制可见高度），
  `#seek` 的命中区跟着变 44px。

### 2. 「播放工具」按钮漏改，仍是 40×40

`#dockToolsBtn` 实测 `40x40 @310,735`（`aria-label="播放工具"`）。
上一轮 44dp 那一批漏了它——它不在 `.icon-btn` / `.mini-step` 任何一类里，是独立规则。

### 3. `.folia-locate` 在手机端没有 `display:none` 兜底，裸挂在屏幕外

实测 `rect=60x23 pos=0,834 display=inline-block vis=visible op=1`。

- 桌面表 `player.css:1135` 有 `.folia-locate{display:none}`，但手机端**整张禁用桌面表**
  （`player.html` 的 `data-ui-sheet-swap`），这条规则在手机上不存在；
- 元素由 `07-routes-pages.js:689` 直接 `document.body.appendChild(btn)`，
  没有任何手机端守卫；
- 结果：一个 60×23 的可点击按钮常驻在 `top=834`（刚好在视口底边外 1px），
  不可见但**可被无障碍/自动化点到**，且在没有 Folia 主题时也存在于 DOM 里。

建议：`player-mobile.css` 补一条 `.folia-locate{display:none}`，
或在 `07-routes-pages.js` 里加 `if (document.documentElement.dataset.ui === 'mobile') return;` 守卫
（后者更干净——这个按钮本来只为 Folia 桌面墙服务）。

---

## P1 · 明确影响体验

### 4. 搜索页有两个搜索框，功能重复

`v2-search.png` 实测：顶栏下方一个「在我 的播客、单集中搜索…」+「搜索」按钮（`#page-search` 内），
卡片里又有一个「输入关键词，在我的播客中搜索。」空态。两个输入框语义重叠，
用户不知道该用哪个；且卡片里的搜索框在有内容时是否还显示要确认。

建议：只保留卡片内那个（它和筛选 chip 同一张卡），页头那个删掉；
或页头那个改成只读的搜索入口、点击聚焦到卡片里的输入框。

### 5. 首页引导卡在「0/3 未完成」时仍占首屏 360px

`v2-home.png` 实测：引导卡从 y=118 到 y=372（254px 卡 + 上下间距共约 360px），
「继续收听」标题落在 y=410，「最近更新」在 y=612，「推荐播客」标题在 y=748——
**首屏 834px 里三段主任务内容全在引导卡下面**。

上一轮已经把它从竖排三步压成横排三格（省了约 100px），但对**新用户（0/3）**来说，
这张卡在"还没订阅任何节目"时信息价值最高、却也最占地方。
真正的问题是：卡里有「跳过引导」，但没订阅时跳过也没内容可看——所以卡不能简单收掉。

建议：把引导卡和「继续收听」空态合并——未完成时，卡片内的三步直接**可点**（点第 1 步就跳去发现页），
把「跳过引导」「去发现节目」两个按钮换成三步本身作为入口，卡片高度能再砍一半。

### 6. 首页同屏两个「去发现节目」

`v2-home.png` 实测：引导卡右下角一个实心「去发现节目」，
「继续收听」空态里又一个蓝色「去发现节目」（文字按钮）。
上一轮的 ⑫ 判为"重复主按钮"，这次仍在——只是降级成了文字按钮，重复本身没消。

建议：空态里那个改成「去发现页添加新播客」这类具体描述（和搜索页空态一致），或直接去掉。

### 7. 分类 chip 仍是 36px 高（发现页 5 个 + 搜索页 3 个）

`#/discover`：`technology 102x36`、`design 72x36`、`psychology 103x36`、`history 75x36`、`true crime 97x36`；
`#/search`：`全部 56x36`、`我的播客 82x36`、`单集 56x36`。
上一轮 44dp 批次漏了 `.online-chips` / 筛选 chip 这一类。

发现页「搜索」按钮 `57x40` 也差 4px。

### 8. 设置页两个开关 52×32

`setAutoNext` / `setRemember` 实测 `52x32`。开关本体 32px 高，
在 MD3 里开关是 52×32 的标准尺寸，但**触控命中区应该扩到 44px 高**——
现在是靠 `.setting-row` 整行可点还是只有开关可点，需要确认；若是后者，32px 偏小。

---

## P2 · 打磨与一致性

### 9. 播放页「−15″ / +30″」10.5px

数字标签，10.5px 在 2x 屏上可读，但和周围 13px 的标题比层级差得太多。
建议 11.5px（与 `.pmeta` 一致），颜色已经是 `--on-surface-variant` 不用改。

### 10. 首页引导卡的「跳过引导」与主按钮同宽同高

`v2-home.png` 实测两个按钮各占一半、都是 44px 高，视觉权重接近。
「跳过引导」是次级动作，应该是文字按钮或降低视觉权重（描边/透明底），
把实心填充只留给「去发现节目」。

### 11. 本地文件页空态说明卡偏大

`v2-local.png` 实测：空态卡「还没有本地音频，导入文件夹会递归扫描 3 层内的音频文件。」
占满宽度、高约 80px，两行文字居中。上一轮 ⑲ 已把桌面端空态卡去边框，
手机端这张还带着底色块。建议去掉底色，改成纯文字居中。

### 12. 顶栏「设置」图标在所有页面都显示，包括设置页自己

`v2-settings.png` 实测：设置页顶栏右侧仍有一个「设置」图标（当前页就是设置）。
同页重复入口，建议在 `route === 'settings'` 时隐藏，或换成主题切换（手机端顶栏目前没有主题入口，
主题只能进设置页 → 外观与主题，四步）。

---

## 已确认没问题的（不用改）

- **暗色模式**：首页 / 播放页 / 收听模式页逐元素量，**0 处**低于 WCAG AA。
- **横向溢出**：8 个页面全部 `scrollW == clientW == 375`，越界元素 0。
- **320dp 窄屏**：设置页 12 个 chip 改 3 列网格后齐整，「关于」不再孤悬。
- **横屏 834×375**：左侧 nav rail 生效，5 个入口 + 「更多」竖排，内容区高度多出 64px。
- **更多面板**：2 列网格 + 三个快捷 chip，12 个目的地一屏放完，无滚动。
- **收听模式页**：分组、单选指示、图标、描述层级都清楚，是全应用做得最好的一页。
- **状态栏安全区 / 系统栏图标同步 / WebView 滚动条**：同上一轮，未回归。
- **底栏**：4 槽 + 「更多」，一级/二级目的地高亮正确。

---

## 建议动手顺序

| 批次 | 内容 | 理由 |
| --- | --- | --- |
| 1 | P0-2 #2、P0-3 #3 | 两个都是一行 CSS/一个守卫，漏网的 bug，风险极低 |
| 2 | P0-1 #1 | 传输条是使用时长最长的界面；`line-clamp` + `gap` + `.track` 高度三处改动 |
| 3 | P1-7 #7、P1-8 #8、P2-9 #9 | 触控与字号的残留，一次扫完 |
| 4 | P1-4 #4、P2-10 #10、P2-11 #11、P2-12 #12 | 纯布局与层级，preview 秒级验证 |
| 5 | P1-5 #5、P1-6 #6 | 首页引导卡要改交互（步骤可点），需产品确认 |

第 1–4 批全是 `player-mobile.css`（#3 另加 `07-routes-pages.js` 一行守卫），
走 `scripts/preview_mobile.mjs` 秒级验证，**不用出包**。第 5 批要改骨架结构，改完跑
`python scripts/build_player_js.py` 重建 `site/player/**` 并过 `tests/`。

## 仍然没验到的

1. **手机端主题是否生效**（上一轮 ⑭）——`preview_mobile.mjs --theme` 只改 `dataset.theme`，
   不走 `13-theme.js` 的注入，截图无法断言。要真机或写个走主题 API 的探针。
2. **真实内容下的密度**——所有页面是空态。播放页传输条的三行标题是靠本地一条真实单集验出来的，
   说明长标题、长列表、逐字稿下的表现还得在真机或有数据的检出里再看一轮。
3. **新增的四个 Kotlin 桥**（`CaptionOverlay` / `MediaActionReceiver` / `MediaBridge` / `ShareBridge`）
   本轮没看——它们是功能不是 UI，但 `CaptionOverlay` 是悬浮窗，位置与安全区值得单独验一次。

---

## 落地记录（2026-12-05）

| 项 | 结果 | 具体改动 |
| --- | --- | --- |
| P0-1 传输条 | ✅ | `.ptitle` clamp 3→2；`.pcontrols` gap 0→4；`.track` 高 44、用 `margin:-13px 0` 抵消布局高度（`#seek` 实测 52px 命中）；`−15″/+30″` 11.5px |
| P0-2 播放工具 | ✅ | `#dockToolsBtn` 40→44 |
| P0-3 folia 定位钮 | ✅ | 手机样式表补 `.folia-locate{display:none!important}`，不再挂在视口外 |
| P1-4 搜索重复框 | ✅ | 检验后确认只有一个输入框；像第二个输入框的是空态灰块。`#page-search .empty-line` 去底色，只留文字 |
| P1-5 引导卡占首屏 | ✅ | 三步改成按钮（整格可点，统一跳当前 route）；「跳过/去发现节目」那行换成一行说明 + 「不再提示」，卡高约 360→172 |
| P1-6 重复 CTA | ✅ | 「继续收听」空态去掉主按钮，只留「订阅后新单集会出现在这里」 |
| P1-7 chip 36px | ✅ | 后期覆盖块 `.online-chips/.tabs/...{min-height:36px}` 改为 `var(--tap)`；搜索按钮 40→44 |
| P1-8 开关命中区 | ✅ 复核 | 视觉仍是 MD3 52×32，但 `.switch::before{inset:-6px -4px}` 已把命中区撑到 44；`elementFromPoint` 在开关上沿 4px 命中开关，不改视觉 |
| P2-9 10.5px | ✅ | `−15″/+30″` 改 11.5px（与 `.pmeta` 一致） |
| P2-10 跳过按钮权重 | ✅ | 引导卡只保留一个 ghost「不再提示」，不再有同宽实心主按钮 |
| P2-11 本地空态卡 | ✅ | `#page-local .empty` 去底色，纯文字居中 |
| P2-12 设置页重复入口 | ✅ | `route=settings` 时隐藏 `#settingsTopBtn`；不换成主题入口——安卓端已锁定随包主题（`themeSwitch=false`） |
| ⑭ 手机端主题 | ✅ 结案 | 安卓端内置主题固定 `news`（不提供内置切换），但保留「外观与主题」与自定义主题编辑器，自建 `ct-*` 主题可用；与桌面主题解耦，主题不进数据同步（详见 `docs/handover.md` 同日「主题解耦」段） |

验证：`preview_mobile` 375/320/834×375 出图；`probe_touch` 在 discover/search/player 三页 `<44px` 为 0；
`#/player` 实测 `#seek=52`、`tools=44`、skip 字号 11.5px。MuMu（Android 15）debug 包装机复核：
长标题传输条两行（标题高 32px）、三个控件 44/48/44 且间隔 4px、工具键 44、进度命中 52；
设置页保留「外观与主题」（内置仅 `news` + 自定义编辑器）、顶栏设置图标在设置页隐藏。全量 Python 测试、`check_layers`、
`check_arch`、`check_theme_specificity` 全绿。
