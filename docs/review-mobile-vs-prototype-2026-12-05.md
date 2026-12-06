# 手机端 × 原型差异审计（2026-12-05）

对照物：`prototypes/android-redesign-2026/`（固定 390×844@2，`?only=phone&state={"route":…}`）。
被测物：MuMu 真机 WebView，360×640 CSS@dpr3，包 `com.myt.transcript.desktop`，浅色 `news` 主题。
方法：双侧 CDP 同一 payload 量尺（`getBoundingClientRect` + `getComputedStyle`）+ 全页截图按 2px/CSS-px 归一拼接。
证据截图：`D:\tmp\diff\cmp-<route>.png`（左原型 / 右实现），实现单页 `D:\tmp\diff\clone\*.png`。

> 口径提醒：两边视口高度不同（844 vs 640），**只比相对尺寸、间距、层级**；绝对 y 不可比（原型 44 假状态栏 + 真机系统状态栏）。按高度缩放拼图会放大实现 31%，本轮已改为按 dp 归一重拼。

## 一、结论

1. **令牌层基本对上了**。h1 28/650 ls-0.56、section h2 20/650、chip 36 r999 13px pad 0 14、field 48 r999、pgrid 2 列 gap 18/14、封面 r18、hero pad14 r22 cover88、row minH72 pad 10 20 gap12、nav 88、minibar 60 r20 —— 逐项与 `design.css` 相等。
2. **二级页「卡内控件」普遍大一号**（行高 +6~10、图标盒 +10、字号/字重各偏一档），差异集中在 settings / stats / me 三页。
3. **二级页左侧内缩多 16**：原型内容统一从 x=20 起，实现 `.page` padding 16 再叠区块 padding 20 → 卡从 x=36 起、宽 288，比原型（x20 / w350）窄一圈。
4. **信息架构缺口**：episode 缺「文字稿预览 + 读全文」「节目说明」两卡；history / favorites / queue 缺分段 chips；notes 实现是「快速记录表单」而原型是「笔记列表」。
5. **底栏质感不同**：原型半透 `color-mix(bg 82%)` + `blur(24) saturate(1.4)`，实现不透明 `#fff` + 1px 上边框；原型选中态只有 34/42×30 r14 的图标块，实现整项 68×57 的 999 圆角高亮。
6. **首页 feed 行实测与原型一致**（透明底、minH 72、灰圆 44 播放键）。此前截图里「白卡 + 红播放键」是悬浮 mini-player 盖在列表上的误读，**不要按那个改**。

## 二、全局令牌 / 外壳

| 项 | 原型 | 实现 | 判定 |
| --- | --- | --- | --- |
| `.page` / 内容左边距 | 20 | 16（区块再叠 20 → 实际 36） | P2 统一到 20 |
| 顶栏 nav 高度 | 52 | 52 | ok |
| 底栏高度 | 88 | 88 | ok |
| 底栏背景 | `oklab(…/.82)` + `blur(24) saturate(1.4)` | `#fff` 不透明 + `1px #E7E3DA` 上边 | P1 质感 |
| 底栏活动项 | 按钮 76×58；pill 34×30（选中 42×30）r14 | 整项 68×57 r999 高亮 | P1 形态 |
| minibar | 366×60，r20，x12，距底 96 | 336×60，r20，x12，距底 96 | ok（宽度随 360） |
| `--surface-2` | `#FFFFFF` | `#F7F5EF` | P3 卡底色微差 |
| `sub` / `pmeta` 颜色 | `--t3` | `--on-surface-variant`(t2) | P3 |

## 三、一级页

### 首页 home
- hero：pad14 r22 cover88 title17/650 —— 一致；实测卡高 205 vs 原型 208，ok。
- 今日新单集：`.mp-row` 透明底、minH72、pad 10 20、灰圆 44 播放键 —— 与原型一致（见结论 6）。
- 收件箱行、排行榜横滑、本周详情同理；仅 section 间距比原型略大（28 → 32 左右）。

