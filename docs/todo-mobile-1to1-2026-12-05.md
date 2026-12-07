# 手机端对齐原型：跟踪表（2026-12-05）

把手机版 UI（`data-ui="mobile"` 的 WebView 渲染）对齐到
`prototypes/android-redesign-2026/` 的逐项清单。**本文件是当前状态的记录**。

- 对照物：`prototypes/android-redesign-2026/index.html` + `design.css` + `screens.css`
- 被测物：`site/player.html` 手机形态（`scripts/preview_mobile.mjs`）
- 上一轮审计：[docs/review-mobile-vs-prototype-2026-12-05.md](review-mobile-vs-prototype-2026-12-05.md)
- 复核日期：2026-12-06（第六轮：修复后复测；第七轮：点击无效清单；第十一轮：动效层移植）

## 严重度

| 级别 | 含义 |
| --- | --- |
| P1 | 结构 / 信息架构不一致，一眼不是同一页（含文案张冠李戴） |
| P2 | 尺寸、位置、层级、控件形态明显不同 |
| P3 | 令牌 / 字重 / 1~2px 级微差 |

当前计数：**P1 0 · P2 1 · P3 10**（63 项历史项已全部落地；第六轮复测新增 11 项差异，
见文末「2026-12-06 第六轮」；其中 3 项属「原型有、本仓库无数据/能力」或刻意保留）。

**行为面另一张表**（点了没反应，不属视觉差异）：**P1 0 · P2 0 · P3 0**（原 P1 1 · P2 4 · P3 3，
8 项已于同日修完，见文末「第八轮」）；「整个左滑手势层选不到节点」也已处置——整段删掉，
见文末「第十轮」。

## 怎么复现对照

```bash
# 原型（390×844 @2）
node prototypes/android-redesign-2026/shot.mjs --q "only=phone&state={\"route\":\"home\"}" D:/tmp/pv/proto-home.png

# 当前实现（本地没有 data/ json/，要加 --demo 才不是全空态）
node scripts/preview_mobile.mjs "#/home" D:/tmp/pv/cur-home.png --demo
```

`--demo` 只影响数据，不影响布局判定；纯数据差异（封面、集数、日期、电台列表为空）
不计入本表。CSS/布局改动用 `preview_mobile.mjs` 验证即可，不需要出包。

## 改动落点约定

- 结构 / 绘制逻辑：改 `src/player-js/21-mobile-shell.js`，再跑 `python scripts/build_player_js.py`；
  **不要手改 `site/player/21-mobile-shell.js`**（会被覆盖，测试也会打回）。
- 样式：改 `site/player-mobile.css`。该文件是多轮追加的，新规则集中在末尾「44.」段，
  同一选择器以最后一条为准。
- 动了选择器结构要跑 `node scripts/check_ui.mjs --launch --diff`；
  新增/改状态样式要跑 `node scripts/check_theme_specificity.mjs`。

---

## 一、全局壳

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 迷你播放器播放键 | 透明 40×40（回转15s + 播放） | 透明 40×40 两枚，图标 20 | 44.4 |
| ✅ | P2 | 底栏背景 | `bg 82%` + `blur(24) saturate(1.4)` | 同值，顶边 1px 发丝线 | 44.1 |
| ✅ | P2 | 底栏图标 | 23×23；选中 `scale(1.06)`+2.1 | 23 / 选中缩放 + 加粗 | 44.1 |
| ✅ | P2 | 详情页顶栏标题 | `.nb-title` 17/650 | 17/650 | 44.2 |
| ✅ | P3 | 底栏选中字重 | 650 | 650 | 44.1 |
| ✅ | P3 | 迷你播放器容器 | `--s2` + `--shadow-md` | `--surface-1`（浅色即 #fff）+ 两级柔和投影 | 44.4 |
| ✅ | P3 | 首页日期文案 | `12月5日 周六` | `WEEKDAY` 改短名 | `21-mobile-shell` |
| ✅ | P3 | 次级文字色 | `--t3` #918E88 | 令牌同值（`--variant`），列表副信息统一用它 | 已核对 |
| ✅ | P3 | 二级表面色 | `--s2: #FFFFFF` | 见「刻意保留」：`--surface-2` 仍是 #F7F5EF | 44 段说明 |

## 二、首页 home

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P3 | 区块纵向间距 | 约 28 | `.mp-sec` margin-top 28 | 已一致 |

hero（pad14 / r22 / cover88 / title17-650）、今日新单集行（透明底、minH72、44 灰圆播放键）
已一致，**不要动**。

## 三、资料库 library

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P3 | 网格卡底部留白 | 与原型等高 | body 底部 18 + 安全区 | 44.12 |

## 四、发现 discover

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 分类 chip 默认选中 | 首枚「科技」黑底 | `discChip='科技'`，无该分类条目时回落全量 | `21-mobile-shell` |
| ✅ | P2 | 「精选合集」首屏可见 | 首屏可见 | 标题在首屏内，排行榜横滑不再被 chip 清空 | 同上 |

## 五、电台 radio

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 直播卡形态 | r22、pad14、阴影 + 径向光晕、64 logo | 同形态；台标 64 r18 | 44.6 |
| ✅ | P2 | 直播卡标题 | 18/700 | 18/700 | 44.6 |
| ✅ | P2 | 多余元信息行 | 无 | 去掉 `AAC · 128kbps`，改「分类」一行 | `radioTagLine` |
| ✅ | P3 | 电台列表行 | 52 logo、15 名称、三行 | 52 logo；名称 15/600 + 分类 + 国家 | 44.6 |

## 六、我的 me

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P3 | 四宫格瓦片 | 内容驱动约 80 高 | 去掉 min-height，padding 12/4/10 | 44.12 |

柱图「细虚线」是只有一天有数据（3px 高），**不是布局问题**。

## 七、设置 settings

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P3 | 行内字体/颜色 | 名称 15/500、值 13 | 同值 | 44.12 |

结构已 1:1（`.mp-setlist` margin 4/20、行高 60、pad 10/14、图标 34×34 r11）。

## 八、统计 stats

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P2 | 「年度回顾」形态 | 横滑 208px 年份卡 | `.st-ycard` 208 横滑（月份 / 小时 / 集数） | `21-mobile-shell` + 44.9 |
| ✅ | P3 | 指标瓦片容器 | 阴影 | 去边框，改两级柔和投影 | 44.9 |

指标瓦片 22/700、标签 12、gap 10，条形区 pad7 / 轨道 10 / 名称 96 已对齐。

## 九、搜索 search

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 过滤 chip 默认选中 | 「全部」黑底 | 默认 `all`，首枚带 `on` | 已一致 |
| ✅ | P2 | 搜索框高度 | 导航内 42 | `height: 42px` | 44.10 |
| ✅ | P2 | 最近搜索标题 | 16/600 | `.ms-term` 600 16 | 44.10 |
| ✅ | P2 | 「试试搜索」chip | 36 高 | 36 | 44.10 |
| ✅ | P3 | 聚焦边框 | 1.5px 内嵌主色 | inset 0 0 0 1.5px（无外发光） | 44.10 |

## 十、队列 queue

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P2 | 「清空」位置 | 顶栏右侧 | `.mt-topact` 在顶栏，点击走统一分发 | `21-mobile-shell` |
| ✅ | P2 | 正在播放卡封面 | 52 | 52 r14，底色 `accent 9% + s1` | 44.5 |
| ✅ | P2 | 队列行 | 透明行 + 48 封面 + 拖拽把手 | 透明行、48 r12、六点把手、关闭图标 | 44.5 |
| ✅ | P3 | 空态/提示卡 | 无边框 `card pad` | 去边框，白卡 + 柔和投影 | 44.5 |
| ✅ | P3 | 排序/删除控件 | 拖拽图标 + 关闭 | 六点把手 + `i-close` | 44.5 |

## 十一、历史 history

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 分段 chip | 全部 / 今天 / 本周 | 三枚 chip + 选中态 | 已落地 |
| ⚠ | P3 | 日期分组头 | `12月4日` 等（绝对日期） | 今天/昨天/M月D日（相对） | 见第六轮 |
| ✅ | P1 | 行形态 | 透明行 + 48 + 44 播放 | 同 | 已落地 |
| ✅ | P2 | 顶栏动作文案 | 「清除」 | 顶栏右侧 15/500 | 已落地 |
| ⚠ | P2 | 三张统计卡 | 本月听完 / 本月时长 / 连续收听 | 视觉同值（22/700、pad 14/12、r16、阴影），但三张卡的指标不同 | 44.9 + 第六轮 |

## 十二、收藏 favorites

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 分段 chip | 全部 / 节目 / 单集 | 三枚（节目档暂无数据） | 已落地 |
| ✅ | P1 | 日期分组头 | 有 | 按进度时间分组 | 已落地 |
| ✅ | P2 | 空态/列表形态 | 分组透明行 | 同 | 已落地 |

## 十三、笔记 notes

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 整页信息架构 | chip + 引用卡 + 右上「+」 | 列表形态；点「+」弹出原快速记录表单（底部面板 + 遮罩），保存后回列表 | `paintNotesMobile` / 44.11 |

方向决定：**跟原型走列表**，表单作为「+」的二级面板保留（原有能力不丢）。

## 十四、本地 local

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 导入入口 | 顶栏「导入」+ 空态单个按钮 | 顶栏「导入」；空态只留「导入文件夹」，去掉主色「清空列表」 | `paintLocalMobile` |
| ⚠ | P3 | 空态容器 | 无卡片、居中、56px 纯描边图标 | 无卡片：84 实心圆底 + 标题 + 说明 + 柔和按钮（第六轮） | 44.11 |

## 十五、收件箱 inbox

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 分段 chip | 全部 / 未听 / 有文字稿 | 同 | 已落地 |
| ✅ | P1 | 行形态 | 日期分组透明行 | 同 | 已落地 |
| ✅ | P2 | 日期分组 | 有 | 有 | 已落地 |
| ✅ | P3 | 「清空」位置 | 顶栏 | 顶栏右侧 | 已落地 |

## 十六、下载 downloads

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 页面标题 | 「下载」 | 顶栏「下载」 | 已落地 |
| ⚠ | P3 | 存储用量卡 | 已用空间 / 8 GB + 粗进度条 | 已用/配额 + 6px 条；多一行「N 集 M 节目」（第六轮） | `paintDownloadsMobile` |
| ✅ | P2 | 搜索框 | 无 | 已删（旧页整体隐藏） | 44.11 |
| ✅ | P2 | 刷新按钮 | 顶栏图标 | 顶栏 `i-refresh` 图标键 | 44.3 |
| ✅ | P2 | 行形态 | 日期分组透明行 | `mtGroupRows` + 48 行 | 同 |
| ✅ | P3 | 空态文案 | 见原型 `dl` | 「还没有下载到本机的单集…离线也能听」 | 同 |

## 十七、书签 bookmarks

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 页面标题 | 「书签」 | 顶栏「书签」 | 已落地 |
| ✅ | P1 | 空态文案 | 书签措辞 | 引用卡列表 + 「还没有书签。阅读页点 ☆ 收藏当前句…」 | `paintBookmarksMobile` |

注：书签路由依赖字幕插件；插件关闭时 07 会跳回收藏页（原生行为，未改）。

## 十八、节目 podcast

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P2 | 封面尺寸 | 104×104 | 104 r22 | 44.7 |
| ✅ | P2 | 元信息来源 | 主播 + 更新频率 | `author · frequency`，缺失才回落分类 · 集数 | `podMetaLine` |
| ✅ | P3 | 标题字重 | 20/700 | 700 | 44.7 |
| ✅ | P3 | 单集卡 | r18 + 阴影、pad14 | 同 | 44.7 |

## 十九、单集 episode

| ☐ | 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- | --- |
| ✅ | P1 | 文字稿预览卡 | 三行 + 读全文 | 同（无 transcript 整段不渲染） | 已落地 |
| ✅ | P1 | 节目简介卡 | 有 | 「节目说明」卡 | 已落地 |
| ✅ | P2 | 封面圆角 | 26 | 26 | 44.8 |
| ✅ | P2 | chip 高度 | 36 | 36 | 已一致 |
| ✅ | P3 | 章节卡 | 恒显示 | 恒渲染，无数据时给「这一集没有标注章节」 | 44.8 |

---

## 刻意保留（与原型不同的两处，理由）

1. **`--surface-2` 仍是 #F7F5EF**（原型 `--s2` 是 #FFFFFF）：手机端大量 `:active` 状态
   用 surface-2 当按下底色，改成纯白后按压反馈消失。视觉上只在「按下瞬间」出现，
   不做替换。
2. **书签页没有分享图标**：本仓库没有书签导出能力，加图标会变成死按钮；原型该图标
   对应的是导出动作，功能缺席时不画。

## 收尾检查

```bash
python scripts/check_layers.py
python scripts/check_arch.py
node scripts/check_theme_specificity.mjs
python -m unittest discover -s tests
```

---

## 2026-12-05 第五轮·本轮落地

结构（`src/player-js/21-mobile-shell.js` → `python scripts/build_player_js.py`）：

- 新增 `mtNoteCard()` / `mtRowOf()`，以及四个二级页的手机版绘制：
  `paintDownloadsMobile`（存储卡 + 日期分组行 + 顶栏刷新）、
  `paintLocalMobile`（顶栏导入 + 无卡片空态）、
  `paintNotesMobile`（chip + 引用卡 + 顶栏「+」，表单收进底部面板）、
  `paintBookmarksMobile`（引用卡 + 空态文案）。
- 队列整页改成「正在播放卡 + 透明行 + 提示卡」，清空移到顶栏。
- 电台直播卡换成原型形态；列表行改三行（名称 / 分类 / 国家），台标 52。
- 统计年度回顾改 208 横滑卡；瓦片改阴影。
- 节目页封面 104、元信息改主播 + 频率；单集页封面 26、章节恒显示。
- 发现页默认选中「科技」；排行榜不再被 chip 过滤清空。
- 首页日期改「周六」；新增顶栏 `.mt-topact` 统一点击分发（清空/清除/刷新/导入/新建）。

样式（`site/player-mobile.css` 末尾「44.」段）：

- 底栏毛玻璃 + 图标 23 + 选中缩放加粗；迷你条改透明图标键 + 阴影卡。
- 搜索框 42 高、1.5 内描边；最近搜索 16/600。
- 下载/笔记/书签/本地页隐藏旧桌面 DOM，只留手机版正文。

回归：`check_layers` / `check_arch` / `check_theme_specificity` / `unittest discover`（640 OK）全绿。
`check_ui --launch --diff` 在本机稀疏检出下 7 项失败（主题卡缺失、dock 隐藏），与本次改动无关。
改动未提交。

---

## 2026-12-06 第六轮·修复后复测

