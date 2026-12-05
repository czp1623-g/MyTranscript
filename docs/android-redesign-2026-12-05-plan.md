# 安卓端 UI 重构 · 落地计划

- 对应规格：`docs/android-redesign-2026-12-05.md`（下称「规格」）
- 对应原型：`prototypes/android-redesign-2026/index.html`
- 本文只回答三件事：先做什么、每批动哪些文件、每批怎么算做完。
- 结论先行：**先建“能量出来的验收回路”，再动壳，再动三段式 Sheet，最后才是页面。** 反过来做，每一批都只能靠肉眼判断对错。

---

## 0. 与代码现状的 7 处偏差（动工前先对齐）

规格是按设计意图写的，§8 的「现有实现」一列有 3 条已经过期，另外 4 条需要改成更准确的说法。**不修这些描述，第一批就会照着一份不存在的结构去改。**

| # | 规格说法 | 代码实际 | 影响 |
| --- | --- | --- | --- |
| 1 | §8「`body.player-open` + `#page-player` + `footer.dock` 三者合并」 | **没有 `#page-player`**。`player` 是一个路由，进入后复用阅读页：`#transcript` 是正文，`.dock` 是底部控制条，`body.player-open` 只是状态类（`07-routes-pages.js:116-117,142`，`05:openPlayerRoute`） | 三段式 Sheet 是**新建容器**，不是合并三个已有元素 |
| 2 | §8「电台只有列表，点一下弹 Toast」 | 电台**已经能播**：`20-radio.js:6-8` 写 `state.stream`，`radio.css:128` 起 `body.live-stream` 已隐藏进度条、上一集/下一集、快进快退 | 直播态是「补齐视觉」，不是「从零实现」 |
| 3 | §3.1/§2.3「迷你条」与现有 `mini-player` 混为一谈 | `.mini-player`（`base.html:450`）是**实时字幕小窗**，受 `player-open` 控制（`09:569-593`）；真正的迷你条是 `.dockpill`（`base.html:551`） | 两者职责不同，Sheet 档 0 只能接 `.dockpill` 的语义，字幕小窗要单独保留 |
| 4 | §2.1「全应用不出现滚动条」当作新增 | 基线已全局隐藏：`player.css:222` 与 `player-mobile.css:189-190` | 只剩「写成断言」这件事没做 |
| 5 | §1.1「搜索占底栏」 | 现状是 4 槽可配 + 固定「更多」，搜索在默认槽里（`17-mobile-nav.js:12-14,86-100`） | 改动成立，但删除槽位编辑会动到设置页与 localStorage 键 `myt-bottom-nav` |
| 6 | §6「首屏只放一张引导卡」 | 现有「三步开始用 MyTranscript」卡已在首屏，占掉上半屏；下面还跟着两个空态区块（390×844 实测截图） | 是「收口空态」而非「新增引导」 |
| 7 | §5.1「强调色取封面主色」 | 当前 `--accent` 完全由主题包决定（`13-theme.js`），没有取色算法 | 这是**新增能力**，要处理跨域封面、离线封面、取色失败回退 |

另外两条不是偏差，但会决定第一批怎么写：

- **主题骨架有 5 个区域**（`shell / topbar / home / reader-top / dock`），主题包可以整块覆盖，运行时缺锚点会回落到 base（`tests/test_skeletons.py`、`scripts/build_skeletons.py`）。重写外壳 = 同时动 7 套主题的假设。
- **7 套主题里有 6 套带 `-mobile.css`**（celadon 没有），基础层选择器权重一变，就可能被基础规则反压（见 AGENTS.md「状态规则悄悄输给基础规则」那条坑）。

---

## 1. 五条全局决策

