# 玻璃唱片 · iOS 26 音乐 App 主题原型

参考素材：`xhs_6b0955b7000000002501eb7f_02.mp4`（iOS 26 Apple Music 录屏，720×1280 / 30fps / 42.7s）。
这一版是**照片子逐帧复刻**，不是"照着感觉重新设计"。

- 目标：把这套视觉变成 MyTranscript 的一个内置默认主题（暂定 slug `glass-record`，中文名「玻璃唱片」）。
- 范围：只做**手机形态**（`data-ui=mobile`），桌面端不受影响。
- 信息架构仍是 MyTranscript 的：首页 / 播客 / 发现 / 我的 四个一级入口，播放页 + 歌词式文字稿。

## 怎么打开

```powershell
# 直接双击 index.html 不行（ES module 会被 file:// 的 CORS 拦掉），用任意静态服务器
python -m http.server 8080 -d D:\MyTranscript\prototypes\ios26-glass-2026
# 然后访问
#   http://localhost:8080/index.html                      演示板（八屏 + 参数面板）
#   http://localhost:8080/?only=phone&route=library       单屏全屏
#   ...&theme=light                                       浅色变体
#   ...&route=show&arg=hwmym                              指定节目
```

`route` 取值：`home | library | show | player | lyric | discover | me | settings`。

## 从视频里抄了什么（逐项对照）

| 视频里的东西 | 原样复刻的点 | 原型里的位置 |
| --- | --- | --- |
| 库页整屏封面墙 | 4 栏网格、行高 ≈ 88pt、缝 8pt、圆角 9pt，**允许 2 栏宽的大格**（拼贴感），内容从 y=0 开始、被顶部玻璃压住 | `.mosaic` / `libraryScreen()` |
| 顶部玻璃头 | 大标题 27pt + ⌄，下面一条通栏玻璃分段控件；滚动时只有分段条吸顶 | `.hdr` `.segs` |
| 三段式浮动底栏 | 左玻璃圆钮 + 中间迷你播放器长胶囊（小封面 / 两行文字 / 播放 / 下一集）+ 右玻璃圆钮；胶囊左右各留 8pt | `.dock` `.dock-pill` `dock()` |
| 玻璃材质 | 半透明白 + `backdrop-filter: saturate(180%) blur(22px)` + 上沿 1px 高光 + 1px 描边 | `--glass` `--blur` `--glass-hi` |
| 专辑页 | 封面主色铺满整屏、向下渐深；左上玻璃返回、右上分享；标题 27pt 白粗压色上，副行 13.5pt、再下一行 11.5pt | `.show-art` `.show-head` |
| 曲目行 | 序号右对齐白 45% / 标题 15pt 半粗 / 其下时长 11.5pt 白 48% / 右侧 ⋯；**无分隔线**，行距很松 | `.trk-row` |
| 歌词 Now Playing | 顶部 38×4 拖拽条；小封面 38 + 歌名/艺人 + 星标 + ⋯；歌词 23pt 粗体，当前 100%、往后 .5/.32/.2/.13 并**逐级虚化**；上下 mask 淡出 | `.np-head` `.lyr` |
| 进度与控件 | 2pt 细进度条 + 两端时间（已播 / 剩余，负号）；五个纯白字形，无玻璃无卡片 | `.np-seek` `.np-ctl` |
| 颜色纪律 | **界面本身不带品牌色**，所有颜色都来自封面；非封面页用近中性黑 | `--bg` `--c1/--c2` |

## 本地适应化（哪些不是视频里的）

1. **没有真实封面图**。管线里没有专辑图，所以用「双主色渐变 + 封面缩写」当占位图，缩写字号按格子高度给（宽格里不跟随宽度放大）。大图上加了一层唱片纹（`repeating-radial-gradient`），避免 320pt 的纯色方块太空。
2. **歌词页多一行中文**。当前句下面挂 13pt 的译文（`--t3`），其余句不显示——这是 MyTranscript 的双语能力，视频里没有。
3. **底部胶囊里是「播放 / 下一集」**，不是 Apple Music 的纯播放键；播客是长音频，需要跳集。
4. **发现 / 我的 / 设置**在视频里没有对应镜头，按同一套材质语言补的：中性黑背景、玻璃卡分组、三列统计、主题小样。
5. **浅色变体**：同一套结构换令牌，封面主色被白色洗成水彩，深色文字；不是视频内容，是为了主题在白天可用。
6. 分段控件从 3 项变 4 项（首页 / 播客 / 发现 / 我的）。

## 令牌

```css
--t1 #fff / --t2 .62 / --t3 .42 / --t4 .30      /* 四档白，全站只有这四档 */
--glass rgba(255,255,255,.11)                    /* 玻璃底 */
--blur  saturate(180%) blur(22px)
--glass-hi inset 0 1px 0 rgba(255,255,255,.22)   /* 上沿高光 */
```

封面 `--c1 / --c2` 由 `data.js` 里每个节目的两个主色给，页面背景直接取当前播放节目的那两色。

## 截图

`shots/` 是 390×844 @2x 的真机尺寸截图（Edge headless + 裁切）：

library（封面墙）· home · show（专辑页）· player · lyric（歌词）· discover · me · settings · light-library

## 已知差距（要落地到真应用前必须解决）

- 首页/播客的**整屏马赛克需要改 DOM**：真实 `21-mobile-shell.js` 现在是列表式 DOM，主题只能换皮，换不出 4 栏拼贴。落地时要么给手机壳加一个 `mosaic` 渲染分支，要么接受"列表 + 换肤"的降级版。
- 玻璃效果依赖 `backdrop-filter`，安卓 WebView 上要实测（低端机可能掉帧），需要给 `.glass` 留一个无模糊的兜底。
- 主题包要过 `node scripts/check_theme_specificity.mjs`（状态规则必须重复基础前缀），这里的选择器已经按这个规则写。