复测方式：390×844 @2，`preview_mobile.mjs --demo`。**必须用 `?v=<时间戳>` 打开**
（只换 hash 不重载文档，复用旧标签页会拿到旧 CSS/JS，上一轮部分「仍然坏」的结论由此产生）。
18 条路由逐页截图 + 计算样式/DOM 探针；对照图 `D:/tmp/mt2/sheet-1..6.png`。
`src/player-js/21-mobile-shell.js` 与 `site/player/` 成品哈希一致（`76BBE71E…`）。

### 已实测一致（不要再动）

| 项 | 原型 | 实测值 |
| --- | --- | --- |
| 底栏 | h88 / pad 6+24 / bg 82% + `blur(24) saturate(1.4)` / 发丝线 | 88；`oklab(… /.82)`；`blur(24px) saturate(1.4)`；`0 -1px 0` |
| 底栏选中胶囊 | 42×30、图标 23 | 42×30，图标 24（含描边） |
| 迷你条 | h60 / r20 / 封面 44 / 透明 40×40 键 | 366×60 r20、封面 44、两键 40×40 且 `background:none` |
| 详情页标题 | `.nb-title` 17/650 | 17/650 |
| 所有 chip | h36 / r999 / pad 0 14 | 发现·搜索·节目·单集·列表页全部 36 |
| 搜索框 | 42 高、1.5 主色 | 42、`border 1.5px #D9442B` |
| 节目页 | 封面 104 r22、标题 20/700、单集卡 r18 pad14、chip 36 | 104 r22；20/700；r18 pad14；36 |
| 单集页 | 封面 128 r26、标题 20/700、chip 36 | 128 r26；`h1.mp-ephead` 20/700；36 |
| 统计 | 瓦片 22/700 pad14/12 r16 阴影；年度卡 208 横滑 | 110×75 瓦片同值；`.st-ycard` 208×124 |
| 队列 | 正在播放卡 accent9% r18 pad12/14 封面52；清空在顶栏 | 350×76 `color-mix(accent 9%)`；52 r14；`.mt-topact` 在顶栏 |
| 列表行 | minH72 / pad 8·20 / 封面 48 r12 / 播放 44 | 72 / 8·20 / 48 r12 / 44 |
| 历史·收件箱顶栏动作 | 清除 / 清空 | 都在顶栏 |
| 设置图标 | 单色 | `rgb(23,23,26)`，无主题色 tint |
| 发现页排行榜右侧链接 | 不被裁 | 275+99=374 < 390 |

### 仍存在（11 项）

| 级别 | 项 | 原型 | 现状 | 落点 |
| --- | --- | --- | --- | --- |
| P2 | 历史页三张统计卡指标 | 本月听完 42集 / 本月时长 28小时 / 连续收听 5天 | 收听记录 4集 / 听完 0集 / 最近一次 12/5 | `paintHistoryMobile` 的 tiles：第 1 张语义从「本月听完」变成「总记录」，第 3 张应是连续天数而非日期 |
| P3 | 列表行副信息 | 节目 · 时长 · 相对时间（上周 / 2 小时前） | 历史/收藏第三段是进度 %；收件箱缺第三段 | `mtListRow(...metas)` |
| P3 | 日期分组头 | 绝对日期（12月4日） | 近两天显示 今天/昨天 | `mtDayLabel` |
| P3 | 下载存储卡 | 已用空间 + 配额 + 粗进度条 | 多一行「0 个单集 · 0 个节目」；条 6px；卡顶 8px | `paintDownloadsMobile` + 6300 |
| P3 | 本地空态图标 | 56px 纯描边 folder，无底色 | 84 实心圆底 + 38px 描边 | 6332 `.mp-eh-ic` |
| P3 | 搜索框细节 | 42 高、focus 白底、pad 0 16、取消 15/500 h44 | 42 ✓，但底色 `surface-3`；pad 14；内层 input 52 高（溢出药丸上下各 5px，仅命中区）；取消 15/600、30×39 | 6280 / 5475 |
| P3 | 节目页简介 | 14px / 1.55 | 13px / 1.55 | `paintPodcastMobile` |
| P3 | 统计条形 | 数值列 54、轨道约 148 | 数值列 33、轨道 167 | 5435–5445 |
| P3 | 电台直播卡宽度 | 横滑容器内 300 宽 | 全宽 350，无横滑 | 6206 |
| P3 | 我的：资料 / 应用 | 资料含生词本；应用 = 设置 / 关于 1.2.0 | 资料 3 行（无生词本）；应用 = 主题外观 / 设置 / 全部功能 | `page-me` 骨架 |
| P3 | 节目 / 单集顶栏「…」 | navbar 右侧 more 菜单 | 只有返回 | 可判刻意：同类动作已平铺在页内 chip/按钮，不造死按钮 |

### 无法验证（demo 无数据，不是结论）

- 电台直播卡与电台列表行（`--demo` 没有 station，`.mp-live` 不渲染；静态样式已对齐 r22/pad14/64 台标/18-700）。
- 下载真实行、收藏/历史内容行、笔记内容（空态与分组壳可验，内容行不可验）。
- 节目页 meta「主播 · 频率」：demo 节目没有 author/frequency，回落到「影视 · 124 集」；
  单集 meta 的「· N 章」在无章节时不渲染（代码 `892` 行有该段）。

### 撤回的旧结论（本轮实测推翻）

- 迷你条按钮、底栏毛玻璃、chip 36、节目封面 104、单集封面 26、搜索框 42、年度卡 208、
  队列正在播放卡 —— 全部已一致。
- 设置图标「青色 tint」：不存在，是单色。
- 「资料库多一排 chip」：原型 `library()` 本来就有 全部/最近更新/有未读/按分类。
- 「书签页标题变成收藏」：字幕插件关闭时 `07-routes-pages.js` 主动 `navigate('favorites')`，
  是原生行为（本文件第十七节已注明），不是接线 bug。
- 「首页星期几不对」：当天是周日，`12月6日 周日` 正确。

## 2026-12-06 · 真机反馈的两处修复

1. **设置页右侧灰字不齐**：`.mp-setval` 被 `max-width: 42%` 卡成固定 128px 宽盒子，
   `flex: 1 1 auto` 长不满剩余空间，盒子跟着标题长度左右漂，文字右边缘就对不齐。
   改成 `max-width: none`（44 段末尾覆盖），值盒子撑满到箭头前，所有行右边缘一致。
2. **正在播放页所有按钮无效**：两个独立原因叠在一起。
   - 音频元素是 00-runtime 里 `document.createElement('audio')` 出来的，**不在 DOM 里**，
     `$('audio')` 恒为 null —— 进度条不动、播放键永远显示「播放」、`−15/+30` 没有反馈，
     用户看到的就是「点了没反应」。改为用运行时导出的 `audio`（4 处）。
   - 芯片原先一律 `click('dockToolsBtn') / click('dockRateBtn')`，那是桌面 dock 的按钮，
     手机端整块被 CSS 藏起来，点了等于空响。改为直接调 05 能力：
     速度/睡眠用覆盖层自己的 `.mt-pcs` 小面板（`applyRate` / 设置页 `#sleepOptions [data-sleep]`
     或 10 的 `setSleep`），章节/更多进单集页，队列进队列页，译文进阅读层，
     下载走 `downloadEpisode`，分享走 `copyPlain`，收藏走 `toggleFavorite` 并即时改标签。
   - 附带：`.toast` 加 `pointer-events: none`——实测提示条悬在芯片条上时会吃掉点击。

验证：MuMu（x86_64）装包后逐颗点过——播放键切到暂停图标、进度与剩余时间走动、
速度面板标出当前 1.5× 且选中后 `audio.playbackRate` 变 1.5、睡眠面板 6 项、
收藏标签切换、章节/队列/译文/下载/分享都有可见结果；设置页 9 行文字的右边缘全部对齐。

> 补记（同日）：上面「睡眠面板 6 项」只证明了面板画出来，**没证明定时真设上**。
> 面板里原来点的是 `[data-sleep-quick]` —— 这个选择器在整套标记里根本不存在
> （base.html 用的是 `#sleepOptions [data-sleep]`），所以点「30 分钟」只会弹
> 「睡眠定时入口不可用」。是下面那道交互门禁把它揪出来的，现已改到真入口。

## 2026-12-06 · 测试盲区补上的三道门禁

真机反馈的两个 bug 都是**静默降级**（不抛异常、不动声色地不执行），当时那套
「全量测试」一条都拦不住：`unittest` 的播放器部分是对源码做字符串匹配；`grep 21-mobile-shell`
在 `tests/` 里零命中；`check_layers` / `check_arch` 是静态依赖分析；
`check_ui` 只开桌面形态、不碰 `#mtPlayerCover`。而且截图验收看不出「点了没反应」。

1. `scripts/check_mobile_ui.mjs` —— 手机形态交互门禁。自带本地 WAV（自建 120s 音频 +
   `/__fixture/audio.wav`，支持 Range 以便 seek），用 `myt-local` 种一条单集，
   绕开 data 分支和外部 CDN；`Input.dispatchTouchEvent` 打真触摸，
   每一下都断言**状态增量**：播放键 → `.playing` 翻转 + 时间码前进/停住，
   ±15/30 → 时间码差值，进度条 → 跳到 60s±6，速度 → 面板 6 档 + 重开后 `.on` 仍在该档
   （间接证明 `audio.playbackRate` 真改了），睡眠 → 设置页 chip 选中 + 状态文案，
   收藏/分享/下载 → 标签与 toast，章节/队列/译文 → hash 或 `body.reader-open`；
   另加 `elementFromPoint` 命中测试（拦遮挡）与设置页 9 行右边缘 ≤1px 几何断言。
   全绿 42 项。加 `--device=<serial>` 就在真机/模拟器上跑同一套断言
   （`adb reverse` 反代 fixture 服务器、`adb forward` 转出 WebView devtools、
   `am start` 拉到前台、种子数据先备份后还原），CDP 命令一律带 15s 超时——
   设备掉线或页面被原生弹窗冻住时宁可报错，不要静默挂死。
2. `tests/test_mobile_shell_guards.py` —— 静态守卫（6 条）：`$('audio')`、`click('dock*')`、
   芯片画了但 `mtPcAction` 没分支、芯片行不能横滑、壳里不得用 Web Notification（见下文
   `--device` 一节）、手机壳用 audio 必须从 00-runtime 导入。扫之前先剥注释
   （错误写法常常就写在「为什么不能这么写」的注释里）。
3. `scripts/check_ui.mjs` —— 修掉「连错目标」：起实例前探端口、连上先核对
   `innerWidth>=720` + UA 非 Android + `data-ui≠mobile`；并把主题钉到
   `ct-pack-folia-poster`、跑完还原（这套断言只在该主题下成立）。
   此前 `adb forward tcp:9333` 一直占着调试端口，脚本连的是模拟器 WebView，
   用桌面断言量手机界面 —— 7 条红全是这么来的，不是回归、也不是基线漂移。
   修好后真实桌面壳 **39 通过 / 0 失败**，布局指纹与基线一致。

反向验证（门禁必须会红）：把 `const media = audio` 改回 `$('audio')` → 静态守卫 1 条红 +
交互门禁 7 条红（「图标不翻」「时间码 0s→0s」「±30 无变化」「进度条不动」），
且**「运行期没有未捕获异常」仍然通过**——正好说明「没异常=通过」这种断言没有用；
把 `.mp-setval{max-width:42%}` 加回去 → 右边缘 spread=60px、9 行不合规，与真机截图一致。

### 2026-12-06 · 模拟器上跑完整 `--device`：41 → 42

模拟器崩溃重启后（实例 adb 端口变成 `127.0.0.1:16384`，serial 不再是 `emulator-5554`）
补跑完整 `--device`，一度是 **41 通过 / 1 失败**，唯一红项是「运行期没有未捕获异常」。

那条拒绝对界面零影响，只有 CDP 看得见，`Runtime.exceptionThrown` 的 `text` 只有一句
`Uncaught (in promise)`。先把异常打印改成取 `description ?? value ?? text`，拿到了真话：
`notification.is_permission_granted not allowed. Permissions associated with this command:
notification:allow-is-permission-granted, notification:default`。

用探针确认了两件事：`Page.addScriptToEvaluateOnNewDocument` 在设备 WebView 上是生效的
（`__probeHook=1`）；页面侧从来没有读过 `window.Notification`——`window.Notification`
就是 `tauri-plugin-notification` 注入的壳，插件每次加载自检一次权限，而
`capabilities/default.json` 一个 `notification:*` 都没放行。应用自己的通知走的是
Rust 的 `notify` 命令（`host().notify` → 插件 Rust API，不经 ACL），所以这条路一直是好的。

修法两处，都取最小面：

1. `capabilities/default.json` 只放行 `notification:allow-is-permission-granted` 与
   `-request-permission`（够插件自检用；`notify` 之类仍不给 WebView）。
2. `10-desktop-bridge-tail.js` 新增 `canWebNotify()`：壳里一律不走 Web Notification
   API（否则 `new Notification` 仍然被拒，又会冒出新的未处理 rejection），只留 toast；
   浏览器端行为不变。`tests/test_mobile_shell_guards.py` 加了第 6 条守卫盯这个。

修完重出 x86_64 debug 包、重装、重跑：**42 通过 / 0 失败**（`D:\tmp\emu-gate6.log`）。
顺带给 `check_mobile_ui` 加了 UA 身份核对——手跑探针留下的 `adb forward tcp:9335`
会让浏览器模式连到安卓 WebView（表现是 `localStorage: Access is denied` 或断言全乱）。

---

## 2026-12-06 第七轮·点击无效清单

目标：把手机形态里**点了没有任何变化**的控件全部找出来，区分「代码里根本没有处理器 /
demo 无数据无法验证 / 刻意保留」。**本轮只记录，不改应用代码。**

复测方式：

- 390×844 @dpr2，安卓 UA；`http://127.0.0.1:8766/player.html?v=<时间戳>#/<route>`，
  **每次整页重载**（只换 hash 会复用旧文档，上一轮已因此产生过假结论）。
- 数据：`--demo`（`scripts/fixtures/demo-state.json`，只含 progress/subs/queue/inbox）。
- 双证：**静态**（渲染出的 `data-*` / id 在全仓库有没有消费方）+ **运行时**（真点一下，
  对比点击前后 hash / DOM 文本哈希 / chip 选中态 / 元素计数）。纯静态不直接定级。
- 探针（一次性，不在仓库里）：
  `C:/Users/游梦/AppData/Local/Temp/dead_probe.mjs`（27 个定点用例，结果 `D:/tmp/mt2/dead-probe.json`）、
  `.../ep_probe.mjs`（先打开节目页加载 feed，再深链单集）、`.../search_probe.mjs`（搜索页冷启动）。

本节的 P 级按**后果**分，不按视觉：

| 级别 | 含义（行为面） |
| --- | --- |
| P1 | 整页 / 主路径所有按钮一起失效 |
| P2 | 一组控件失效，或与原型行为明显不一致 |
| P3 | 单点失效，或原型本身也没实现（文案承诺超出实现） |