| 编号 | 决策 | 理由 |
| --- | --- | --- |
| **D1** | 新壳只作用于 `html[data-ui="mobile"]`，桌面布局一行不动 | 桌面端已有独立评审与冒烟基线，混在一起无法判断回归来自哪一端 |
| **D2** | 手机端结构**仍可由主题覆盖**，但覆盖契约扩到新壳：新壳锚点写进 `REQUIRED_ANCHORS`，主题缺哪个区域就只回落哪个区域 | 保留主题的表现力（用户明确要求）；用「区域级回落」换掉「整页回落」，避免一份没跟上的主题包把整页打回旧结构 |
| **D3** | 三段式 Sheet 用**新分片 `21-mobile-shell.js`** 做状态机，旧 `.dock` 在手机端隐藏但保留 DOM | 桌面 `.dock` 仍是唯一播放控制；手机隐藏即可，不删节点，回滚成本最低 |
| **D4** | 阅读页**沿用 cue 渲染**，句级排版只改容器与 CSS，词 span 类名 `.wp-word` 不动 | `paintWords` / 高亮 / 词卡 / 实时跟随全部挂在 `.wp-word` 上，改类名等于重写四个子系统 |
| **D5** | 规格 §9 的 13 条验收**先写成脚本**，再开始改 UI | 没有脚本时，「命中区 48dp」「设置一屏放完」「无滚动条」都只能靠肉眼，返工不可控 |

### 已定（2026-12-05 确认）

1. **主题保留结构覆盖**：手机端结构继续允许主题包整块覆盖（`shell / topbar / home / reader-top / dock` 五个区域），不改成「主题只留变量」。代价是 B1.5 从「删结构」变成「6 份 `-mobile.css` + 主题结构模板逐个接到新壳」，估算 3 人日；**新增锚点必须支持区域级回落**，旧主题包缺锚点时只回落该区域，不能整页白屏。
2. **桌面布局完全不动**（D1 生效）。桌面只是新壳代码不生效，不改任何桌面选择器。
3. **「我的」只进手机底栏**，桌面侧栏分组与顺序维持现状。

---

## 2. 批次总览

| 批次 | 内容 | 关键文件 | 依赖 | 估算 |
| --- | --- | --- | --- | --- |
| **B0** | 验收基建：13 条变脚本 + 演示数据 | `scripts/check_android_shell.mjs`（新）、`scripts/preview_mobile.mjs`、`scripts/fixtures/` | — | 1.5 人日 |
| **B1** | 外壳：顶栏 A/B/C、固定 5 项底栏、迷你条槽位、`me` 路由 | `base.html`、`17-mobile-nav.js`、`21-mobile-shell.js`（新）、`player-mobile.css` | B0 | 2 人日 |
| **B1.5** | 主题结构适配：新壳锚点扩进骨架契约，6 套主题逐个接上新结构 | `13-theme.js`、`themes/*-mobile.css`、`scripts/build_skeletons.py`、`src/skeletons/a|b|c` | B1 | 3 人日 |
| **B2** | 三段式 Sheet 状态机（0/1/2 档 + 拖拽 + 返回键） | `21-mobile-shell.js`、`17-mobile-nav.js`、`player-mobile.css` | B1 | 2.5 人日 |
| **B3** | 档 1 播放页：封面/环境光/进度/主控/副控 | `21-mobile-shell.js`、`09-player-integration.js`、CSS | B2 | 2 人日 |
| **B4** | 档 2 阅读页：句级排版、当前句定位、传输条、侧栏 | `01-theme-reader-shell.js`、`05-*.js`、CSS | B2 | 3 人日 |
| **B5** | 五个一级页：首页 / 播客 / 电台 / 发现 / 我的 | `07-routes-pages.js`、`20-radio.js`、`base.html` | B1 | 3 人日 |
| **B6** | 统一列表模板 + 搜索页 + 节目/单集详情 + 左滑 | `07-routes-pages.js`、`16-mobile-gestures.js` | B5 | 3 人日 |
| **B7** | 设置：一级列表 + 二级子页 + 设置搜索 | `17-mobile-nav.js`、`base.html`、CSS | B1 | 2 人日 |
| **B8** | 状态与收尾：骨架屏/空态/Toast/无网/横屏/平板/动效 | 多文件 | B3–B7 | 2.5 人日 |