### 播客 library
- 搜索框 48 r999、chips 36、两列 grid gap 18/14、封面 r18、名称 14/600 + meta 12 t3 —— 全对。
- 唯一差异：网格卡底部留白略大。

### 发现 discover
- h1/sub、搜索框、排行榜大卡（r18 + 序号内嵌 + 订阅按钮）结构一致。
- **分类 chips 没有选中态**：原型首枚「科技」黑底选中，实现全为未选中浅底（P2）。

### 电台 radio
- **直播卡底不同**：原型 accent 渐变粉晕 + r22 无描边；实现白底 + 1px 描边（P2）。
- 卡内标题实现 17/650，原型 20/650；实现多一行「AAC · 128 kbps」（信息层级漂移，P3）。
- 我的电台 chips 结构一致。

### 我的 me
| 项 | 原型 | 实现 |
| --- | --- | --- |
| 本月卡 | 350×237，x20 | 卡更窄，卡内 pad 一致 |
| 大数字 | 40/700 | 偏小（视觉约 34/650） |
| 柱图 | `.mc-bars i` flex:1 等分（7 根宽柱） | `i` 固定 18×8 + space-between（**P1 观感差最大**） |
| 四宫格 | 4×80，gap10，`qi` 40×40 | 列宽 72.5，卡更高（P3） |
| 资料列表行 | 56 高，ic-box 32×32 | 64 高（P2） |

## 四、二级页

### 设置 settings（差异最集中）
| 项 | 原型 | 实现 |
| --- | --- | --- |
| 卡 | x20 w350 r18 | x36 w288 r20 |
| 行高 | 60 | 66 |
| 行 padding | 10 14 | 10 16 10 12 |
| 图标盒 | 34×34 r11 | 44×44 r12 |
| 名称 | 15/500 | 15.5/600 |
| 值 | 13 | 12.5 |

### 统计 stats
| 项 | 原型 | 实现 |
| --- | --- | --- |
| 三数值卡 | 110×74，x20，gap20 | 89×91，x36，gap10 |
| 数字 | 22/700 | 26/650 |
| 榜行 | 34 高，无分隔线，track 108×10 | ~60 高 + 1px 分隔线，名称 17/600 |
| 7 天柱 | 35 宽 ×7 | 结构一致，柱更窄 |

### 单集 episode
- 封面 130（原型 128）、按钮 48、chips 36 —— ok。h1 22/650 vs 原型 20/700（P3）。
- 副标题：实现「The Daily · 11月15日」缺「时长 · 章节数」（数据字段已有 `dur`/`chapters`，拼接逻辑在 `21-mobile-shell.js:790` 已写，本集 `duration` 为空才缺——需在数据侧确认）。
- **结构性缺失**：原型 hero 之下有三张卡 ——
  1. 章节卡（`ep-sec`，行 48）→ 实现条件渲染，本集无章节数据；
  2. **文字稿预览卡**（3 段 ×121 + 「读全文」65×44）→ 实现完全没有；
  3. **节目说明卡**（136 高）→ 实现完全没有。

### 队列 queue
- 「正在播放」卡：原型封面 64 + kicker 12 红 + 标题 16/600；实现尺寸整体大 20% 左右。
- **「清空」位置**：原型在顶栏右侧；实现在内容区首行右侧红字（P2）。
- 空队列说明：原型纯色浅卡，实现 1px 描边卡。

### 收听历史 history
- **缺「全部 / 今天 / 本周」chips**（P1）。
- 三统计卡同 stats：实现更高更窄。
- 缺日期分组标题（原型「11月27日」12/600 分组）。
- **行形态不同**：原型透明行 + 缩略 56 + 灰圆 44；实现白卡 r18 + 缩略 96 + 进度条 + 40 圆按钮（P1）。