### A. 真·死键（8 项）

> 这 8 项已全部修完并纳入门禁，见文末「第八轮」。下表保留当时的实测记录。

| 级 | 页面 | 控件（选择器） | 期望 | 实测 | 根因 / 落点 |
| --- | --- | --- | --- | --- | --- |
| **P1** | 节目 podcast | 整页：chip「最新/最早/未听/已下载」`[data-pod-filter]`、「最新一集」`[data-pod-play]`、简介「展开」`.mp-podmore` | 点 chip 重排单集；点主按钮起播；点展开显示全文 | **全部 no-change** | `#mtPodcastBody.dataset.mtBound === null`。07 的 `renderPodcast()` 用 `view.innerHTML = …` 整块重写（`07-routes-pages.js:3757`），把手机壳的 host 换掉；`21-mobile-shell.js:2790-2795` 的 MutationObserver 只**补画**不**补绑**，新 host 没有监听器。而唯一的绑定点 `syncMobileShell()` 在 `renderPage()` **之前**执行（`07:141` vs `07:145`），所以第一次也绑不上。处理器本身在 `bindPodcastMobile`（`21:1058-1087`）里，逻辑是好的 |
| **P2** | 播客库 library | 三枚分类 chip「最近更新 / 有未读 / 按分类」`[data-libchip]` | 切 chip 过滤/排序列表 | 三枚都 no-change，`on` 态不移动 | 状态与绘制都在：`let libChip`（`21:126`）、过滤（`21:492-493`）、渲染（`21:506`）；**全仓库没有任何 click 消费方**。原型有实现（`app.js:1056-1057`） |
| **P2** | 播客库 library | 右上视图切换 `[data-libview]` | 列表 / 网格互换 | no-change，网格不切列表 | 同上：`libView`（`21:126`）在 `21:88` 画图标、`21:512` 决定网格/列表，**无监听**。原型 `app.js:1056` |
| **P2** | 发现 discover | 8 枚分类 chip「科技…音乐」`[data-discchip]` | 切分类，换排行榜/目录 | no-change，选中态不动 | `discChip`（`21:363`）在 `21:402` 过滤、`21:446` 渲染，**无监听**；且默认值就是 `'科技'`，所以发现页永远只显示科技类，用户还以为内容就这么少。原型 `app.js:1058` |
| **P2** | 单集 episode | 章节行 `.mp-chap`（含时间） | 点章节跳到该时间点 | no-change，不跳转 | 渲染成 `<div>`（`21:909-913`），没有 `button`/`data-chapter`；10 的全局委托只认 `data-chapter`（`10:852`）。原型是 `<button data-act="seek">`（`app.js:332`，处理在 `1044`） |
| **P3** | 发现 discover | 搜索框 `#mtDiscQ`（输入文字） | 输入关键词去搜索 | 输入后页面无任何变化 | 该 id 全仓库只出现一次（`21:444`），没有 `input`/`keydown`，也没转发到桌面 `#searchInput`。注：原型里 `data-in="dq"` 也只存值不筛选（`app.js:213` / `1189-1194`），属「原型遗留的假输入框」 |
| **P3** | 队列 queue | 拖动手柄 `.mp-qdrag` | 按住上下拖动调整顺序 | 拖 120px 无变化，顺序不变 | 只有图标和文案（`21:2015`、`21:2024`「拖动可调整顺序」），**没有 pointer/touch 拖拽实现**（全仓库 `pointerdown` 没有一处落到 `.mp-qrow`）。原型同样只有图标、没有 drag（`app.js:359`），文案属双方共有的超纲承诺 |
| **P3** | 统计 stats | 「最近 7 天」柱子 `.st-day` | 点一天看当天明细 | no-change | 文案写「点一天看明细」（`21:1370`），柱子是 `<div>`（`21:1371-1374`），没有处理器。原型也是纯 `<div>`、没有 act（`app.js:390`） |

### B. 本轮复核后撤回的三条（看着像死键，实际有效）

| 控件 | 先前印象 | 复核结果 | 证据 |
| --- | --- | --- | --- |
| 单集页「收藏」chip `[data-fav-episode]` | 探针 `no-element`，疑似死键 | **有效**：点击后文案 `收藏` → `★ 已收藏`，弹出「已收藏这一集。」 | 直接深链 `#/episode/<slug>/<id>` 时 `episodesOf()` 还没有数据，`paintEpisodeMobile` 提前 return（`21:867-870`）→ 页面空白。**先打开节目页把 feed 拉回来再进单集**，chip 就出现；处理器在全局委托 `10-desktop-bridge-tail.js:956-966`（`toggleFavorite` + `renderAfterStateChange`），手机壳收到 `myt:state-change` 会重绘 |
| 阅读页顶栏「更多」`[data-rd-more]` | 怕它点了 `$('dockToolsBtn')` 但按钮被 CSS 藏掉 | **有效**：`#dockSheet` 是 `<footer class="dock">` 的兄弟节点（`base.html:661`），不随 `.dock{display:none}`（`player-mobile.css:1801`）消失；手机端另有实色/滚动补丁（`2814-2827`） | 处理器 `21:1141` → `dockToolsBtn.click()` → `openDockSheet()`（`05:200-213`） |
| 搜索页分段 chip `[data-ms-tab]` | 探针 `no-element` | **有效**：冷启动 `#/search` 渲染 5 枚 chip，处理器在 `21:1499-1527` | `search_probe.mjs` 冷启动实测 `chips:5`、`body:true`、`mt-search-mode`。另注：**直接改地址栏 hash 不会切页**（应用只认自己的 `navigate()`），这不是点击 bug |

### C. 静态发现：整个「列表行左滑」层在手机壳里选不到节点

`16-mobile-gestures.js` 的左滑只匹配 `.ep-row, .me-row`（`16:65`），而手机壳的列表行是
`.mp-lrow`（`21:1597`）、`.mp-ncard`（`21:1614`）、`.mp-qrow`（`21:2014`）——
**没有任何一类能命中**，所以左滑在手机端全部页面都不触发。

同时 `SWIPE_ACTIONS` 里的 `[data-bookmark-remove]` 和 `[data-dl-remove]`（`16:11-12`）
**全仓库没有渲染方**（只有手势层自己引用），即便行选择器对上了也找不到动作按钮。

影响：下载页、书签页在手机上**没有删除入口**（顶栏只有刷新/空动作）。但原型这两页也没有
删除动作（`app.js:367-378`），所以不算 1:1 差异，记为 P3「内部功能没接通」。

> **2026-12-06 已处置：整段删掉**（见文末「第十轮」）。理由：选择器对不上是结构性的，
> 动作按钮又没有渲染方；原型这两页本来也不删，补删除入口属于新功能，得单独设计，
> 不该藏在一个「看起来能滑、滑了没反应」的手势里。

### D. demo 无数据，只能静态判定（不是结论）

| 项 | 静态结论 | 为什么不能运行时验 |
| --- | --- | --- |
| 笔记卡 `[data-note-id]` | 渲染了但全仓库无消费方（`21:1724`） | `--demo` 没有 notes，卡片不出现；原型 `.note-card` 也是 `<div>`，本来不可点 |
| 下载行 / 收藏句 / 历史内容行 | 行本身是 `data-play-episode` / `data-resume`，可点；删除只能靠上面那条左滑（已确认失效） | `--demo` 没有下载/书签数据 |
| 节目页「订阅」键 `[data-sub-toggle]` | 处理器存在（`10:852`），但 demo 的 `subs-off` 状态下按钮是 0×0 | 面积 0 的节点点不到，不能据此判死键 |
| `#/bookmarks` 变 `#/favorites` | **原生行为**：字幕插件关闭时 07 主动重定向（`07:317-320`） | 不是点击 bug，第十七节已注明 |

### E. 修复优先级（仅建议，未动代码）

1. **节目页**：把 `bindPodcastMobile` 改成 document 级委托（单集页 `bindEpisodeMobile`
   `21:940-944` 已是这个写法），或让 MutationObserver 补画后调用一次 bind。一处改动，
   恢复节目页全部按钮。
2. **播客库 / 发现**：给 `[data-libchip]`、`[data-libview]`、`[data-discchip]` 加一段
   document 委托（设状态 + 重绘），三处共用一种写法；注意发现页默认 `discChip='科技'`
   会让首屏被过滤，需一并确认是否要默认「全部」。
3. **单集章节**：`.mp-chap` 改成 `<button type="button" data-chapter="…">`（或加
   `data-cue-seek`），复用 10 的全局 seek 逻辑。
4. **发现搜索框**：要么接 `input` → 跳 `#/search?q=`，要么先改成不可编辑的按钮，
   别留一个能打字但没反应的输入框。
5. 队列拖动 / 统计柱：原型也未实现，建议**改文案**而不是补交互（去掉「拖动可调整顺序」
   「点一天看明细」），成本最低、也不会再被当成 bug 报上来。
6. 左滑手势层：单独决定是「修选择器 + 补删除按钮」还是「整段删掉」，现在是纯死代码。
   —— **已按「整段删掉」处置**，见「第十轮」。

---

## 2026-12-06 第八轮·8 项死键全部修完

第七轮清单里的 8 项全部落地，另加一条静态守卫。原则不变：**每一项都要在
`check_mobile_ui.mjs` 里留下一条「状态增量」断言**，否则下次重构还会悄悄退化。

### 改了什么

1. **节目页（P1，整页按钮失效）**：`bindPodcastMobile(host)` 整个删掉，点击改由
   `mtBindSectionDelegates()` 里的 document 委托处理。根因没变——`renderPodcast()`
   用 `innerHTML` 重写 `#mtPodcastBody`，旧 host 连同监听器一起被丢掉；现在挂在 document 上，
   谁重写都无所谓。「最新一集」顺手改成 `playTarget` 校验 + `playEpisode(slug, ep, 0)`，
   原来调的是 `lazyFn('05-transcript-nav', 'playTarget')`——05 里它返回的是校验结果，
   不是起播函数，点了也不会播。
2. **播客库两枚 chip + 视图切换**：`[data-libchip]` / `[data-libview]` 进同一处委托；
   「按分类」补了排序（原来四档里只有「最近更新」「有未读」有过滤逻辑）。
3. **发现页 8 枚分类 chip**：同一处委托；顺带把「本站目录」从写死的 `pool.slice(8,12)`
   改成吃 chip 过滤后的池子——之前 `filtered` / `chipPool` 算完根本没人用，chip 点了等于没点。
4. **单集章节**：`.mp-chap` 从 `<div>` 改成 `<button data-mtchap-start="秒">`；
   点击时同集直接 `audio.currentTime = start`，别的集先 `playEpisode(slug, ep, start)`。
   没用 05 的 `seekChapter(i)`，它读 `state.chapters`，只在「正在播这一集」时才有值。
5. **发现页搜索框**：回车 / 软键盘「搜索」→ `mtSaveRecent` + `navigate('search', [q])`，
   真正跳到 `#/search/<关键词>`（原来是能打字、回车毫无反应）。
6. **队列拖动**：按 DOM 拖、松手才按 DOM 顺序回写 `app.queue` 并 `saveQueue()`。
   中途不重绘——重绘会把正在拖的节点换掉，`pointermove` 直接断。
7. **统计「最近 7 天」**：柱子改成 `<button data-stday="当天时间戳">`，点开在下方出
   `#mtStDay` 明细（当天每条收听记录：标题 / 节目 / 分钟数），再点一次收起。
8. **左滑手势层（C 节）**：**未动**，同日另开一轮处置（见「第十轮」）。

### 门禁新增断言（browser 64 / device 64，均 0 失败）

- 播客库：4 枚 chip 在、点「最近更新」选中态跟着走、视图切换真的换档；
- 发现页：8 枚 chip 在、点「音乐」选中态跟着走、本站目录内容跟着变、回车把关键词带进搜索页；
- 单集章节：渲染成 `button` 带起始秒；点「≥60s 那一章」断言**点的就是目标行**、并从该行的
  起始秒起播（±6s）。这条一度红成「被遮挡」，其实是门禁自己的锅：`scrollIntoView` 之后
  立刻读 `getBoundingClientRect`，页面还差最后一行（52px）没落位，量到的点正好落在上一行，
  `elementFromPoint` 拿到邻行的 `SPAN.mp-chap-name`。修法是量位置前等布局稳定（连读两帧
  rect 相同再取），命中失败时报出「那个点落在第几章」而不是干说被遮挡；
- 队列：拖动后 DOM 顺序变 **且** `myt-queue` 持久化顺序一致；
- 统计：7 根柱子是 `button`、点今天出「12月6日 · 1 条记录」、再点收起。

反向验证：把发现页 chip 的分支写成 `if (false && discChipBtn)` → 门禁 1 红
（「点 chip 选中态跟着走」），恢复后 64/0。

静态守卫（`tests/test_mobile_shell_guards.py`，9 条）新增三条：
chip/视图切换必须有读取方、章节行不能退回 `<div>`、统计柱必须是带时间戳的按钮。

### 顺手修的三处门禁自身问题

- 身份核对原来用 UA 判「连的是不是安卓 WebView」——但浏览器模式本来就伪装安卓 UA，
  一旦 initialize 时就误判。改成看 `window.__TAURI_INTERNALS__`（只有 Tauri 壳有）。
- 章节行在设备上用 `block:'nearest'` 会停在底栏下面，`elementFromPoint` 命中不了
  （用户也要多滚一下才点得到），`tapOk` 支持传 `block:'center'`，章节那一项改成居中再点。
- 报「未捕获异常」时只给一句 `Object`（真机上偶发，1–3 条，抓不到栈）。现在每条异常带上
  **上一条断言的名字**（栈为空时唯一能定位的线索），页面侧另挂 `error` 监听把抛出的对象
  摊成 `构造名{键名}`，一起拼进失败信息。

### 复跑结果

- `check_mobile_ui.mjs`：browser **64/0**，device（`127.0.0.1:16384`）**64/0**；
- `test_mobile_shell_guards.py` 9/0；`unittest discover` **649 OK**；
- `check_layers` / `check_arch` / `check_theme_specificity` 全绿；`check_ui --launch --diff` **39/0**。

### 2026-12-06 · 真机（arm64）装机复测

手机 Redmi K70 Ultra（`2407FRK8EC`，Android 16，1220×2712 @520 → 375dp）接上 adb
（serial `4LSGLZEYOFCQBIQC`），装上 03:49 出的 `app-arm64-debug.apk`（104,207,391 B）：

- `lastUpdateTime` 03:59:40，冷启动正常，`mCurrentFocus` 是 `MainActivity`；
- `check_mobile_ui.mjs --device=4LSGLZEYOFCQBIQC`：**64/0**（含 8 项死键的新断言，
  章节命中 `hit=30s` / 起播 `34s`，队列 `甲乙丙 → 乙甲丙` 且 `myt-queue` 同步，统计 `12月6日 · 1 条记录`）；
