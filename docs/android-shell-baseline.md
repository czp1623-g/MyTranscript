# 安卓壳基线（2026-12-05）

手机端 UI 重构的验收基线。规格见 [android-redesign-2026-12-05.md](android-redesign-2026-12-05.md)，
批次计划见 [android-redesign-2026-12-05-plan.md](android-redesign-2026-12-05-plan.md)。

## 怎么跑

```bash
node scripts/check_android_shell.mjs            # 全部 A 项，失败退出码 1
node scripts/check_android_shell.mjs --shot D:/tmp/shell   # 顺带存截图
node scripts/preview_mobile.mjs "#/me" D:/tmp/me.png --demo   # 带演示进度看有内容的样子
```

`check_android_shell.mjs` 用 `scripts/lib/mobile-harness.mjs`（静态服务器 + Edge headless + CDP，
安卓 UA / 390×844 / DPR2），不依赖打包，纯 CSS 与分片改动都能验。演示进度在
`scripts/fixtures/demo-state.json`（`data/` 在 data 分支，本地稀疏检出没有真实节目）。

## A 项与实测值

| # | 断言 | 2026-12-05 实测 |
| --- | --- | --- |
| A1 | 首页是一级壳：顶栏收起、大标题可见 | `layout=primary`、`topbar=display:none`、`#mtHomeGreet=早安` |
| A2 | 首页有问候语与搜索入口 | 通过 |
| A3 | 底栏固定五项、顺序为 home/library/radio/discover/me | `["home","library","radio","discover","me"]` |
| A4 | 底栏没有「更多」槽位 | 通过 |
| A5 | 底栏按钮触控高度 ≥46dp | 5×53dp |
| A6 | 我的页可渲染（4 个统计块 + ≥8 行） | 4 tiles / 9 rows |
| A7 | 我的页计数读进度存储 | `meListenedCount=3`（fixture 三条） |
| A8 | 我的页底栏高亮 | `me` |
| A9 | 二级页显示顶栏 + 返回键 | `layout=detail`、`back=40×40` |
| A10 | 二级页标题正确 | `播放队列` |
| A11 | 返回键中心命中 | 40×40 且 `elementFromPoint` 命中 |
| A12 | 返回回上一页并切回一级壳 | `#/me` + `layout=primary` |
| A13 | 播客库有页面内大标题 | `播客库`，`top=65` |
| A14 | 内容可滚且无滚动条 | `scrollbarWidth=none`、gutter 0、root 也 none |
| A15 | 内容区给底栏留安全距离 | `padding-bottom=164px`，dock 62px |
| A16 | 900dp 底栏变左轨 | `flex-direction:column`、宽 84、贴左 |
| A17 | 加载期无 JS 异常 | 0 |
| A18 | 桌面壳不被新节点碰到 | `ui=desktop`、`.mt-home-head`/`#mobileNav` 均 `display:none`、`.topbar` 仍在 |

## A19–A32：后续批次新增（2026-12-05 收口）

| 编号 | 断言 | 实测 / 口径 |
| --- | --- | --- |
| A19-a/b/c | `?skeleton=a|b|c` 三个主题变体下，首页大标题 + `#page-me` + 五项底栏都在 | 区域级回落生效，变体不会把区域外的新节点换没 |
| A20-a/b/c | 变体下二级页仍有返回键 | `#mtBack` 缺失时 `ensureBackButton()` 补建 |
| A21 | 6 套主题包 × 首页 | `navH=62`、`navBtns=5`、`.topbar=none`、滚动条 `none` |
| A22 | 更多面板能打开 | `h=628`（844 视口） |
| A23 | 下拖 300px 停到半开档 | `detent=1`、`top=430` |
| A24 | 半开档再下拖 340px 关闭 | `hidden=true` |
| A26 | 封面取主色 | 纯色 `#cc2233` 封面 → 还原 `#cc2233`；空 src → `null`（回落主题色） |
| A27 | 播放页进度命中 | `#seek` 52dp、轨道 48dp（外观仍是细线） |
| A28 | 设置一级列表 | 13 行（侧边栏在手机端不列）、行高 58dp、无二级态 |
| A29 | 点进二级页 | `data-mt-pane=play`、列表收起、返回条出现、分组名不重复 |
| A30 | 返回设置列表 | `data-mt-pane` 清空、列表恢复 |
| A31 | 四尺寸 × 六路由横向零溢出 | 390×844 / 360×640 / 600×900 / 900×1200，`scrollWidth==clientWidth` 且无未裁剪的出界盒子 |
| A32 | 底栏过渡在位 | `0.2s`（减少动态下收到 120ms） |
| A33 | 断网离线条 | 32dp + 安全区，`body.mt-offline` 让内容区下移；恢复网络即收起 |
| A34 | 队列行左滑 | 露出 88dp「移除」红块，行 `translate=-88px`；点红块行数 2→1 |
| A35 | 封面共享元素 | 点单集进播放页时 `#mtPlayerCover` 上有一条 `animate()`（420ms） |