关键路径：**B0 → B1 → B2 → B4**。B5/B7 可与 B3/B4 并行（不同文件），但都要等 B1 的外壳类名定稿。

---

## 3. 逐批说明

### B0 · 验收基建（不改任何界面）

**目标**：把规格 §9 的 13 条变成一条命令；让没有 `data/` 分支的本地环境也能看到「有内容」的界面。

1. 抽 `scripts/lib/mobile-harness.mjs`：把 `preview_mobile.mjs` 里的「静态服务器 + Edge + CDP + UA + 等载入」抽出来，两个脚本共用。
2. 新增 `scripts/check_android_shell.mjs`，参数 `--route`（可重复）、`--size 390x844|360x640|600x900`、`--theme`、`--dark`、`--shot`、`--json`。断言：

| 编号 | 断言 | 实测方式 | 对应规格 |
| --- | --- | --- | --- |
| A1 | 横向零溢出 | `documentElement.scrollWidth === clientWidth`，且所有元素 `scrollWidth-clientWidth<=1` | §9-1 |
| A2 | 命中区 ≥ 48×48 | 对每个 `button/a/[role=button]/input[type=range]` 取 `getBoundingClientRect`，并对其中心与四边内缩 2dp 做 `elementFromPoint` 归属回验（避免 `.switch` 那种视觉 32、命中 44 的误判） | §9-2 |
| A3 | 首屏出现「继续收听」主卡 | 390×844 下主卡 `rect.top < 844-64` 且完整可见；新用户只允许一张引导卡 | §9-3 |
| A4 | 迷你条不占位 | 无播放内容时 `#mtMini` 不存在或 `hidden`，内容区底部留白 ≤ 8dp | §9-4 |
| A5 | 播放页四件套完整 | 390×844 与 360×640 下封面/标题/进度/主控均 `rect.bottom <= 屏高-底栏`，标题 ≤2 行 | §9-5 |
| A6 | 当前句在 30%–40% | 当前句 `rect.top / 内容区高` 落在 `[0.30,0.40]`；滚动后复测 | §9-6 |
| A7 | 一屏无重复目的地 | 同一屏内所有可点元素的 `data-route`/`href` 去重后，指向同一目的地的动作 ≤1 | §9-7 |
| A8 | 设置一屏放完 | 360×640 下 `#page-settings` 的 `scrollHeight <= clientHeight + 1` | §9-8 |
| A9 | 暗色对比度 | 取所有可见文本节点的 `color` 与最近不透明背景，按 WCAG 算比值：正文 ≥4.5、≥24sp 或 ≥19sp/700 的 ≥3 | §9-9 |
| A10 | Sheet 可拖拽关闭且无残留 | 拖 120dp 关 → `hidden` 且 `transform/translate` 为空；三档拖拽各一次 | §9-10 |
| A11 | 底栏 5 项 | 360×640 下每项命中区 ≥48×48、标签 `white-space:nowrap` 且 `scrollWidth<=clientWidth` | §9-11 |
| A12 | 直播态无快进/无倍速 | `body.live-stream` 下不存在 `#seek`（或 disabled）、`[data-cta=speed]`、章节、译文、下载入口 | §9-12 |
| A13 | 无滚动条但仍可滚 | 遍历 `overflow:auto/scroll` 元素：`offsetWidth-clientWidth===0`、`offsetHeight-clientHeight===0`；同时至少一个容器 `scrollHeight>clientHeight` 且能 `scrollTop` | §9-13 |

3. 新增 `scripts/fixtures/demo-show.json`：1 个节目、12 集、1 集 40 个 cue（含中英与词级时间）。`preview_mobile.mjs` 加 `--demo`：用 `Page.addScriptToEvaluateOnNewDocument` 预置订阅/进度/队列到 localStorage，并拦截 `fetch` 返回 fixture；这样 `#/home`、`#/player`、`#/queue` 都有内容。
4. 跑一遍现状，把红项记进 `docs/android-shell-baseline.md`：当前 390×844 首页横向零溢出（实测 `scrollWidth === clientWidth === 390`），A2/A9 预计会红（大量 36–40dp 按钮与小号低对比文字），由脚本实测填表，作为「只许降不许升」的基线。