- 六页截图（`D:\tmp\phone\{home,discover,library,stats,settings,player}.png`）目视无错位，
  `innerWidth=375 / dpr=3.25 / data-ui=mobile`；
- 复测中发现的唯一噪声：播放页取封面主色（`21-mobile-shell.js` 的 `coverAccent`）给封面加
  `crossOrigin='anonymous'`，simplecast 的 CDN 不返 `Access-Control-Allow-Origin`，
  于是每次进播放页多一次必然失败的请求 + 两条控制台报错（代码本身 catch 住并回落主题色，
  不影响渲染）。**已修**：不再设 `crossOrigin`，直接复用缓存里那张图；跨域图会污染画布，
  `getImageData` 抛 `SecurityError`，被同一处 `try/catch` 接住回落 null——结果与之前一致，
  但少一次请求、控制台干净。静态守卫 9/0、`unittest` 649 OK、`check_layers` / `check_arch` 照旧全绿。

改完重出 arm64 包（`build.rs` 先摸一下时间戳，04:11 的 `.so` 晚于 `site/` 改动）装回手机：
`check_mobile_ui --device=4LSGLZEYOFCQBIQC` **64/0**，六页复看无回归。

> 桌面门禁 `check_ui --launch --diff` 在本会话内不稳：8 次里出现 36/3、38/1×3、37/2×1，
> 红项集中在 `缩放窗口后取景锚点不漂`（`before=49/37` → `shrink=91/-133`，`back` 与 `shrink`
> 同值）与 `放大后的卡落在视口正中`（`off=180/46`）。做了隔离测试：把 `coverAccent` 临时还原成
> 旧写法仍红，说明与手机端改动无关，是桌面海报墙自己的取景问题，留待单独复查。

---

## 2026-12-06 第十轮·左滑删除层：整段删掉

**决定**：不修选择器、不补删除按钮，直接把这一层送回老家。

理由三条：① `16-mobile-gestures.js` 的左滑只认 `.ep-row, .me-row`，手机壳的行是
`.mp-lrow / .mp-ncard / .mp-qrow`，结构性对不上；② 动作按钮 `[data-bookmark-remove]`、
`[data-dl-remove]` 全仓库没有渲染方，就算选择器改了也无处可点；③ 原型这两页本来就没有
删除动作（`app.js:367-378`），补删除入口是**新功能**，该单独设计交互，而不是藏在一个
「看着能滑、滑了没反应」的手势里。

**改法**
- `src/player-js/16-mobile-gestures.js`：删掉 `SWIPE_ACTIONS` / `SWIPE_REVEAL` / `swipe` 状态 /
  `swipeGuard` / `closeSwipeRow` / 三个 swipe 监听器 / 那个吞点击的 capture 监听器；
  保留上滑开播放器、播放器页下滑关闭、`[data-play-episode]` 进播放页、换页回顶。
  文件头留了三行注释说明为什么没有左滑，免得下次又被当成 bug 补回来。
- `site/player-mobile.css`：删掉 `.ep-row{transition:translate}` / `.mt-swiping` / `.mt-swipe-act`
  三条规则（`.ep-row,.me-row{position:relative;overflow:hidden}` 保留，本地页还在用桌面行）。
- `tests/test_mobile_shell_guards.py` 新增 `SwipeLayerGoneTests`（2 条，总 11 条）：
  16 里不许再出现 `SWIPE_ACTIONS` / `mt-swipe-act` / `mt-swiping` / `swipeGuard`，也不许再按
  `.ep-row` 做手势；`data-bookmark-remove` / `data-dl-remove` 不许在任何分片里被引用。
  反向验证：往 16 末尾塞一句 `const SWIPE_ACTIONS = ['[data-dl-remove]'];` → 2 红，还原后 11 OK。

**结果**：`build_player_js.py` 重建 33 模块；`unittest` **651 OK**；`check_layers` / `check_arch` 全绿；
browser `check_mobile_ui` **64/0**；重出 arm64 包（04:52:44，`.so` 04:52:36 晚于 `site/` 改动）
装到手机（`lastUpdateTime 04:52:57`），device 门禁 **64/0**。

**没做**：下载页/书签页依旧没有删除入口。要补就走「页面顶栏动作」或「行内 ⋯ 菜单」，
别再用左滑——这条留给下一轮决定。

### 顺带查出的第二条：竖向手势（上滑开播放器 / 下滑关闭）也永远不会触发

同一天在真机上验的，用 `Page.addScriptToEvaluateOnNewDocument` 之外的 `Input.dispatchTouchEvent`
发一次上滑，读页面里的计数器：`down=1 / move=1 / cancel=1 / up=0`——浏览器一旦把竖直拖动
当成滚动接管，发的是 `pointercancel`，`pointerup` 根本不来，`release()` 里的手势判定永远进不去。
adb 真手势复核两次同样无反应（`input swipe 540 2600 540 1900`、播放页 `540 150 → 540 900`）。

所以 16 里那套 `record/release` + `pointerdown/pointerup/pointercancel` 一并删掉，
只留真正有效的两件事：点 `[data-play-episode]` 进播放页、`hashchange` 后把 `#shellMain` 回顶。
要恢复手势只能改成 `touchstart/touchmove` + `passive:false` 自己 `preventDefault`，
另开一轮做（手机现有药丸、返回键、底栏三处入口，不急）。

守卫再加一条 `test_no_vertical_pointer_gesture`（总 12 条）：16 里不得再出现
`addEventListener('pointerup')` / `pointercancel`。反向验证：把 `pointerup` 那行写回去 → 1 红。
`unittest` **652 OK**；browser **64/0**；arm64 包 05:07:32 重出装真机（`lastUpdateTime 05:07:49`），
device 门禁 **64/0**。

## 2026-12-06 第十一轮：动效层移植（motion.css / motion.js → 真机手机端）

原型 `prototypes/android-redesign-2026/motion.css`（令牌、关键帧、退场克隆层、stagger、pop、
播放器档位、Sheet、Toast、reduced-motion）与 `motion.js`（`before/after` 双快照 FLIP、`slotOf`
元素身份、`pickFlips` 配对规则）整段搬到真机手机端，不再走 `cover-tint-2026` 那份（那是主题候选，
其 `CONTRACT.md` §5.1 明确写着底栏三段形态 / 二维无限封面墙 / 整屏染色不移植）。

**接入点**
- 新 `src/player-js/22-mobile-motion.js`：`DEPTH` 表定方向（tab / push / pop 写 `html[data-mt-dir]`）、
  `pickStaggerItems()` 前 8 项（异步填充最多重试 5×80ms）、`initNavPill()` 用 MutationObserver
  做底栏胶囊 200ms FLIP、`mtCoverIn/Out` 做封面 FLIP（起点取 `#pillCover` / 右下角合成矩形，
  420ms；量到 art 高 0 时 rAF 重试 3 次）、`?motion=0` 或 `prefers-reduced-motion` 落 `html.m-off`。
  对外挂 `window.MYT_MOTION{stats,lastKeys,off,setOff,dir,reset}` 供门禁读。
- `07-routes-pages.js`：`applyRoute` 顶部先定方向；手机退场 200ms；`tab` 直接跳过 `.anim-page-leave`。
- `21-mobile-shell.js`：`mtPlayerSync` 重写为滑入（`.mt-pv-in` 560ms）+ 关闭保留 `.mt-pv-out` 240ms；
  `mtPcSheet` 加 240ms 退场后再摘；进度拖拽期间 `body.mt-seek-drag` 关掉过渡。
- `site/player-mobile.css` 末尾「45. 动效层」：原型令牌 + 12 个关键帧 + 页面/stagger/chip pop/
  按压/播放器/药丸/Toast/Sheet/进度条；`player-open` 时 `#dockPill` 改 `display:flex!important`
  + `mtMiniOut` 淡出（否则 FLIP 量不到起点），位置仍在右下角；`m-off` 与 reduced-motion 全部 1ms。

**门禁**：`scripts/check_mobile_ui.mjs` 新增 motion 组 31 项（push / pop / tab / 胶囊 / 播放器 /
浮层 / motion-off），总 **95 项**；`--only=motion` 34/0。跑法写进 `AGENTS.md`，
并把「改 22-mobile-motion.js 也要跑门禁」补进「改动完成后」第 4 条。

**结果**：`build_player_js.py` 重建 34 模块；browser `check_mobile_ui` **95/0**；`unittest` **652 OK**；
`check_layers`（1258 顶层函数）/ `check_arch`（96 感知 / 98 基线）/ `check_theme_specificity` 全绿。

**没做**：真机（`4LSGLZEYOFCQBIQC`）本轮没连上（`adb devices` 为空），改用 MuMu 模拟器
（`127.0.0.1:16384`，Android 15 / x86_64 / 1080×1920@480 = 360dp）验收：先 `-Target x86_64`
重出包（x86_64 的 `.so` 必须跟着 `build.rs` 重跑，否则模拟器会加载旧前端），装包后
`node scripts/check_mobile_ui.mjs --device=127.0.0.1:16384` **95/0**——push/pop/tab 方向、
stagger、胶囊 FLIP（200ms）、封面 FLIP（420ms，`dx=-20 dy=-72 scale=0.28`）、播放器滑入、
Sheet 开合、motion-off 在真 WebView 上全部成立。arm64 包也已重出（99.40 MB，06:02:07），
等真机接上再补一次 device 门禁。


## 第十二轮 · 模拟器实机试用找 bug（2026-12-06）

巡检 16 个路由（`D:\tmp\qa\explore.mjs`）：所有页面 **hOverflow=0 / 越界 0**，横向没问题；
真正的问题都在「旧内核能力」和「桌面标记漏进手机」两类。

### 五个已修

1. **底栏整条透明（WebView 110 不认 `color-mix`）**
   `html[data-ui="mobile"] .mobile-bottom` 的获胜声明是 `color-mix(in oklab, var(--bg) 82%, transparent)`
   + `backdrop-filter: blur(24px)`。模拟器 WebView 是 **110.0.5481.154**：`CSS.supports` 全 false，
   带 `var()` 的 color-mix 在**计算值阶段**失效 → 整条 `background` 回落 initial=transparent，
   库页/设置页/统计页的内容直接透上来（字叠字）。修：`player-mobile.css` 末尾新增
   「46. 旧内核兜底」`@supports not (background: color-mix(in oklab, #000 50%, #fff))`，
   给底栏实底 + 去掉 blur、`.mp-qnow` / `.mp-live::after` / `.ms-field:focus-within` 兜底。
   设备实测：`rgb(251, 250, 247)`、`backdrop-filter: none`。
2. **`--accent-ink` 是白字**（浅色调色板）→ 设置在 `#fbfaf7`/`#fbe7e2` 上完全看不见。
   `.settings-backbar button`（「‹ 返回设置列表」）实测 `rgb(255,255,255)`，`.chip.active` 对比度 **1.19**。
   改 `--accent-ink: #a5301c`（≈6~7:1），并在令牌旁注明「压白字的场景用 `--on-primary`」。
3. **播放器「收起」落错页**：播放器是全屏覆盖层，`goBack()` 依赖 `app.pageTrail`，
   实测「播客页 → 播放 → ⋯ 进单集 → 系统返回 → 收起」会落到 `#/home`。
   修：22 新增 `playerOrigin` + `mtNotePlayerOrigin/mtTakePlayerOrigin`（只认「非播放器页 → player」，
   且 `prevHash` 不能是 `#/player/…`——`applyRoute` 同一跳会走两次，第二次会把 origin 覆盖成播放器自己）；
   07 记 `mtLastRouteHash` 并把 prevHash 传下去；21 的 `[data-mtpc-close]` 改成
   `history.replaceState(origin) + hashchange`，失败才回落 `goBack()`。
4. **排行榜序号不可读**：原型 `cover(s,150,{rank})` 渲染的是 `.q-num`（左下 26×26 圆角、`rgba(0,0,0,.55)`、
   13/700），手机端却是「整条居中的裸白字」，压到 The Daily 这种亮封面上直接看不见。
   按原型改回深色小方块。
5. **队列空态贴屏幕左缘**：`.mp-empty` 塞在 `.mp-lrows` 里，规则写的是 `#mtQueueBody > .mp-empty`，
   子选择器不命中 → x=0。改成后代选择器，空态恢复居中 28px 内边距。
   同批：本地文件行的副标题把空路径/0 字节也拼进去，出现「· 0 B」半个分隔符，改成过滤空段再 join。

### 门禁

`check_mobile_ui.mjs` 新增 **skin 组 9 项**（总 **105 项**）：底栏 alpha ≥0.78（新旧内核都能过）、
设置子页返回条对比度 ≥4.5、`.chip.active` 对比度、排行榜序号尺寸/底色/内缩、
节目页→播放器→收起回节目页、绕经单集页后收起不落首页。设备侧同跑 **105/0**。

其它：`build_player_js.py` 34 模块、`unittest` 652 OK、`check_mobile_shell_guards` 12 OK、
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。


## 第十三轮 · 第二轮试用：播放器芯片 / 封面 / 电台（2026-12-06）

第二轮拿 `prototypes/android-redesign-2026` 的 13 屏截图跟应用 13 屏逐页对照，
再补一轮功能探针。修掉 7 个问题，门禁 105 → **118 项**，浏览器与模拟器（`--device=127.0.0.1:16384`）
均 118/0，x86_64 包已重出装机复验。

### 七个已修

1. **设置页「下载与存储」的值抄错**：`mtSettingValue('downloads')` 原来返回
   `Object.keys(app.played).length + ' 集已听'`（把收听数当成占用），跟下载页「已用 X / 8 GB」自相矛盾。
   改成累加 `offlineEntries()` 的 `size + transcriptSize`，返回 `已用 X`。设机实测「已用 2 MB」。
2. **我的页「下载」瓦片角标永远为空**：`paintMeCounts()` 写了七个计数，
   漏了 `meDownloadCount`，瓦片右上角一直是空白。补 `putCount('meDownloadCount', offlineEntries().length)`。
3. **播放器「章节 / 队列」芯片把人踢出播放器**：原型 `pv-cover` 的八枚芯片全部
   `data-act="sheet"`（盖在播放器上的浮层），应用里这两颗直接 `navigate('episode/…')` /
   `navigate('queue')`，播放页当场关掉、只剩迷你条。改成 `mtPcSheet`：章节列出「时间 + 标题」，
   点行 seek（当前章标「当前」）；队列列出「接下来播放」，点行走 `playTarget` + 失败提示。
   `more（⋯）` 仍然进单集页（原型也是弹 more 浮层，但应用的单集页信息更全，保留）。