口径说明：A31 只判「盒子右缘越过屏宽且祖先没有裁切」，文本框内部 `scrollWidth` 更大但被
`text-overflow:ellipsis` / `overflow:hidden/auto` 裁住的不算——那条是设计上的省略，不是布局溢出。

## 这一轮改了哪些文件

- `src/player-js/21-mobile-shell.js`（新）：壳型切换、首页日期/问候、我的页计数、返回键、顶栏滚动分隔线；
- `src/player-js/17-mobile-nav.js`：底栏从「4 槽 + 更多」改成固定五项，槽位配置改成说明文字；
- `src/player-js/05-transport-transcript-nav.js`：`PAGE_NAMES`/`BACK_PAGES` 加 `me`；
- `src/player-js/07-routes-pages.js`：`me` 路由分支 + 每次切页同步壳型；
- `src/skeletons/base.html`：首页大标题块（`#mtHomeHead`）、`#page-me`、顶栏返回键；
- `site/player.html`：新增 `i-back` / `i-user` 两个图标；
- `site/player-mobile.css` 第 14 节：顶栏/底栏/首页/我的样式，以及两条兜底（非当前页不渲染、
  非播放页不显示剧集/笔记侧栏）；
- `site/player.css`：桌面隐藏 `.mt-home-head`；
- `scripts/lib/mobile-harness.mjs`、`scripts/check_android_shell.mjs`、`scripts/fixtures/demo-state.json`
  （新）：验收夹具；`scripts/preview_mobile.mjs` 加 `--demo`。

### B2–B8 追加

- `src/player-js/19-motion-physics.js`：`detentAfter()`（三档纯函数），`tests/test_motion_physics.py` 覆盖边界；
- `src/player-js/17-mobile-nav.js`：`SHEET_DETENTS` 档位拖拽、`SETTINGS_PANE_SUMMARY`、
  设置一级列表 + `setSettingsMode()` 二级页、返回键先退设置列表；
- `src/player-js/12-subtitle.js`：`followMode()` / `scrollIntoBox(el,'anchor')`，手机当前句贴 35%；
- `src/player-js/21-mobile-shell.js`：`coverAccent()` / `paintPlayerAccent()` / `ensurePlayerCover()`；
- `site/player-mobile.css` 第 15–20 节：播放页封面与主色、阅读句块、一级页层级、统一列表与空态、
  设置两级列表、骨架呼吸与减少动态；
- `docs/android-redesign-2026-12-05-plan.md` §8：实施状态表。

顺手修的两个既有平板/横屏缺陷：`#page-settings` 在 ≥840dp 会把设置页顶到其他页面下面
（`.page:not(.active)` 兜底）；非播放页会浮出 `#seriesRail`「当前节目」条。

## 还没做（按计划批次）

- **平板三栏重排**：现有左轨 + 双栏阅读已覆盖平板主场景；拆真三栏要重排 `player-open` 的 DOM，
  风险高于收益，留作独立议题。
- **左滑动作的撤销**：动作直接执行（与桌面按钮同一条路径），没有「撤销」Toast。
- 播放页/阅读页的**真机数据态**：本地没有 `data/` 分支，只能靠 `--demo` 与非真实 DOM 模拟，
  出包后要在 MuMu 上再走一遍封面取色、句块定位、进度拖动。

## 未提交

改动未提交（按仓库规则，等「提交」指令）。工作区另有重构前就存在的未提交文件，别混进同一个提交。