**门禁**：`node scripts/check_android_shell.mjs --route home --size 390x844` 能出 PASS/FAIL 与实测值；把 A1 故意改坏（临时加 `width: 104vw`）能红并指出元素。

**产出**：一条命令、一份基线表、一份 demo fixture。**不产出任何界面改动。**

---

### B1 · 外壳

**目标**：规格 §2 的顶栏 / 底栏 / 内容区 / 迷你条槽位，先立骨架，页面内容仍是旧的。

- `src/skeletons/base.html`
  - 新增 `#appTop`（三种形态共用：`data-top="large|bar|search"`，左侧返回/标题、右侧 ≤2 个图标键），放在 `.app` 内、`.main` 之前。
  - 新增 `#mtMini` 占位容器（B2 才真正渲染，B1 只保证不占位）。
  - `#page-me` 新页面骨架（快捷行 + 资料/数据/工具/设置四组空槽，B5 填内容）。**放在 `shell` 区域之外**：主题整块覆盖 shell 时也不会丢这一页。
- `src/player-js/17-mobile-nav.js`
  - `NAV_DESTS` 收敛为 5 个目的地：`home / library / radio / discover / me`；删 `BOTTOM_KEY`、`BOTTOM_SLOTS`、`renderNavSlots/bindNavSlots`，设置页的槽位编辑器随之删除。
  - `sheetHTML()` 只保留「添加 RSS」与插件组；`syncMoreActive` → `syncNavActive`（选中态由 `data-route` 决定，含 `me`）。
  - `handleAndroidBack` 保持原样（B2 再插一层降档）。
- 新增 `src/player-js/21-mobile-shell.js`：顶栏标题与折叠（滚动 >24dp 时 28sp→20sp，仅 `data-ui=mobile`）、页面标题来源 `PAGE_NAMES`、搜索入口统一跳 `#/search`。
- `src/player-js/05-transport-transcript-nav.js`：`PAGE_NAMES` 加 `me: '我的'`，`BACK_PAGES` 加 `me`。
- `src/player-js/07-routes-pages.js`：`renderPage` 分发 `me` → `renderMe`（B1 只渲染占位）。
- `scripts/build_skeletons.py` 重跑 → `site/skeletons-defaults.js`。
- `site/player-mobile.css` 新增「§03 外壳（2026-12 重构）」整段，类名统一 `mt-` 前缀；旧 `.mobile-bottom` 规则在同段内被覆盖，不改旧段（减少 diff 噪声）。
- 局部存储：`myt-bottom-nav` 不再读取；在 `15-store` 里登记一次性废弃键（不迁移、不删除，避免用户回退旧版时丢配置）。

**门禁**：A1/A2/A4/A11；`python tests/test_skeletons.py`、`test_player.py`、`test_layers.py`、`test_arch.py`；390×844 与 360×640 各 5 个路由截图（home/library/discover/radio/me）。

---

### B1.5 · 主题结构适配（保留主题覆盖）

**目标**：主题包继续能定义手机端结构；新壳的锚点进契约，6 套主题逐个接上，没跟上的只回落单个区域。

- `scripts/build_skeletons.py`：`REQUIRED_ANCHORS` 增加新壳锚点（`topbar`：`mtTop` / `mtTopTitle` / `mtTopActions`；`shell`：`mtScroll` / `mtMini`；`dock`：`mtNav` 五项容器）。区域仍是原来 5 个，不新增区域，避免 `a|b|c` 三份变体全部重做。
- `13-theme.js`：骨架自检从「缺锚点整页回落」改成**区域级回落**（缺 `topbar` 只用 base 的 topbar，其余区域仍用主题的）；`STRUCTURE_VERSION` +1 触发一次重建。
- `src/skeletons/a|b|c`：三份主题变体按新锚点补齐结构；`site/skeletons-defaults.js` 重建。
- `themes/*-mobile.css`（6 份，celadon 无）：把手机端结构选择器改成新壳类名（`mt-` 前缀），颜色/字体/壁纸规则保留；主题里不再写死 `.dock`/`.mobile-bottom` 的位置假设。
- 规格 §5.1 的「强调色跟随封面」作为**运行时变量**注入（`--accent-runtime`），主题只提供默认值，避免主题与播放状态互相覆盖。