4. **播放器封面字母深字压深底**：`.mt-pc-art span` 没写颜色也没居中，继承 `--on-surface`
   （`#17171a`）压在 `#0f1a20→#3f7a8a` 渐变上，对比不到 1.5，且字母从左上角溢出。
   改白字 + `display:grid; place-items:center`，并补上列表封面那圈 `.cover-ring`。
5. **节目页头图 / 单集页封面同一个坑**：`.mp-podart` / `.mp-epart` 也没 `color:#fff`
   （前者还没居中、没同心圆）。一并补上。单集卡的日期行没有 `margin`，标题却有 `4px 20px`，
   两者左缘差 20px；日期补 `0 20px` 对齐。
6. **直播卡台标从正圆变成圆角方块**：原型 `stLogo(live, 64, 18)` 的第三个参数是**字号**，
   之前被读成 `border-radius:18px`。改回 `border-radius:50%`、字号 18。
7. **电台「收听」不看播放状态**：按钮文案写死「收听」，已经在播那个台时点下去其实是暂停，
   看着像没反应；行也没有「正在播」标记。改：`state.stream.id === station.id` 时按钮变
   「正在听 + 暂停图标」、`article.mp-live` 加 `on`、行加 `.mp-rrow.on` 底色与呼吸小圆点；
   播放/暂停后立刻重绘；`radioStop()` 末尾派发 `myt:radio-stop`，手机壳据此把状态擦回去。

### 门禁

`check_mobile_ui.mjs` 新增 **radio 组 6 项** + skin 组 3 项（总 **118 项**）：
- nav 组改写：章节芯片 → 仍留在 `#/player`、浮层两行、点第二行跳到 01:15；
  队列芯片 → 仍留在播放器、浮层三行；点遮罩后节点被摘掉（240ms 退场）。
- radio 组：种一页「热门榜」电台缓存（台标指向门禁本地 WAV），点「收听」→ 按钮变「正在听」、
  行有高亮与呼吸点、台标是正圆；跑完 `Page.reload` 清掉直播态，避免底栏 LIVE 带到后面的播放器断言。
- skin 组：播放器封面字母白字且居中、节目页头图白字带同心圆、单集页封面白字。

其它：`build_player_js.py` 34 模块、`unittest` 652 OK、`check_mobile_shell_guards` 12 OK、
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。

### 看过但没改（记着，不是没看见）

- 原型播放器进度条有章节刻度与拖拽气泡（显示时间 + 中文句），手机端只有普通进度条。
- 原型队列行拖拽柄是 ↕ 箭头，应用是 6 点把手（`MP_SORT`）；功能一致。
- 原型单集页右上角有 `⋯`，应用放在页内四枚芯片里（加入队列/下载/收藏/分享），功能不缺。
- 统计页「最近 7 天」在只有一天有数据时看起来像「一根大红柱 + 空白卡」，是数据（4% 的零值柱几乎看不见），
  与原型的多日形状差异来自数据量，不是布局。

## 第十四轮 · 第三轮试用：阅读页三颗按钮 / 工具面板（2026-12-06）

用户截图指出两件事：点「⋯」弹出来的是一整屏桌面「播放工具」瓦片（原型 reader 根本没设计这一屏，
13 块瓦片里大半在手机上点了没用）；顶栏 🔍 / Aa / ⋯ 三颗按钮要逐颗验证真伪。另外单词面板
「本词 01:49」徽标压住了音标。

### 根因（三颗一起查）

1. `⋯` 的 handler 是 `$('dockToolsBtn')?.click()` —— 直接借点桌面那枚按钮，把桌面 `#dockSheet`
   的 13 块瓦片整屏漏进手机阅读页。而且这一次合成点击继续冒泡到 document 的「点外部关闭」监听，
   面板一开就被关掉，截图里只剩「点了没反应」。
2. `🔍` 调 `lazyFn('05-transcript-nav', 'openFind')` —— 模块 id 少一个 `-transport-`，
   `lazyFn` 找不到实现就静默排队，`#findBar` 永远是 `display:none`。
3. `Aa` 是 `navigate('settings')` —— 点一下阅读页直接关掉、落到设置页，和原型「就地改排版」不是一回事。

### 重做

- `21-mobile-shell.js` 新增 `mtRdSheet*`：`mtRdSheetHost(title, body)` 生成
  `grab + head(h3 + 关闭) + body` 的 `.mt-sht` 底部浮层（z-index 97，动画复用 `mtSheetIn/Out`），
  `mtRdSheetRows/BindRows` 生成原型那套 `sheet-list` 行；三颗按钮分别开 `find / type / more`。
- **页内查找**：输入行（聚焦时 accent 内描边）+ 实时在**眼前这份文字稿**里搜。搜的是
  `#transcript .cue` 而不是 `state.cues`——JSON 文字稿与实时 ASR 是两份句表，离线单集里
  `state.cues` 只有一句 `static`，搜 `whenever` 会得到 0 处。命中行带序号、`<mark>` 高亮、时间；
  点行关浮层、滚到那句、按 `.stamp` 的秒数 seek。
- **排版**：字号滑杆 14–24（写 `--mt-rd-fs` / `--mt-rd-fs-on`）、英文字体 衬线/无衬线
  （写 `.reader` 上的 `--serif`，只影响阅读层）、行距 紧 1.4 / 标准 1.55 / 松 1.9、当前句放大开关。
  偏好存 `myt-rd-type`，`mtSetReaderMode(true)` 时重新套用。
- **更多**：7 行按原型排——复制当前句（也改成读 `#transcript .cue.active`；桌面那版 canvas 分享图
  在 Android WebView 里没有 DownloadListener，`<a download>` 静默失败却照样弹「已保存」）/
  下载到本地（本地单集副标题写「本集就是本地文件」）/ 收藏 / 标记已听 / 加入播放队列 / 查看单集 /
  节目信息。收藏与已听的状态用右侧小字「已收藏 / 已听」表示，不再把整行文字染成砖红。
- `#dockSheet` 在 `html[data-ui="mobile"]` 下 `display:none !important` 彻底下线。
- 同源 bug 顺手修：三处 `lazyFn('05-transcript-nav', …)`（`isFavorite` / `readTranscriptDoc` /
  `offlineKeyOf`）改成正确 id；单集页「文字稿预览」空壳就是 `readTranscriptDoc` 一直取不到。
- 视觉：阅读页隐藏桌面字幕视图给无词级句挂的 `.badge`（「句级 / 官网」紧跟句号）；
  句与词统一吃 `--mt-rd-fs` / `--mt-rd-lh`；`.word-at` 26dp 药丸 + `#wordPhon` 限宽，
  「本词 01:49」不再压音标（实测徽标 89×26、`overlap=false`）。
- 架构：`myt-rd-type` 走 `15-store.js` 的 `readJSON/writeJSON`，并在 `migrateKnownKeys`
  登记版本 1（`check_arch` 的 localStorage 直连不许再涨）。

### 门禁

`check_mobile_ui.mjs` 新增 `--only=rd` 组 12 项（dockSheet 下线、🔍 开「页内查找」铺满宽贴底、
关闭摘节点、Aa 开「排版」且不跳 settings、滑杆落盘、⋯ 开「更多」7 行且无壁纸/悬浮窗/AI 学英语瓦片），
总数 **118 → 132**。模拟器（MuMu `SM_A5360`，WebView 110）实测：查找 `whenever` → 2 处 / 2 行 /
2 个 `mark`，点第 2 条关浮层并滚到 00:15 那句；排版 21px 落到 `span[lang=en]`
（`32.55px` 行高、衬线生效、`myt-rd-type` 与 `myt-meta:myt-rd-type` 都落盘）；
更多 7 行都点得动（收藏写 `myt-favorites`、标记已听写 `myt-played`、队列写 `myt-queue`、
查看单集 / 节目信息真换路由、下载在本地单集给「已经在本地了」）。

其余：`--only=skin` 16/0、`test_mobile_shell_guards` 12 OK、`unittest` 652 OK、
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。

## 第十五轮 · 阅读页悬浮播放条按原型重做（2026-12-06）

用户指出「悬浮播放器和原型不一样」。对照原型 `reader()` 的 `.rd-bar`，差得确实远：

| 原型 `.rd-bar` | 之前实现（借桌面 `footer.dock` 改样式） |
| --- | --- |
| 顶部 3px 进度线（accent 填充） | 桌面 `.pbar` 被塞进来，时间/总长留着又藏掉，看着像没有 |
| 时间 `12:45`（12px 600 等宽） | 塞进 `pcontrols` 首位的临时 span |
| ↺ 旋转箭头 44px（无底色） | 桌面 `−15″` / `+30″` 米色圆形文字按钮 |
| ▶ 48px、无阴影 | 桌面 `#play` 54px + 桌面阴影（截图里还有一圈白边） |
| 右侧「收起阅读页」slide 图标 | 桌面「⋯」三点 |

改法：桌面底栏在阅读页整条 `display:none`，由 `21-mobile-shell.js` 自己铺一条
`.mt-rd-bar`（`mtRdBarEnsure / mtRdBarClick / mtRdBarSync / mtRdBarBindAudio`）：
- 结构 1:1 原型：`.rb-line > i` 进度线 / `#mtRdTime` / ↺ −15 / 48px 主键（play·pause 两个 svg 靠 `.playing` 翻面）/
  ↺ +30 / `.sp` 弹性 / slide 收起；
- 动作全部转发已有按钮（`#back` / `#play` / `#forward`），拿不到时才退回 `seekBy` + `audio.play()`，不重造播放逻辑；
- `timeupdate / play / pause / durationchange / loadedmetadata / ended` 一处同步「时间 + 进度线宽度 + 播放态」；
- 符号沿用原型 `i-rotate` / `i-slide` 的 path，不新增全局 sprite。

### 门禁

`--only=rd` 组 12 项 → **25 项**，总 **132 → 145**：
悬浮条结构（时间 + ↺/▶/↺ + 收起、没有 ⋯）、贴底 12px / 左右各 12px / 高 60 / 顶部 3px 进度线、
主键 48px 且 `box-shadow: none`、桌面 `footer.dock` 在阅读页整条下线、点 ↺ 时间真的变、
点主键播放态翻面再点回去、点收起离开阅读层且条跟着藏起来。

模拟器（MuMu，WebView 110）实测：条高 60 / 左 12 / 底 12 / 进度线 3px / 主键 48×48 / 条底 `rgb(255,255,255)`；
00:17 → 点 ↺ 变 00:47（进度线 14.59% → 39.59%）；播放态 `playing` 类正确翻面，暂停/播放各一次都生效。

其余：`unittest` 652 OK、`check_layers` / `check_arch` / `check_theme_specificity` / `test_mobile_shell_guards` 全绿。

## 第十六轮 · 阅读页支持「双语 / 仅英文 / 仅中文」（2026-12-06）

用户一句「支持双语单语切换」。之前手机端根本没有入口：`reader.lang` 只在桌面设置页和
`#dockLangBtn` 上改，手机壳把 `footer.dock` 藏了（第十五轮起整条下线），阅读页里换不了。

### 落点：Aa 排版浮层顶部

原型 `sheetBody()` 的 `'trans'` 屏（并排显示 / 点按显示 / 关闭）只挂在**横屏播放器**的
`ll-sec` 里，竖屏 reader 顶栏没有；为了竖屏 reader 顶栏 1:1 不塞第五颗按钮，
把三档收进已有的 `Aa 排版` 浮层第一行，用原型 `.opt` / `.seg` 那套视觉（`.mt-sht-opt` + `.mt-sht-seg`）：

- 文案：`译文` + 副标题「英文与中文怎么排」，三档 `双语 / 仅英文 / 仅中文`；
- 这一集没有中文（`state.zhVtt` 空且 `state.cues` 里没有 `zh`）时，「仅中文」置灰并提示「这一集还没有中文文字稿」；
- 写的是**同一条共享偏好** `reader.lang`（`myt-reader`），桌面设置页和 `#dockLangBtn` 看到的是同一个值；
- 切换后 `mtRebuildCues()`（有 vtt）或 `renderCues()`（纯 JSON 稿）重渲染，40ms 后
  `paint(true)` 补回当前句高亮与竖条，底部 toast「已显示双语 / 只显示中文 / 只显示英文」。

默认值从 `'en'` 改成 `'both'`：原型 reader 每句都是英+中，双语节目一进来只给英文像「没译文」。

### 顺带修掉的真 bug：词级 JSON 的 `zh` 字段被丢掉

验证时发现「切仅中文，正文还是英文」。根因不在切换逻辑，在 `subtitles/kernel.js` 的 `parseJson`：
它只从 `body`（`en\nzh` 拼一行）里分语言，而 `<audio>.transcript.json` 这个契约把译文放在同段的
`zh` 字段里（`segments[{start,end,text,zh}]`）。结果 `zhVtt` 恒为 `null`，`merge` 里
`lang==='zh' && !cues.some(c=>c.zh)` 又把语言退回 `en`——「仅中文」看着像没反应，
双语模式也永远只有英文行（前几轮阅读页截图里一直没有中文行就是这个）。

改法：`parseJson` 额外认 `s.zh`（`zhText = split.zh || s.zh.trim()`），没有 `body` 时
`text` 照旧当英文；`tests/test_player.py` 加 `test_parse_json_reads_zh_field`
（英文行不变 / `zh` 进 `zhVtt` / 双语挂 `.zh` / 没译文的那句留空不串行 / 仅中文换正文）。

### 验收

门禁总数 **145 → 150**：`--only=rd` 组断言排版浮层 8 个 `.seg`（含 `langSegs === 3`）、
「切仅英文写回 `myt-reader` 且档位跟随」「译文双语可命中」「切回双语同样落盘并回选」。

模拟器（MuMu，WebView 110，x86_64 debug 包重装）实测 8 段 fixture：
- 清掉 `myt-reader` 重进 → 默认双语，`#transcript .zh` 8 个，当前句高亮 + `00:05` 时间戳；
- 切「仅中文」→ 首句 `00:05 每次灯灭，我都会回到楼梯间。`，`.zh` 0 个，`.cue.active` 与时间戳保留；
- 切「仅英文」→ 首句回到英文；
- 切回「双语」→ `.zh` 恢复 8 个、仍停在当前句。

其余：`unittest` 653 OK、`test_mobile_shell_guards` 12 OK、`check_layers` / `check_arch` /
`check_theme_specificity` 全绿、`check_ui --launch --diff` 39/0（默认改双语后桌面布局指纹未变）。

## 第十六轮补 · 电台页「不和谐」：左缘参差 + 药丸切内容（2026-12-06）

用户截图指出电台页看着乱。量下来两处是硬伤：

1. **直播卡、chip 行比标题多缩进 20**：`.mp-live { margin: 8px 20px 0 }`、`.mp-chips { padding: 0 20px }` 都写在
   `.mp-sec`（`padding: 0 20px`）里面，20 吃两遍——卡片左缘 40、宽 280，标题/电台行左缘 20、宽 320；
   骨架态 `.mp-live-skel` 一样多缩进 20。改成卡片 `margin: 8px 0 0`、段落内 chip 行 `margin: 0 -20px`
   （全出血滚动、首枚 chip 回到 20）、骨架同步。实测三处左缘都回到 20，卡片宽 = 行宽 = 320。