### 收藏 favorites
- **缺「全部 / 节目 / 单集」chips**；缺日期分组（P1）。空态文案与原型一致。

### 搜索 search
- 搜索框 48 r999 + 5 枚 chips 36 + 「取消」—— 与原型一致。
- 原型「最近搜索」为行列表（时钟 + 词 + ✕，行高 52）；实现为一句「还没有搜索记录」（无数据态可比，结构待数据验证）。

### 本地 local
- 原型空态：居中文件夹 + 说明 + 单一「导入文件夹」；实现有 12 个文件，走的是「顶部工具条（+ 选择音频 / 清空列表）+ 白卡列表 + 分隔线 + EP/CL/外来字母块 44」。
- 判定：**导入入口位置从顶栏动作变成了内容区主按钮**，属 IA 取舍，需拍板；行/字母块样式本身与本轮修好的版本一致。

### 笔记 notes
- 原型：列表页（chips 全部/本集/有批注 + 引文卡 + 时间 + 日期，新建走顶栏「+」）。
- 实现：**快速记录表单**（标题 / 关联节目 / 内容 / 保存），无列表、无 chips、无顶栏「+」。
- 判定：IA 完全不同（P1），需确认是否要补列表视图。

### 节目详情 podcast
- 头部（封面 96 / 标题 22/700 / meta / 两个主按钮）结构一致；实现封面略大、meta 13 vs 14。
- chips 行实现整体偏大（搜索圆 chip 44 vs 36）。
- 单集卡实现偏高；原型卡右下有「…」更多菜单，实现没有（功能差异）。

## 五、结构与功能缺口（按优先级）

**P1（影响信息架构）**
1. episode 缺「文字稿预览 + 读全文」「节目说明」两卡。
2. history / favorites 缺分段 chips；history 缺日期分组。
3. notes 缺列表视图（实现是纯表单）。
4. me 柱图不是等分宽柱。
5. 底栏半透 + blur 缺失，活动项形态是整项高亮。
6. 原型有独立「生词本 vocab」「收听模式 modes」路由，实现路由表无 vocab。

**P2（尺度/边距，可批量改）**
7. 二级页左边距 36 → 20；settings 卡/行/图标盒/字号；stats 数值卡与榜行；me 行高 64 → 56；discover 分类默认选中；radio 直播卡底。

**P3（细节）**
8. `--surface-2` 色值、sub/pmeta 用 t3、episode h1 20/700、podcast meta 14、统计标签字号。

## 六、已确认非缺陷（勿再报）

- 首页「白卡 + 红播放键」＝ mini-player 遮挡下的错觉，feed 行实为透明行。
- 单集页无章节卡＝本集无 `chapters` 数据，代码为条件渲染。
- 顶部黑条＝模拟器 SystemUI；chips 溢出＝横滑容器；单集 chips 贴边＝360dp 下 4 枚 36 高的必要收缩。
- 各页“内容被迷你条挡住”＝悬浮播放条设计，不是布局错误。

## 七、建议修复顺序

1. **批次 A（纯数值，一个 PR）**：settings 五个量、stats 卡与榜行、me 行高、`.page` 左距 20 → 视觉密度立刻回到原型。
2. **批次 B（结构补件）**：episode 两卡 + history/favorites chips + 日期分组。
3. **批次 C（质感）**：底栏半透 blur + 活动项 pill、me 柱 flex、radio 直播卡底。
4. **批次 D（待拍板）**：notes 列表 vs 表单、local 导入入口位置、podcast「…」菜单、vocab 路由。

每批跑 `check_layers` / `check_arch` / `check_theme_specificity`，改 CSS 先用 `preview_mobile.mjs` 看手机形态，出包只做一次终验。

## 八、覆盖情况

已逐页量测或细读：home、library、discover、radio、me、settings、stats、episode、podcast、queue、search、history、favorites、local、notes（15 页）。
仅生成拼图未细读：inbox、downloads、bookmarks（截图在 `D:\tmp\diff\cmp-*.png`，需要时补）。
原型侧未覆盖路由：modes、vocab（实现无对应路由）。