**门禁**：`python tests/test_skeletons.py`（含三份变体拼装一致性）+ 新增「区域级回落」用例；`node scripts/check_theme_specificity.mjs` 退出码 0；7 主题 ×（home、settings、player）截图抽查；`python tests/test_custom_themes.py`、`test_theme_lock.py`。

---

### B2 · 三段式 Sheet（状态机先行）

**目标**：档 0/1/2 的容器、拖拽、路由与返回键；三屏内容先放占位，B3/B4 填。

- `21-mobile-shell.js`
  - 纯函数 `detentAfter({from, dy, velocity, height})`：上滑过 25% 或速度 >0.6 升档，下滑过 15% 或速度 >0.6 降档；单测覆盖 12 个边界。
  - DOM 一次性建好：`#mtSheet > #mtHandle + #mtPlayer + #mtReader`，`#mtSheet[data-detent="0|1|2"]`，档 0 时 Sheet 收起、只显示 `#mtMini`。
  - 拖拽复用 `19-motion-physics` 的 `fingerVelocity / motionTranslateSpring / dragClosesSheet`，不新写弹簧。
- 路由与返回
  - `#/player` → 档 1；`#/player?t=` 保持深链，档 2 定位到该句（B4 接）。
  - 返回键顺序：`overlay → Sheet 降档 → 路由后退`（在 `17` 的 `handleAndroidBack` 最前面加一次 `mtSheetBack()`；返回 `false` 才继续原逻辑）。
  - 关闭 Sheet 不等于停止播放；迷你条仍在。
- `site/player-mobile.css`：手机端 `html[data-ui=mobile] .dock { display:none }`，`.dockpill` 退役（其 DOM 保留，B2 后由 `#mtMini` 接管）。

**门禁**：A5（占位也要求布局尺寸对）、A10、A12；`python tests/test_motion_physics.py`；真机（MuMu，360dp 竖屏）走一遍「首页点播放 → 上滑 → 返回键逐层退出」并录屏。

---

### B3 · 档 1 播放页

- 封面 240dp + 环境光：`coverAccent(url)` 用 `createImageBitmap` + 32×32 canvas 取平均色，`crossOrigin='anonymous'` 失败或透明封面回退朱红；结果写 `--accent-runtime`，播放页与迷你条共用。
- 进度：轨道 4dp，命中区用 44dp 高的透明 `::before` 撑到 48；章节刻度 2dp；拖动气泡显示时间 + 该处句子（复用 `seekPreviewAt`）。
- 主控 72dp、副控 8 个胶囊（倍速/睡眠/章节/队列/翻译/下载/分享/收藏），横向滚动隐藏滚动条。
- 窄高（<700dp）封面 180dp、副控只留图标。

**门禁**：A2/A5；`python tests/test_player.py`；出一次 release APK，真机确认封面/取色/进度拖动/副控滚动，并看 `dumpsys media_session` 播放仍在。

---

### B4 · 档 2 阅读页（本设计的核心）

- `01-theme-reader-shell.js` 的 `renderCues` 改为句块：
  - `<article class="mt-sentence" data-cue="i">` 内含 `<p class="mt-en">`（词 span `.wp-word` 原样保留）与 `<p class="mt-zh">`。
  - 逐词 span 数量不变 → `paintWords`、高亮、词卡、实时跟随、`wpWordSpans` 全部不需要改选择器。