2. **迷你药丸把内容切一半**：药丸是 `position: fixed` 浮层，滚动区只加了 `padding-bottom`，
   首屏正好把 chip 行切成上下两半。改成「有在播时滚动区收在药丸上方」：
   `.app:has(> .mini-player:not([hidden])) .shell-main { margin-bottom: calc(--nav-h + --safe-b + 76px) }`，
   药丸坐标不动（仍悬在底栏上方 8），内容不再从它身下穿过；`:has` 在 WebView 110 上可用（站点已在用）。

门禁 150 → **152**：电台组加「直播卡 / chip 行 / 标题 / 行四个左缘同一条线、卡片宽等于行宽」与
「有正在播放时 `main.bottom` 在药丸上方且间距 ≤20」。模拟器（MuMu，x86_64 debug 重装）实测：
左缘全 20、卡宽 320、`main.bottom 476` / 药丸 `top 484`（8px 缝）；首页 / 播客库 / 设置同一条占位，
`check_ui --launch --diff` 39/0 未动桌面。

### 追加：药丸改回原型穿透（同日，用户拍板）

上一小节第 2 条（把滚动区收在药丸上方）已**回退**：用户对照原型要求「内容穿透药丸」。
原型 `.minibar` 是 `absolute; bottom:96px` 悬浮在滚动区上，内容从它身下走过、不另留占位。

现在只保留滚动区自身的 `padding-bottom`（`--nav-h + --safe-b + 100px`）：

- 静置时药丸压住列表行（与原型的既定观感一致），chip 行正好压在药丸上沿；
- 滚到底时最后一行仍在药丸上方留 60px（实测 `last.bottom 424` / `pill.top 484`）。

门禁那条断言改成反向：`shell-main` 的 `margin-bottom === 0` 且 `main.bottom > pill.top`（穿透），
防止以后又有人加 `margin-bottom` 把滚动区缩上去。总数仍 152。

### 第十八轮：三张截图（网格 / 合集 / 周柱）+ 设置页切页闪一下

用户给了播客库、发现合集、本周收听三张图（「封面一高一低」「其余两张不和谐」），
外加一句「打开设置动画为什么会当前页面先闪一下才切换」。四个问题都是先写探针量出来再动的：

1. **切页「先闪一下」= 旧页播了进场关键帧**：`mtRouteDirection` 在切页前就写了
   `html[data-mt-dir="push"]`，此刻旧页仍是 `.page.active` → 命中 `… .page.active { animation: mtInPush }`
   （0,4,1 压过基础 `.page.anim-page-leave{animation:none}`），于是旧页先淡到 0 再带 0.34→0.65
   透明度滑回来（探针逐帧 opacity：`0/0/0/0.338/0.647`）。修法：加一条同权重、写在后面的
   `html[data-ui="mobile"][data-mt-dir] .page.anim-page-leave{animation:none;opacity:0;translate:-12% 0}`，
   并把 `mtInPush/mtInPop` 里的 `opacity` 去掉。
2. **切页后整屏空白 120ms**：进场 `animation-delay:120ms` + `opacity:0` 起，而旧页在切页那一刻
   就 `display:none`（原型靠「旧页截图层」兜底）。修：delay 归零，动画只做位移不做透明度，
   画面由「旧页 200ms 线性淡出」兜住。实测 `leaveAnim==="none"`、`worstBlankRun===0`。
3. **播客库两列封面一高一低 9px**：`.mp-pcell` 是 `<button>`，Chrome 把按钮内容竖直居中，
   同一行里名字一行的那张被拉伸后封面被下推。修：`.mp-pgrid > .mp-pcell` 显式
   `display:flex; flex-direction:column; justify-content:flex-start`。
4. **精选合集卡「不和谐」三处**：`margin: 0 -20px` 全出血（比标题宽 40）、简介 `slice(0,80)` 断在
   `conn` 词中间、副标题「4 个节目」但只渲染 3 张封面且集数只加了那 3 个。修：卡片 `margin: 0 0 12px`、
   简介按词边界切 96 字 + 两行 `-webkit-line-clamp`、渲染整组封面（>12 才截断、行内横滑）+ 集数同源。
   实测「4 个节目 · 共 1329 集」对应 4 张封面，卡 20→340。
5. **本周收听柱子语义反转**：`.on` 用的是 `i === 0`（是不是今天）而不是「有没有听过」，
   真机上是「今天 0 秒一根红柱、听过的那天一根灰柱」；「我的 · 本月收听」同款，一并修。
   顺带 `<i>` 的 `width:6px` 会把 flex 相邻柱撑到 233 宽 —— 空天改用**背景图**画圆点
   （`background-size:6px 4px`），`span.today` 加粗标今天。

门禁 152 → **163**：lib 组加封面齐平（现造一行短名 + 两行长名）、disc 组加合集内缩与两行截断、
stats 组加周柱/月柱（补种 `myt-subs`，否则首页走空态没有 `.mp-week`）、motion 组加
「退场页不播进场帧 + 全程无空屏」。模拟器（x86_64 debug，pid 11519）实测：封面 top 274/274、510/510，
合集卡 20→340 且 4 张封面，周柱 6 点 + 1 红柱 34px + 「日」700，转场 `minOp 1 / blank 0`。
`check_mobile_ui` 163/0、`unittest` 653 OK、`check_ui --launch --diff` 39/0。

## 第十九轮（2026-12-06）· 发现页排行榜换成真 Apple 榜单

用户一句话：「排行榜点击是其他页面」。探针先量出两件事：

- 点排行榜**卡片** → `#/podcast/the-daily`，正常；
- 点标题右侧那颗 `美国 · 总榜 ›` → `hash=#/search`、页面标题变「搜索我的播客」——这就是
  「其他页面」。原码写死 `data-route="search"`（原型 `app.js:218` 那颗按钮是
  `data-act="toast" data-arg="切换地区"`，原型没有榜单详情页）。

顺着这条线发现口径本来就是假的：桌面端早就有 `app.chart`（Apple 前 50，`loadChart` /
`setChartStorefront` / `setChartCategory` / `CHART_STORES` / `onlineRowHTML` 全在 06 层），
手机端却一直拿「本站目录按集数」凑 8 张、标题硬写「美国 · 总榜」。于是不是改 route，而是整块重做：

1. **发现页那一节改吃真榜单**：`mtChartSectionHTML()` 出 `[data-mtchart="open"]` 胶囊，
   标题按当前 `storefront/category` 显示「中国大陆 · 总榜」「美国 · 喜剧榜」；
   卡片 `chart.rows`（前 8），无数据且 `chartSupported()` 时 `mtChartPull()` 拉一次再重画那一节；
   浏览器模式（`chartSupported()=false`）回落本站目录，标题写「本站 · 按集数」，仍是 8 张。
2. **点标题开 `#mtChartSheet` 浮层**：22 地区 chips + 总榜/10 分类 chips + 前 50 行，
   行内按状态出「订阅 / 已订阅 / 打开」；点地区 `setChartStorefront`、点分类 `setChartCategory`、
   失败 `data-mtchart-retry` 重拉。浮层**必须挂 `document.body`**——挂 `#page-discover`
   会被 `> *:not(#mtDiscoverBody){display:none!important}` 压成 h=0。
3. `mtChartWatch()` 400ms 盯 `chart.loading`：浮层边拉边刷，取完 `mtRepaintChartSection()`
   让页面那一节跟着换地区/分类（同一次取数两处同步）；关闭浮层时若还在 loading 继续盯完，
   否则页面停在回落卡片上。
4. **外站卡点开的「节目详情」弹窗在手机上版式是坏的**：`.online-detail*` 在这套手机样式里
   一条都没有，封面 700px 撑满、标题贴左缘被切、正文零内边距。补 `html[data-ui="mobile"]
   .online-detail { padding: 2px 20px 6px }` + hero 横向（封面 96×96、标题在右、
   简介 `max-height:30vh` 可滚），封面首字母 `span` 在桌面 `z-index:0` 压 `img`，手机端补
   `img{z-index:1}`。

门禁 163 → **169**：disc 组加「入口无 `data-route`/`href`」「入口可命中」「浮层打开且
`hash` 仍 `#/discover`、面板 ≥ 半屏、`regions>=20`、`cats>=6`」「默认总榜选中」
「关掉后节点摘除、路由不变」（关浮层必须点 `#mtChartSheet .mt-chart-x`，用
`[data-mtchart-close]` 会命中全屏 scrim）。模拟器（x86_64 debug，pid 13137）实测：
标题「中国大陆 · 总榜」、卡片 声动早咖啡/凹凸电波/岩中花述、浮层 50 行、切美国后页面同步、
外站卡弹窗封面 96 且标题不切、正文可滚。
`check_mobile_ui` 169/0、`unittest` 653 OK、`check_layers` / `check_arch` / `check_theme_specificity`
全绿、`check_android_shell` 56/58。**仍红两条**：A34 / A34b —— 队列行左滑露出「移除」
从未实现（`src/player-js/` 里搜不到 `swiped` / `mt-swipe-act`），留作下一轮。


## 第十九轮续（2026-12-06）· 同类入口审计：两处「点它却落到别处」

用户接着说「继续找相似bug」。做法不是再猜一个页面，而是把手机端**可见**的入口逐个走一遍
（`offsetParent` + `getBoundingClientRect()>0` 过滤掉桌面残留在手机壳里 0×0 的废按钮），
记录「点了之后 hash / 打开的浮层」，再按「文案说的」对「实际去的」逐条核。走完 17 个页面
（home / discover / library / radio / me / stats / history / queue / downloads / favorites /
bookmarks / notes / listening / local / inbox / settings / search），字典里两处对不上：

1. **「书签」→ 收藏**。`07-routes-pages.js` 里 `page === 'bookmarks'` 只要字幕插件没开就
   `navigate('favorites')` 直接走人（桌面靠这个避免空页）。手机端用户点「书签」，看到的是
   「收藏」列表且毫无提示 —— 与发现页排行榜那颗 `data-route="search"` 同一类。
   改：手机不静默改道，留在书签页，空态写「书签来自文字稿：在句子上点 ☆ 收藏当前句才会出现在
   这里。」+ `data-mt-pane="modules"` 按钮直达「设置 · 模块开关」；新增
   `mtGotoSettingsPane(key)`，按 `.settings-pane.active` 是否真的切过去重试（最多 8 次 × 100ms），
   不写死一次 240ms 的延时（设置页是异步渲染，点早了就空转）。桌面保持原行为。
2. **搜索分段「生词」其实是「文字稿库」**。`21-mobile-shell.js` 的 chips 表写
   `['library', '生词']`，而桌面同名 tab 叫「文字稿库」；且文字稿模块关着时这两个 chip 照样出，
   点下去桌面 `renderSearch` 会静默把 `library/transcripts` 退回 `all`，看着像「点了没反应」。
   改：文案对齐「文字稿库」；`mtSubtitlesOn()`（`lazyFn('04-local-audio-plugin-host','subtitlePluginOn')`）
   为假时只出「全部 / 节目 / 单集」，paint 时当前 tab 不在 chips 里回落 `all`。

顺带排掉的假阳性（都实测正常，别当 bug 改）：`主题外观›` 落在 `#/settings` 后 **确实** 切到了
`pane-theme`（之前量的 `.pane.on` 类名是错的，手机用的是 `.settings-pane.active`）；
`全部功能›` 打开的是「更多」面板（列出全部模块，不是搜索页）；`换一批` 在 demo 只有 4 条推荐时
offset+5 会绕回同一组；发现页那三颗 `data-discover-tab` 在手机端是 0×0 的桌面残留，用户点不到。

门禁 169 → **176**：新增 `me` 组 7 条 —— 书签留在书签页、空态文案与出口按钮、按钮直达
`pane-modules`、主题外观直达 `pane-theme`、搜索 chips 不再有「生词」、模块关时只有 3 个 chip。
新组收尾要 `location.hash='#/home'`：第一版停在 `#/search`（整屏搜索 + `mt-search-mode`），
紧跟的 skin 组 7 条「收起 / …」全被 `#app` 挡住，变成假红 —— 这条也写进 AGENTS 已知坑。
实测 `check_mobile_ui` 176/0、`unittest` 653 OK、`check_layers` / `check_arch` /
`check_theme_specificity` 全绿；模拟器（x86_64 debug，pid 14156）上「书签」留在书签页、
搜索 chips 是「全部 / 节目 / 单集 / 文字稿 / 文字稿库」。

## 第十九轮续二（2026-12-06）· 队列行左滑「移除」

待做清单里第一条。`check_android_shell` 的 A34/A34b 早就写着「左滑露出移除、点掉后行被移除」，
但 `src/player-js/` 全局搜不到 `swiped` / `mt-swipe-act` —— 功能从来没实现过，那两条一直红。

实现（`21-mobile-shell.js` + `player-mobile.css`）：

1. `paintQueueMobile` 每行外面套一层 `.mp-swipe`（`overflow:hidden` 夹住红块）：
   `<div class="mp-swipe" data-qidx="i"><button class="mt-swipe-act" data-remove-queue="i">移除</button><div class="mp-qrow" …>…</div></div>`。
2. `mtQueueSwipeBind()`（幂等，`window.__mtQueueSwipeBound`）document 级 pointerdown / move / up：
   位移 >8px 才分轴，横向才接管、竖向交还滚动；拖动时 `.is-dragging` 关掉 transition；滑过 56dp
   停在 -88px 并置 `data-swiped="1"`；滑开一行会收起其他行。
3. **红块自己处理移除**：capture click 里命中 `.mtQueueBody .mt-swipe-act` 就
   `preventDefault + stopPropagation` → `app.queue.splice` → `saveQueue` → `renderQueue` →
   `paintQueueMobile()`。只交给 desktop 的 `[data-remove-queue]` 会「数据变了、手机列表没重绘」，
   A34b 就一直 `rows=2 stillOpen=true`。
4. `touch-action: pan-y`（`.mp-swipe .mp-qrow`）：不写这条，真机上横向手势会被 WebView 判成滚动、
   直接发 `pointercancel` 把指针收走 —— adb 真手势实测 trace 是
   `pointerdown → pointermove → pointercancel`，`pointerup` 根本不发，怎么滑都不动。
   浏览器里 pointer 事件不受影响，所以门禁绿、真机红，这条坑单独记进 AGENTS。