## 九、2026-12-05 第二轮：点击巡检结果（真机逐按钮）

用 CDP 探针遍历 20 条路由的每个可点元素（MutationObserver + hash + overlay + toast 判定），
再对可疑项逐个定向复现。修掉的**真 bug**：

| # | 症状 | 根因 | 修复 |
| --- | --- | --- | --- |
| 1 | 首页「换一批」完全无反应 | 只有渲染，`homeRecOffset` 从不递增，也没有 click 绑定 | `21-mobile-shell.js` 加 document 级委托 |
| 2 | 每张封面触发一次 CSP 报错，且失败图片不回落 | 5 处 HTML 拼了内联 `onerror` | `04` 的 `coverAttrs()` 加 `data-cover-err`，捕获阶段统一接管 |
| 3 | 搜索页整页横向溢出 20px | `.mt-home-body` 负边距套到 `#page-search` | `player-mobile.css` 白名单补 `#page-search` |
| 4 | **设置页 9 行全部点了没反应** | 一级列表 `#mtSettingsBody` 与二级 `data-mt-pane` 两套渲染并存，`> *:not(#mtSettingsBody)` 把二级面板整段 `display:none`，点行只切了看不见的节点 | `player-mobile.css` 按 `data-mt-pane` 分流：一级只留列表、二级只留 `.settings-layout` + 返回条 |
| 5 | 二级页里改设置（触发 `myt:settings`）会被弹回一级列表 | `paintSettingsMobile()` 无条件 `setSettingsMode(page, '')` | 保留当前 `data-mt-pane`；离开设置路由时由 `21` 的 hashchange 复位 |
| 6 | 「订阅」点完按钮文案仍是「订阅」 | `renderAfterStateChange()` 只重绘桌面版式；首页「为你推荐」的按钮文案还是硬编码 | `05` 派发 `myt:state-change`，`21` 收到后 `syncMobileShell`；推荐位改用 `mtSubBtn()` |
| 7 | 最近搜索行高 68 / 内边距 8，原型 52 / 6 | 数值漂移 | `.ms-row` 52、`.ms-term` 6px |

验证：真机点完订阅 → 计数 +1 且按钮变「✓ 已订阅」→ 再点退订回落；设置 8 个分组逐个能进能退
（下载与存储走 `#/downloads` 路由）；`python -m unittest discover -s tests` 640 OK；
`check_layers` / `check_arch` / `check_theme_specificity` 全绿。

仍未处理（下一轮）：episode 无章节数据时的空白段（原型有文字稿预览卡）、listening 卡片图标与文字基线、
library 未读角标（inbox 为空时本就不画）、me 第三项文案「收藏片段」vs 原型「读过文字稿」。

## 十、第三轮：视觉细节批次

- 生成封面加同心圆：`coverHTML()` 在**无真图**时输出 `<i class="cover-ring">`，只在手机形态的
  播客库网格 / 单集大图 / 推荐横卡显示（桌面对应 `display:none`，不影响旧版式）。
- 「我的」第三格统计改成 **读过文字稿**：新增版本化存储 `myt-read`（`15-store` 登记 v1 + `normalize`，
  只收 `slug:ep -> 时间戳`），打开手机阅读层时写一条，`paintMeMonth()` 用它计数。真机验证：
  打开 The Daily 阅读层 → 我的页从 0 变 1，重启后 `myt-meta:myt-read = {"v":1,...}`。
- 收听模式卡片实测：图标盒 44×44 与卡片垂直居中（中心 222 = 卡片中心 222）、文字块 136 宽、
  三行 20/36/18，几何与原型一致，未改动。
- 播客库未读角标逻辑为「收件箱里该节目的未读条数」，收件箱为空时本就不画，与原型 mock 数据的差异属数据差异。