- 当前句：左侧 3dp 竖条、19sp、4% 强调底色；定位改为「内容区 35%」而不是居中（`scrollIntoBox` 增加 anchor 参数，默认仍居中，避免影响桌面）。
- 上下文透明度、已听/未听两档、点句跳播、点词开词卡、长按出工具条（现有 `selTools` 接上）。
- 底部传输条 56dp；下拉 >80dp 回档 1；右滑面板（笔记/书签/生词/剧集）复用现有 rail 数据源。
- 译文三种显示方式复用 `syncTranslateSettings`，只改 CSS 类。

**门禁**：A6；词卡/高亮/实时跟随/剧集栏四个回归用例；`python tests/test_player.py`、`test_skeletons.py`。

---

### B5 · 五个一级页

- 首页：继续收听主卡（横向，露边 40dp）→ 今日新单集（≤5 条，右上进收件箱）→ 队列预览（≤3）→ 本周收听（一行）→ 推荐。空区块整块不渲染；新用户只留引导卡。
- 播客：内联过滤 + 三视图（网格/列表/分类）+ `＋` 动作面板（RSS/内置源/OPML 进出）。
- 电台：正在直播卡（不可拖的节目进度）、我的电台行、收藏 ★；直播参数沿用 `20-radio.js`。
- 发现：搜索框 + 分类芯片 + 排行榜 + 精选；输入即查、回车全网，结果替换下方内容。
- 我的：本月数据卡 + 快捷行 4 项（收件箱/队列/历史/下载）+ 资料/数据/工具/设置分组。

**门禁**：A1/A3/A7；5 路由 × 2 尺寸截图（`--demo` 有内容态 + 空态各一组）。

---

### B6 · 列表模板 / 搜索 / 详情

- 统一 `listPage({title, groups, filterChips, row, actions})`，收件箱/队列/历史/收藏/书签/笔记/生词/下载/本地共用；队列首条固定「正在播放」、其余可拖排序、底部清空。
- 左滑动作：`16-mobile-gestures.js` 增加行级 `swipeRows()`（只做位移与动作揭示，不做惯性），动作集按页面配置；长按出同一菜单。
- 搜索页：顶栏 C + 作用域芯片（全部/节目/单集/文字稿/生词）+ 分组结果 + 文字稿命中跳句；`#globalSearch`、`#heroSearch` 统一跳 `#/search?q=`。
- 节目详情 / 单集详情按 §4.6/§4.7；「有文字稿」标记不再被 `subs-off-hide` 隐藏。

**门禁**：9 个列表路由 × 390/360；A2/A7；深链 `#/search?q=…`、`#/player/slug/ep?t=…` 可用；`test_player.py`。

---

### B7 · 设置

- 一级页：由现有 13 个 pane（`SETTINGS_PANE_NAMES`）生成「图标 + 名称 + 当前值摘要 + 箭头」列表；点进 `#/settings/<key>`。
- 二级页：把对应 pane 的内容搬进独立页面（DOM 不复制，只做显隐与标题），破坏性操作置底红色。
- 设置搜索：实时过滤一级项并直接列出命中控件。
- 保留 `myt:settings` 事件与插件深链（`字幕与阅读设置`）→ `#/settings/reader`。

**门禁**：A8（360×640 一屏、不滚）、A2；`python tests/test_theme_lock.py`、`test_custom_themes.py`；旧深链三条用例。

---

### B8 · 状态、动效与横向形态

- 骨架屏（与主题自带骨架共存：主题有 skeleton 用主题的，没有用新默认）、空态、无网 32dp 条幅、加载失败行内重试、播放失败迷你条感叹号、文字稿生成中、同步指示。
- 动效：Sheet 弹簧、列表错峰进场、底栏指示条、封面切集、共享元素封面过渡；`prefers-reduced-motion` 全部降为 120ms 淡入。
- 横屏：≥600dp 左 42% 封面/控制，右 58% 常驻文字稿；平板 ≥840dp 三栏（左 rail 96dp / 中列表 / 右播放+文字稿）。

**门禁**：§9 全 13 条在 390×844、360×640、600×900、900×1200 四种尺寸全绿；全量 `tests/`；`check_layers` / `check_arch` / `check_theme_specificity`；release APK 真机走一遍 13 条。