被左滑壳顺手拆掉的东西：`mtBindQueueDrag` 原来拿 `row.parentElement` 当拖动容器，套壳后每层只有
一个行、永远排不动（门禁「拖动后顺序变了」红）。改成「容器 = 行的父节点且必须是 `.mp-swipe`，
移动的也是这层壳，`cells()` 用 `host.children` 过滤」，没有壳的 `.mp-qrow`（单集章节页）直接不参与；
换成 `#mtQueueBody` + `querySelectorAll('.mp-swipe')` 会让单集章节的 `insertBefore` 抛
`NotFoundError`（门禁「运行期没有未捕获异常」红）。

门禁：`check_android_shell` 58/58（A34/A34b 改测手机行 `#mtQueueBody .mp-qrow` + `.mt-swipe-act`）；
`check_mobile_ui` 176 → **178**，qdrag 组补两条（左滑 120dp 露出「移除」并停在 -88dp；点掉后
行真的少一条且红块收起），测完 `hashForce(playerHash)` 回播放器，否则紧跟的 skin 组 7 条假红。
本次账：`check_mobile_ui` 178/0、`check_android_shell` 58/58、`unittest` 653 OK、
`check_layers`（1287 顶层函数 / 34 模块）、`check_arch`、`check_theme_specificity` 14/14 全绿。

## 第二十轮（2026-12-06）· 入口 / 文案与实际去向不符（同类型扫尾）

沿用第十九轮那批「点它却落到别处」的口径，这次把手机壳里所有可见入口按页走了一遍
（设置 9 行、我的 9 行、播客页、单集 4 chip、播放器 8 芯片、笔记页、全部功能面板、
播客库视图与 chip、发现页 chip）。确认并修掉 5 处：

1. **设置页「文字稿与字幕」「AI 接口」落到「插件」**。根因在桌面：
   `08-study-ai.js` 的 `openSettingsPane` 在字幕插件关着时把 `reader/study/models`
   静默改落到 `plugins`。桌面合理（那三组确实基本是空的，落过去引导开启），手机不行 ——
   pane 里字号 / 行距 / 阅读宽度 / 识别模型 / 接口配置全都能用（实测 13 个 `.setting-row`），
   改道纯属多余，用户看到的就是「点它却去了别处」。
   改法：改道条件加 `document.documentElement.dataset.ui !== 'mobile'` 豁免；
   手机进分组后 `mtPanePluginHint(page, key)` 在 pane 顶部挂一条
   「这些设置要开启「文字稿」插件才会生效。／ 去开启插件」（后者 `data-mt-pane="plugins"`）。
2. **「去开启插件」点完没反应**。`mtGotoSettingsPane` 无条件 `navigate('settings')`，
   已经在设置页时 `applyRoute` 会重绘列表、把分组复位成第一组，和要切的组抢同一个
   `.settings-pane.active`，实测最后停在 `pane-play`。改成先看 `mtHashArgs()[0]`，
   已在 `settings` 就直接切。（顺带修掉两处把 `routeHash()` 当「读当前路由」用 —— 它是
   **构造** hash 的函数，`routeHash()` 恒返回 `#/undefined`，那两处判断一直是假的。）
3. **电台「添加 ›」是死键**。委托里调 `radioOpen()`，等于把本页 `innerHTML` 重画一遍：
   没有添加界面、没有 toast、hash 不变。按原型 `addStation`（`app.js:782`）补
   `mtRadioAddSheet()`：「添加电台」+ 关闭 + 搜索框 + 三条入口（粘贴直播流地址 /
   按城市浏览 / 从 OPML 导入）。真功能仍在 20 层：搜索过滤当前已加载电台点即播、
   城市按钮切 `radioSavePrefs({country})` + `radioLoad()`、直播流走 `radioAddMine`、
   OPML 走临时 `input[type=file]` + `radioImportMine`。20 层相应补导出
   （`radioAddMine / radioImportMine / radioMine / radioLoad / radioSavePrefs`）。
4. **空态文案指了不存在的按钮**：队列页与播放器队列浮层写「在播客或单集页点「＋ 队列」」，
   单集页 chip 实际叫「加入队列」、播客行内叫「队列」；下载页写「点「⤓ 整集下载」」，
   实际叫「下载」。一律改成界面上的真名。
5. **只有图标的顶栏键把路由键当读屏名**：下载页 `aria-label="downloads"`、笔记页
   `aria-label="notes"`。`mtTopAction` 加可选 `label`，分别给「刷新下载」「新建笔记」。

真机复验时又撞到一处同类：**「‹ 返回设置列表」只有文字那么宽**（`inline-flex`），
点条带右侧空白命中的是 `.settings-backbar` 容器，`closest('[data-settings-back]')`
为 null 直接 return —— 返回键像坏的，连带「返回后再点别的行」也点不动
（`getBoundingClientRect` 量到 0×0）。改成 `bar.onclick = () => setSettingsMode(page, '')`
整条可点 + 按钮 `width:100%`。

门禁：`check_mobile_ui` 178 → **188**（me 组：reader 落点 / 说明条 / 说明条直达插件 /
study 落点 / 返回条点空白回列表 / 电台浮层三行 / 浮层真能加入我的电台 / 两个 aria）；
`test_mobile_shell_guards.py` 12 → **16**（禁止「＋ 队列 / 整集下载」串、电台「添加」
必须开浮层且不许调回 `radioOpen`、`openSettingsPane` 必须豁免手机、返回条必须整条可点）；
`unittest` 653 → **657**；`check_android_shell` 58/58；`check_layers`（1289 顶层函数）、
`check_arch`（直连 96 / 基线 98）、`check_theme_specificity` 14/14 全绿。
桌面 `check_ui --launch --diff` 布局指纹一致，剩下「封面图已解码 / 缩放锚点」两条
受图片加载与机器负载影响（模拟器 + gradle 同时在跑），单独重跑即过。

走查环境两条坑也记进 AGENTS：`python -m http.server` 不发 `Cache-Control`，
Edge 会启发式缓存子模块（改了 JS 像没生效，要 `Network.setCacheDisabled`）；
headless 长跑几十分钟会整页卡死（`Runtime.evaluate` 超时、`elementFromPoint` 全落 `#app`），
先重启 Edge 再判断。

## 第二十轮续（2026-12-06）· 书签只能看不能加，生词写着「点」其实是长按

继续按「文案承诺的动作在手机上做不到」扫了一轮，落点是阅读页的两块面板。

1. **「收藏当前句」入口在手机上不存在**。书签页空态、文字稿库空态、生词空态都写着
   「点 ☆ 收藏当前句」，但手机播放器芯片只有速度 / 睡眠 / 章节 / 队列 / 译文 / 下载 /
   分享 / 收藏，那颗 ☆ 是桌面播放器 rail 上的 `<button data-rail-action="bookmark">`，
   手机被 CSS 整块藏掉 —— 书签只能看、没法加。
   补：`21-mobile-shell.js` 新增 `MT_BOOKMARK_KEY`（取 05 层常量）、`mtRdCueInfo()`
   （优先读 `#transcript .cue` 的 `.stamp` / `span[lang=en]` / `.zh`，取不到才退回
   `state.cues[state.activeCue]` —— JSON 文字稿与实时 ASR 是两份句表）、
   `mtRdBookmarkAt()`、`mtRdToggleBookmark()`；阅读页「⋯」更多面板在「复制当前句」
   之后插入一行，文案随状态在「收藏当前句 / 移除当前句书签」之间切换，副标题写
   「书签页按句跳回来」。三处空态统一改成「阅读页点右上「⋯」→「收藏当前句」」。
   设备端到端：真触摸收藏 → `myt-bookmarks` 多一条 `local-files|fixture-ep|5`
   （en / zh / t 都对）→ 重启后进书签页仍能看到卡片 → 点卡片落
   `#/player/local-files/fixture-ep?t=5` 并从 5s 起播 → 再点「移除当前句书签」归零。

2. **生词空态写「点任意单词」**，实际短按是跳到那个词的时间点，查词要长按 560ms
   （`builtin-plugins/subtitles/view.js` 的 `press` 定时器）；而且整套挂在 study 插件上
   （`lookupWord` 第一行 `if (!studyPluginOn()) return`），插件关着时长按什么都不发生。
   改成「在文字稿里长按任意单词」；study 关时该 tab 直接给「去开启插件」出口
   （`data-mt-pane="plugins"`），`mtReaderClick` 里对这类按钮先 `mtSetReaderMode(false)`
   收起阅读层再 `mtGotoSettingsPane` —— 否则设置页被阅读层盖着，看着又像没反应。

3. 书签 tab 空态去掉重复的「阅读页」三个字（本来就在阅读页里），
   面板空态 `.mp-note` 上间距由 6px 改 14px、左右对齐列表项 18px。

**一个反例，记下来省下次返工**：骨架 `base.html` 里书签页副标题写着
「播放器里点 ☆ 收藏当前句，随时跳回。」，我一度给 `#bookmarksSub` 加 id 并在手机端改写。
设备实测 `html[data-ui="mobile"]` 下整个 `.page-head` 是 `display:none`（0×0），
这句手机上根本不显示 —— 改的是死代码，已回退。手机能看见的只有 21 自己画的那层。

门禁：`check_mobile_ui` 188 → **200**（rd 组 +6：注入同构 `.cue`、⋯ 面板有「收藏当前句」、
点它写库、再点移除、生词空态必须含「长按」、生词出口先收阅读层再落 `pane-plugins`；
「⋯ 更多」行数 7 → 8）；`test_mobile_shell_guards.py` 16 → **17**（书签空态必须指向
阅读页「⋯」）；`unittest` 657 → **658**；`check_layers`（1292 顶层函数 / 34 模块）、
`check_arch`（直连 96 / 基线 98）全绿。

源码侧只动 `21-mobile-shell.js`（+`17-mobile-nav.js` 返回条、`20-radio.js` 导出、
`08-study-ai.js` 手机豁免、`site/player-mobile.css`），`build_player_js.py` 重建
`site/player/`（34 模块）；出包 3 次（每次核 `.so` 时间戳晚于 `site/`），
`x86_64 debug` 103.20 MB 装机 pid 逐轮 21328 → 21658 → 22163 → 22394。


## 第二十一轮（2026-12-06）· 「继续扫所有地方」：全站点击遍历 + 两类「反应对不上」

前二十轮修的是一类 bug：入口在、点了也动了，但落错地方 / 文案指了不存在的按钮。这一轮换成自动遍历：
把每个页面里所有可点元素（`button:not([disabled])`、`data-route`、`data-mtchart`、`data-stday`）
逐个真触摸点一遍，点击前做「滚动稳定 + `elementFromPoint` 命中自己」校验，点击前后比对
`hash / page / player-open / sheet / toast / innerText 指纹 / chip 态`。约 300 次点击。

**结论：死键为零。** 前几版扫描器报的 20 多个 DEAD 全部是探针缺陷：
没 `scrollIntoView`（坐标落到别的元素上，出现「settings 点插件落到 radio」）、横滑卡片在视口外、
快照只看 hash 不看内容（局部重绘被判死）、采样 560ms 早于 `data-play-episode` 的 600ms 延迟跳转、
扫描自己点了「订阅」把推荐池清空。真正剩下的是下面三件「有反应但对不上」：

1. **「我的 · 历史」与历史页不同源**。`meHistoryCount` 读 `app.played`（听完标记集合），
   历史页列 `readAllProgress()`。设备实测「历史 0」而历史页 5 条 —— 改成同一个数。
2. **书签页在字幕插件关着时一律显示「启用文字稿模块」**，可「我的」角标写着「书签 1」。
   有数据就列卡，只有真·空态才提示开启模块（空态文案仍指向阅读页「⋯」）。
3. **书签卡 / 历史行点了没反应**。它们是 `data-resume`，桌面那条委托只把播放器换成那一集
   （面板在侧栏）；手机点完 hash 不变、屏幕一动不动。手机点击层扩展成
   `'[data-play-episode],[data-resume]'`，同样 600ms 后进播放器（`?t=` 带上进度）。

**验证**：门禁 203 项（me 组 20→23，新增「历史数字 = 历史页条数」「书签有数据必列卡」
「书签卡点了进播放页」）；静态守卫 20 条（新增 `EntryPointGoesSomewhereTests` 三条）；
`unittest discover` 661 OK；`check_layers` / `check_arch` OK。
真机（MuMu，x86_64 debug）：我的「历史 5」= 历史页 5 行；书签页 1 张卡（引文 + 中译 + 本地文件 · 00:05），
点卡落 `#/player/local-files/fixture-ep?t=5` 并从 5s 起播。

**顺手记下的未改项**：
- `#/listening`（收听模式）在手机上仍是桌面四张卡（`mp=0`），没有 1:1 手机版；改动面大，单列。
- 队列「移出队列」（`data-remove-queue`）走桌面路径，浏览器实测会弹一次「这档节目没有上一集了。」
  （在队列只剩 1 集时点到的其实是「上一集」的相邻按钮，属探针误触，未复现为真 bug）。
- 发现页无真榜单数据时标题写「本站 · 按集数」，点开浮层是「这个榜单还没有数据 + 重试」——
  文案与浮层内容不呼应，但可用，暂不动。

---

## 第二十二轮（2026-12-07）：收听模式 1:1 + 榜单空态 + 全站按压反馈 + 文案复核

上一轮结尾留了三条「未改项」，这一轮全做，并加了第四条：手机上没有 hover，可点元素按下去
没有任何回应，点完才知道点没点上。

### ① `#/listening` 手机版（1:1 重画）

手机端此前**完全没有**这一页的手机绘制：`applyRoute` 分发链里没有 `listening` 分支，
页面上摆的就是桌面那四张 `.card`（门禁量 `#page-listening > .card` 全是 0×0 但仍是 DOM 顶流）。
原型 `modes()`（`prototypes/android-redesign-2026/app.js` ~536 行）是四张 `.mode` 卡 + 一句说明。

**关键取舍：卡片只打包 App 真正有的三项**。原型 tags 里有一半是这版 App 没有的旋钮
（屏幕常亮 / 蓝牙键映射 / 播客封面动效），照抄就是「文案说的事界面做不到」。
四张卡 = `app.appearance`（default / car）× `app.cont`（single / continuous / radio）× 睡眠
（`app.sleepUntil` / `app.sleepEnd`）：

- 专注 = 默认界面 + 播完即停 + 无睡眠
- 通勤 = 简洁驾驶 + 连续播放
- 睡眠 = 默认界面 + 播完即停 + 30 分钟
- 连听 = 默认界面 + 节目电台 + 无睡眠

卡片高亮**由这三项反推**（`mtListenModeNow()`），不新增存储键 —— 老数据不用迁移，
也不违反「新增持久化字段要登记版本」那条。三项对不上任何一张卡时四张全灭，
页面给一句「现在这组设置不对应任何一种模式：界面、播完之后、睡眠定时可以单独改。」

页尾按手机现有入口接上「播放列表 / 离线单集」两段（这两页在手机上本来只有收听模式能进）。
播放列表行**手搓**而不是复用 `mtListRow`：那一行右端自带播放圆钮，再跟一颗删除 ✕ 会把
两个动作挤在一起；这里整行=播放、右端只留 ✕。