---

## 4. 门禁汇总（每批都要跑的最小集合）

```bash
# 手机形态截图 + 断言（B0 起）
node scripts/check_android_shell.mjs --route home --size 390x844 --shot D:/tmp/rd/home.png

# 播放器脚本分片 → 站点产物（改 src/player-js 后必跑）
python scripts/build_player_js.py

# 层边界与依赖
python scripts/check_layers.py
python scripts/check_arch.py

# 骨架 / 播放器 / 主题
python tests/test_skeletons.py
python tests/test_player.py
python tests/test_theme_lock.py
python tests/test_custom_themes.py

# 主题状态样式不能输给基础规则
node scripts/check_theme_specificity.mjs
```

只在改 Kotlin / Rust / 构建脚本或交付前出包；纯 CSS 一律 `preview_mobile`，避免 2 分钟一轮。出包前记得 touch `apps/windows/src-tauri/build.rs`（否则 `site/**` 改动不会重新嵌进 `.so`）。

---

## 5. 风险登记

| 风险 | 触发方式 | 处置 |
| --- | --- | --- |
| 外壳重写撞主题骨架（5 区域 + 锚点 + 3 套变体 + 6 份 mobile css） | 任何 `base.html` 区域结构变化 | B1 只改 `shell` 区域并保留全部 `data-anchor`；B1.5 把新锚点并入契约、自检改区域级回落、三份变体与 6 份 mobile css 同步；`build_skeletons.py --check` 进 tests |
| 三段式 Sheet 与返回键/深链互相打架 | 路由 `#/player` 变成「档位」而非页面 | B2 先写纯函数单测，再挂 DOM；深链 `?t=` 与 `body.player-open` 兼容到 B8 再删 |
| 阅读页句级重排打断词级高亮 | `.wp-word` 选择器或层级变化 | D4：只换容器，不动 span 类名；B4 用例覆盖词卡/高亮/跟随 |
| 直播态被点播控件污染 | Sheet 复用后忘关倍速/章节 | A12 作为硬门禁；`body.live-stream` 复用现有类 |
| 主题规则被基础规则反压 | 新增 `.mt-*` 与你主题同权重、基础层后出现 | 同前缀 + 顺序；`check_theme_specificity` 兜底 |
| 本地没有 `data/`，界面全是空态 | 稀疏检出只留 main | B0 的 `--demo` fixture；真实数据只在真机/线上验收 |
| 出包慢、`build.rs` 缓存不重跑 | 只改 `site/**` 直接打包 | 纯 CSS 走 preview；交付前 touch `build.rs` 并核对 `.so` 时间戳 |
| 触控目标「量不准」 | `.switch` 视觉 52×32、命中 44 | A2 用 `elementFromPoint` 回验，不按 border box 判 |

---

## 6. 提交边界

- 每批一个提交，提交信息前缀 `feat(android-ui):`，**只含手机形态改动**；桌面端文件不动时 diff 里不应出现桌面选择器。
- B0/B1.5 是基础设施与主题适配，单独提交，方便回滚。
- 不 push、不建 tag（按 AGENTS.md 金科玉律 1）。
- 开工前需要把当前工作区那 28 个未提交文件收成一个检查点，否则 B1 的 diff 会和悬浮字幕/platform caps 的改动混在一起，回滚时无法只退 UI。

---

## 7. 规格文档需要顺手修的 3 行

不属于代码批次，但建议在 B0 一起改，避免后来人再照着过期描述施工：

1. §8 第一行：`#page-player` → 「`player` 路由 + `#transcript` + `.dock`」。
2. §8 直播态那行：「只有列表，点一下弹 Toast」→「已可播放，`body.live-stream` 已隐藏进度与上下集，缺视觉与节目单」。
3. §2.1 滚动条段落：改为「基线已全局隐藏（`player.css:222`），此处是把验收落成脚本」。

---

## 8. 实施状态（2026-12-05 收口）