### ② 简洁驾驶必须在手机播放器上真的生效

`body.car-mode` 桌面那版只改 `.reader` / `.dock`，手机播放器是 `.mt-pc-*` 另一套结构，
所以「界面」里 car 的说明在手机上是空头承诺。`player-mobile.css` 新增 47.1 段：
隐藏 `.mt-pc-chips`、封面缩到 96×96（**不是删掉**，见下）、`#mtPcTitle` 24px、播放键 84×84、`.mt-pc-btn` 56、
进度轨 6px；再用 `.mt-pc-seek{margin-top:auto}` + `.mt-pc-ctl{margin-bottom:auto}` 让
「进度条 + 控件组」整体在剩余空间里垂直居中（首版漏了这两条，实测下半屏一片空白）。
界面里 car 的说明文案也另写：桌面「隐藏正文」在手机上不成立，改成
「收起封面和功能芯片、放大播放键，开车或走路时一眼看清」。

### ③ 榜单空态与浮层呼应

`mtChartSectionHTML` 没真数据时页签写「本站 · 按集数」并摆 8 张本地卡，而浮层
（`mtChartSheetPaint`）只回「这个榜单还没有数据 + 重试」—— 点开像「列表被清空了」。
改法：回落名单抽成 `mtLocalChartTop()`，`mtLocalChartCards` 与新增 `mtLocalChartRows`
共用同一批 8 档；浮层的 `chart.error` 与 `!chart.rows.length` 两个分支都在提示后追加
「下面是本站按集数排的前八档（点一下进节目）」+ 8 行。空态文案补上原因
（「离线或被榜单接口限流时常见」），并去掉临时那颗「换中国大陆」按钮（地区 chips 本来就在浮层里）。

### ④ 全站按压反馈

`player-mobile.css` 第 48 节：默认 `button/[role=button]:active` → `scale(.96)` + `opacity .84`
（`transition 120ms ease-out`、`-webkit-tap-highlight-color: transparent`）；
铺满整行的 `.mp-lrow / .mp-qrow / .settings-row / .me-row / .mp-setrow` 与 `.mobile-bottom > button`
只压 `--surface-2` 不缩放（整列缩放会跳）；`.mt-pc-play / .mp-btn.primary / .mp-empty-act .btn`
只压暗不缩（大圆钮缩放会抖）；div 承载点击的 `.mp-ncard / .mp-chart / .mp-collect / .mp-live`
用 `:active` 冒泡 + `scale(.975)`；`@media (prefers-reduced-motion: reduce)` 全部退化。
**没有给按钮开 `will-change: transform`** —— 每个按钮一个合成层，内存不划算。

### ⑤ 文案复核（新一轮，抓出四处）

全页 innerText 抽 `「…」` 里的按钮名，再回正文里核对是否真有这个按钮（`walk63-copy.mjs`）。
这次抓到的不是文案，是**文案背后的功能缺口**：

1. 播放列表空态写「在单集页点「＋ 列表」」—— 那颗是桌面单集页的 `.btn.ghost`，手机单集页
   chips 只有 加入队列 / 下载 / 收藏 / 分享。补了一颗 **「加入列表」**（`data-list-episode` →
   10 层 `addToPlaylistDialog`，手机上它是底部浮层），空态文案跟着改成真按钮名。
2. 「笔记」页右上「+」点开没东西可写：`mt-note-open` 只是把桌面 `#noteForm` 顶上来，
   实测标题输入框 `top=-144`、关联节目和正文全在视口外，屏幕里只剩一块空字段和「保存笔记」。
   改成自己画一层 `#mtNoteSheet`（`.mt-note-panel`：标题 / 内容 / 关联节目 / 取消 / 保存），
   并把「关联节目」**默认选成当前这一集** —— 空态那句「会自动关联节目」才成立
   （原来 select 停在「不关联节目」，存下来的 `show` 是空串）。
3. 首页首次启动的说明写「选中句子做笔记」—— 手机逐字稿 `user-select:none`（长按留给查词），
   选中这条路在手机上是关掉的。改成「在「笔记」页记下没懂的地方」并说明原因。
4. 收听模式自己的空态文案（已随 ① 改成「加入列表」）。

### ⑥ 两个实现坑（都真炸过）

- `paintListeningMobile` 收尾调 `mtListenTick()`、tick 又调回 `paint` → **无限递归**
  （真实报错 `Maximum call stack size exceeded`，点下去整页不响应、toast 也是空的）。
  现在 `mtListenSchedule()` 只排定时器；`mtListenTick` 只改 `#mtSleepHint` 与 chip 选中态，
  到点（`remainMin<=0`）才延迟 1.5s 重画一次（Arc 运行时会在 1 秒内清掉 `sleepUntil`）。
- 手机播放列表播放在 WebView 里会**卡死整个 JS 线程**：`playPlaylist` 里那句
  `window.confirm(...)` 在 WebView 会弹系统白底框并阻塞渲染线程，headless 走查脚本、
  连 CDP `/json/version` 都拿不到。改法：`playPlaylist(id, skipConfirm)` 加可选第二参
  （桌面不带 → 行为与文案不变），手机端走 `data-mtplplay` 自己传 `true`，
  「已替换原来的 N 集队列」改成 toast 事后告知。

### 验证

- 门禁 `node scripts/check_mobile_ui.mjs`：**215 通过 / 0 失败**，其中新增 `listen` 组 15 条
  （四张卡 + 图标 46 + 单选圈 22 / 桌面卡与页头全收起 / 默认命中专注 / 点睡眠三项全变 /
  点通勤 `body.car-mode` 真开 / 简洁驾驶在手机上 art 0 + chips 0 + play≥80 / 点专注复原 /
  自定义组合全灭 + 说明 / 按压 `matrix(0.96…)` + `opacity .84`，松手 `none|1` /
  断网后浮层补 8 行本地档）。`--only=listen` 单跑 15/0。
- 静态守卫 `python tests/test_mobile_shell_guards.py`：**29 tests OK**（新增
  `ListeningModeMobileTests` 7 条：手机绘制与路由分支 / 模式卡只打包三项 / 高亮反推不落键 /
  car-mode 改到 `.mt-pc-*` / 播放列表文案指向真按钮 / 笔记面板自带字段且默认关联当前节目 /
  按压段 + reduced-motion 豁免 / 榜单空态共用 `mtLocalChartTop`）。
- `python -m unittest discover -s tests`：**670 OK**；`check_layers` OK（1303 顶层函数 / 34 模块）；
  `check_arch` OK（localStorage 直连 96 / 基线 98，平台嗅探 0 处）。
- 真机（MuMu x86_64 debug，`app-x86_64-debug.apk` 103.20 MB）：
  收听模式 4 张卡（320×129、图标 46、单选圈 22、6 颗睡眠 chip），桌面卡 0×0；
  点睡眠 → `myt-sleep={"until":…,"end":false}`、chip 30 亮、状态行「将在 02:51 暂停」；
  点通勤 → `myt-appearance=car`、`myt-continue=continuous`、`body.car-mode`，
  进播放器量到 art 0 / chips 0 / play 84（回专注后 art 236 / chips 39 / play 66）；
  笔记「+」面板在 640dp 上完整可见（标题 231、正文 325、关联节目 508、保存 576），
  保存后落库带 `key/show`；播放列表种子行点播直接进 `#/player/…`，无系统确认框，
  toast「播放列表「真机清单」开始播放，共 1 集。」

### ⑦ 追加修正（同日，用户当场反馈）

出包后用户问「怎么把正在播放的封面搞没了」。两个原因叠在一起：

1. **验收脚本留了脏状态**：验证「通勤」时直接 `localStorage.setItem('myt-appearance','car')`，
   跑完没还原。用户再开任何一集都是简洁驾驶 —— 封面、芯片全没了。已把设备状态改回
   `default / single`，并约定一次性探针也要备份还原这三个键。
2. **设计过狠**：简洁驾驶把 `.mt-pc-artbox` 整块 `display:none`，只剩标题，像坏页；
   开车时也认不出是哪一集。改成**缩不删**：236 → 96（圆角 14、阴影收掉、字母 32），
   芯片仍收起，标题 24、播放键 84；`seek{margin-top:auto}` + `ctl{margin-top:30px;margin-bottom:auto}`
   让进度条与控件组在剩余空间居中（实测 seek top 356 / ctl top 440，640dp 上下留白均衡）。

门禁断言同步改成 `84 ≤ art ≤ 110 && chips === 0 && play ≥ 80`（实测 96 / 0 / 84），
守卫 `test_car_mode_reaches_the_mobile_player` 禁止 `body.car-mode .mt-pc-artbox { display: none`。
真机复测：默认 236×236 + 39 芯片 + 66 键；简洁驾驶 96×96 + 0 + 84；还原后回到 236/39/66。

---

## 第二十三轮：ui-ux-pro-max 实证审查（2026-12-07）

用户点名 skill `ui-ux-pro-max` 要求 review。不靠观感，先把「触控尺寸 / 无障碍名 / 文字对比度」
三项在真机上量出来（8 个路由 × 全部可点元素），再按 skill 的优先级表（可访问性 → 触控 → …）改。

### 实测出来的问题

| 项 | 实测 | 标准 | 结论 |
| --- | --- | --- | --- |
| chip 高度 | 36（单集页 12px 字第 36） | Android 48dp / WCAG 2.5.8 44 | 违反（全站 chip 行） |
| 订阅·已订阅 | 34 | 44 | 违反 |
| 单集行「播放 / 队列」 | 34 | 44 | 违反 |
| 顶栏返回 / 新建 / 队列移除 / 列表删除 / 迷你条按键 | 40×40 | 44 | 差 4px |
| 「展开」 | 23 | 44 | 违反 |
| 队列行标题 | 23 | 44 | 违反 |
| 拖动把手 | 12×18 | 44 | 违反（最严重） |
| `.mp-sec-hint` / `.mp-epsub` / `.mp-podmeta`（13px） | 3.13:1 | 4.5:1 | 违反 |
| 单集行红底白字「播放」（13px/600） | 4.36:1 | 4.5:1 | 违反（差一口气） |
| 纯图标按钮的可访问名 | 全部有 `aria-label` | 必须有 | 通过 |

### 处置

1. `--variant` `#918e88` → `#6f6c67`：13px 三级文字从 3.13 提到 **5.01:1**，仍浅于
   `--on-surface-variant`（6.67），层级不塌。
2. `.mp-epbtn.play` 底 `#d9442b` → `#cf3c24`：白字从 4.36 提到 **4.86:1**。只改这一颗按钮的底，
   不动 `--primary`（全站强调色），肉眼看不出色差。
3. 第 50 节：**视觉不动、命中区撑到 44**。14 个类统一 `position:relative` + 透明 `::after`
   `width/height: max(100%, 44px)`，只吃指针不参与绘制，横向不扩（相邻按钮不抢点击）。
   横滑容器（`.mp-chips` / `.mp-chiprow` / `.mp-epchips`）会把上下各 4px 裁掉，
   所以补垂直内边距 + 等量负 margin 抵回，**视觉位置一个像素都不动**。
   拖动把手单独给 44×44（它自己 `touch-action:none`，扩命中不抢竖向滚动）。

### 验证

- 浏览器（直读仓库 CSS）：8 个路由视口内可点元素命中区 **0 失败**（library 6/6、queue 8/8、
  notes 7/7、podcast 12/12、listening 3/3、me 2/2、home 2/2、episode 2/2，其余为视口外）；
- 对比度复测：`.mp-sec-hint` 5.01、`.mp-podmeta` 5.01、`.mp-epbtn` 4.86、`.mp-qname` 17.14；
- `tests/test_mobile_shell_guards.py` 29 tests OK。

### 一个必须记住的坑

**设备上跑的是打包进 APK 的 `site/`，改仓库里的 CSS 不会生效。** 我第一次在设备上量，
颜色和命中区都没变，一度以为规则没写对；实际是 `frontendDist` 把 `site/` 嵌进了 `.so`。
CSS 改动的验证回路是 headless 浏览器（直读仓库文件），真机只能靠重新出包。

## 2026-12-07：封面染色手机主题移植（已撤销，不入库）

按 `prototypes/cover-tint-2026/` 做了一版「新建可切换手机主题」的移植，跑通并在 MuMu 上验过
（整屏封面色染色、底栏一块深色选中块 200ms FLIP、底栏长按二级菜单、播客库第三形态封面墙 +
三形态持久化），随后按要求整体撤销，仓库里没有留下任何痕迹。

**撤销原因与做法**：这批改动和上一批手机壳的对齐工作混在同一批文件里（21 / 15-store /
check_mobile_ui / test_mobile_shell_guards / player-mobile.css 都还有未提交的在途修改），
不能 `git checkout` 整文件，也不能「先提交再 revert」——提交会把上一批成果一起固化，
revert 会连它一起铲掉。最终按 hunk 精确拆：新增文件删除，共用文件只回退本次插入的段落。

**重做时的要点**（省得再踩一遍）：

1. 主题包 = `themes/<slug>.css` + `<slug>.json`（`mobileOnly: true` + `build_theme_packs.py` 的
   `ORDER` append-only）。手机上 `data-theme` 固定 `prototype`，卡 id 落在 `data-theme-pack`
   （`ct-pack-<slug>`），CSS 入口必须写 `html[data-ui="mobile"][data-theme-pack="..."]`（0,4,x），
   0,3,x 的规则压不过基线暗色令牌块。
2. 底栏选中块不能「按图标矩形反写 transform」：基线 `.active > em { font-weight:650 }` 会在换 tab
   时重排一次，块会被挤偏 3–14px。正确做法是块挂进「当前选中按钮」的图标胶囊、换项用 WAAPI FLIP，
   实测 dx/dy 归零。
3. 块要用**深色** `rgba(6,10,16,.42)`：整屏染色后底子是中明度封面色，白 16% 的浅块会被同色底吃掉。
4. 长按二级菜单是 `fixed` 浮层，底距必须让开「正在播放」药丸（`bottom: 152px + safe-b`），
   否则药丸被压掉；矮屏上 12 行放不下，菜单内部要能滚。
5. `preview_mobile.mjs` 单改 `dataset.theme` 换不了肤（包 CSS 是 `13-theme.js` 的 `setTheme` 注入的），
   必须写 `myt-theme` 再 `Page.reload`；`--eval` 里一旦 `.click()` / `dispatchEvent(pointerdown)`，
   求值上下文会被销毁，菜单/墙的截图只能靠门禁的真触摸断言。
6. 新形态键（如 `myt-lib-view`）必须在 `15-store` 的 `defineStore` 登记版本，否则 `check_arch` 计直连。
7. 设置列表「外观」行只读 `data-theme` 会一直显示底座「原型」，包主题生效时要改读 `data-theme-pack`。