`node scripts/check_android_shell.mjs` 当前 **44/44 通过**（A1–A32，含 6 套主题包横扫、四种尺寸 × 六个路由的横向零溢出）。

| 批次 | 状态 | 落地方式 / 与计划书不同的取舍 |
| --- | --- | --- |
| B0 | 完成 | `scripts/lib/mobile-harness.mjs` + `check_android_shell.mjs` + `fixtures/demo-state.json` + `preview_mobile --demo`。 |
| B1 | 完成 | 五项固定底栏（`home/library/radio/discover/me`）、`me` 路由、`21-mobile-shell.js`、`#page-me` 与 `#mtHomeHead` 放在骨架区域外。 |
| B1.5 | 完成 | 没有把新锚点塞进 `REQUIRED_ANCHORS`（新壳节点由运行时补齐），改为**区域级回落**；6 套 `-mobile.css` 不动结构、只吃颜色；`ct-pack-<slug>` 才是包 id。 |
| B2 | 完成（简化） | 不新建 `#mtSheet` 三档容器：沿用现有「更多」面板，把 `bindSheetDrag` 换成三档（`SHEET_DETENTS [0,.34,.62]`）+ `detentAfter()` 纯函数单测；返回键先降档再退页。 |
| B3 | 完成（简化） | 播放页不新开 `#page-player`：封面缩略进 `#readerTop`，`coverAccent()` 24×24 采样写 `--accent-runtime`，跨域读不到像素时回落主题色；进度条命中 48dp。 |
| B4 | 完成 | 只改容器与 CSS（`.cue` / `.word` 类名不动），当前句贴内容区 35%（`scrollIntoBox(el,'anchor')`，桌面仍是居中/贴边）；未听句淡到 72%。 |
| B5 | 完成（CSS 为主） | 五个一级页统一大标题层级、动作条横滑、卡片节奏、电台/发现的结构化样式；首页/我的内容结构沿用既有分区。 |
| B6 | 完成 | 统一列表行（64dp、分隔线、按下状态）、空态中置；**左滑动作**（`16-mobile-gestures.js`）复用行里已有的那枚按钮：队列=移除、收藏=取消收藏、收件箱=忽略、书签/下载=删除，红块 88dp，左滑过程无过渡、松手 200ms 归位。 |
| B7 | 完成 | 设置改「一级列表 13 行（名称 + 摘要 + 箭头）+ 二级页」；点进任意分组独占面板，返回条与系统返回键都退回列表；桌面分组映射（`reader/study/models` → `plugins`）时以实际打开的分组为准。 |
| B8 | 完成 | 骨架呼吸、减少动态、横屏矮屏封面 28dp、四尺寸 × 六路由零溢出；**离线条** 32dp（`body.mt-offline` 给内容区让位）、**封面共享元素过渡**（点单集进播放页，封面从列表位置长到顶栏缩略，420ms）。**未做**：平板三栏重排（现有左轨 + 双栏阅读已够用）。 |

已知遗留（不影响验收）：

- 本地没有 `data/` 分支，所有「有内容」的界面只能靠 `--demo`；播放页/阅读页的真机数据态需要在出包后确认。
- 设置里 `文字稿与字幕 / AI 接口 / 模型管理` 三行在字幕插件关闭时会落到「插件」页（桌面既有行为）；手机端已按实际打开的分组显示返回条。
- **平板三栏重排**（左 rail 96 / 中列表 / 右播放+文字稿）未做：现有左轨 + 双栏阅读已覆盖平板主场景，真要拆三栏得重排 `player-open` 的 DOM 顺序，风险高于收益，留作独立议题。
- 左滑动作的「撤销」Toast 未做：动作直接执行（与桌面按钮一致），没有二次确认；若要做撤销，需要给队列/收藏各存一份快照。
- `python -m unittest discover` 有 1 条与本次无关的串扰失败（`test_pipeline_config.RssCacheTests` 单独跑通过，全量跑时 `sys.modules['feedparser']` 被别的用例替换）。

