# 原型 1:1 比对方法论

> 2026-12 手机主题（cover-tint）复刻过程中沉淀。适用于「按 `prototypes/` 复刻 App 界面」这类工作，
> 桌面/手机都可用。目标不是「截图看着像」，而是**同一组文字在同一坐标系里的边缘一致，并且能被门禁守住**。

## 0. 一句话

1:1 = **原型真值 → 宿主基座 → 主题覆盖** 三方叠加算清楚（模型），再用
**声明 → 文本边缘 → DOM 链 → 像素** 四层探针逐层排除（验证），
最后把结论写成状态增量断言（回归）。

只做其中一层，一定会出现「源码看着全对、真机就是差 20px」。

## 1. 先建模：三方叠加

| 角色 | 位置 | 特性 |
| --- | --- | --- |
| 原型（设计真值） | `prototypes/<name>/` | 逐屏取真值：原型自己几屏之间可能不一致（如 `.sbar` 50 vs 首页大标题 47.5），不要用一个数套全部 |
| 宿主（基座） | `site/player-mobile.css` | 已给大量 padding / margin / max-width / font；文件末尾还有多轮追加的覆盖块，**后出现的赢** |
| 主题（覆盖） | `themes/*.css` | 只写差异；作用域必须 `html[data-theme][data-ui="mobile"]`（0,3,1）才压得住宿主 `html[data-ui="mobile"] .x`（0,2,1） |

三个硬约束：

1. **`@layer` 不可用**：站点的 `player.css` / `player-mobile.css` 是未分层样式，未分层永远压过分层，主题写进 `@layer` 会整段失效。
   只能靠「同前缀 + 写在后面」赢，`scripts/check_theme_specificity.mjs` 兜底。
2. **宿主后追加规则会赢**：改某个数值前先搜整张表（如 `min-height: 36px` 在文件里出现多次），
   改最后一条生效的，别改第一段。
3. **手机壳 DOM ≠ 桌面 DOM**：带 `>` 的桌面规则换到手机父级层级就不命中；主题别抄桌面选择器。

由此产生三类系统性错位（不是单点 bug）：

- **双份留白**：宿主父级已给 20，主题又给子元素/容器 20 → 文字缩进 40。
- **覆盖被改回**：主题写了，但宿主末尾同权重规则把它改回原值。
- **上限/字重残留**：宿主给了 `max-width: 55%`、`font-weight: 500`，主题没解除 → 短值行空 8px、字重不对。

## 2. 四层比对（前两层缺一不可）

| 层 | 工具 | 量什么 | 能抓 | 抓不到 |
| --- | --- | --- | --- | --- |
| ① 声明级 | `python scripts/check_cover_tint_parity.py --strict` | 原型有、主题没有的选择器/属性 | 漏抄、值抄错 | 叠加、顺序、宿主覆盖 |
| ② 文本边缘（关键） | `.tmp-audit/geo-text-parity.mjs` | 文字 `Range` 的 left / right / width / top | 双份留白、margin 方向错、右对齐溢出 | 颜色、玻璃、封面、滚动/状态 |
| ③ DOM 链定点 | `.tmp-audit/chain-parity.mjs` + `chain-targets.json` | 报错元素向上 4 层的 padding / margin / gap / max-width / font + 子元素 rect | 定罪到「哪一层、哪条声明」 | 最终视觉（仍需 ②④） |
| ④ 像素终验 | 截图叠图 + 真机 `adb shell screencap` | 实际像素位置/颜色 | 颜色、半透明、圆角、玻璃、封面、状态栏 | 不宜当唯一回路（慢、难断言） |

### 2.1 声明级（秒级，先跑）

```bash
python scripts/check_cover_tint_parity.py --strict
```

输出 `docs/cover-tint-css-diff.md`：原型选择器 / 实现选择器 / 属性缺失分类
（宿主已提供 / 宿主值不同 / 标记里无此类 / 手机不可用 / 真缺）。目标：**未解释值差 = 0**。
它快，但抓不到「宿主补了内边距、主题又补一层」——所以必须有第 ② 层。

### 2.2 渲染级文本边缘（真 1:1 的关键）

- 两边同一坐标系：390×844 @2x、同一 `--safe-t: 44.8px`、同一字体栈；原型与实现各开一个页面。
- 配对键：**类名 + 文字内容**（不是 DOM 序号）；量 `Range.getBoundingClientRect()`。
- 判据：同一条目**文字左缘差 > 2.5px** 才上报；右对齐元素另比右缘。
- 为什么量字不量盒：盒宽随数据变（标题长度、条数、封面有无），而 padding 双份最终只体现在字的位置。
  盒子差异 = 假红，字的位置差异 = 真错位。
- **h2 之类的裸标签抓不到**：`geo-text-parity.mjs` 只收 `mp/me/ms/mm/st/ct-` 前缀的类名，
  段落标题（`<h2>章节</h2>`）没有类名，要靠 `.tmp-audit/sec-probe.mjs` 补量
  `.mp-sec / h2 / .mp-more / .mp-sec-hint` 的左右缘。别因为「报告里没有 h2」就当它对齐了。

### 2.3 DOM 链定点（定罪，不猜）

对上一条报错的元素，打印它向上的 4 层祖先链：每层的 `padding / margin / gap / max-width / font /
display / flex / overflow`，以及子元素 rect。判断「多出来的 20 是哪一层给的」：

- 父级 `padding: 20` + 子级 `padding: 20` → 双份；
- 父级 `margin: 0 20px` 但父级父级已经 `padding: 0 20px` → 双份；
- 元素自身 `margin-left: 6px` + flex `gap: 6px` → 12；
- `max-width: 55%` 让右列提前 8px；
- 文件末尾 `font-weight: 500` 把 400 改回去。

### 2.4 像素终验

- 浏览器侧：两边同尺寸截图，50% 叠加看错位；量像素前先等布局稳定（连读两帧 rect 相同）。
- 真机侧：`adb shell screencap` 后量像素/取色；色彩、玻璃、封面、沉浸式状态栏只有这一层算数。
- 真机 release 包没有 WebView devtools，只能截图 + 像素量；不要用 `preview_mobile.mjs` 的出图当验收。
- **动画中间帧不是终态**：本主题的路由进场 `ctPageInPush` 0.42s，`translate` 从 8% 收到 0，
  且切页后约 850ms 还会被一次异步重绘再触发。实测「导航后 1.1s 截图」量出的搜索页
  `.ms-back` 整体右移 13.5px，终态 `#page-search x=0`、`.ms-back 16..54` 与原型逐条相等——
  那条红完全是动画帧。取证口径：导航后先 `sleep(1800)`，再轮询
  `document.getAnimations().filter(a => a.playState === 'running')` 连续 4 次为空才量/截图；
  `geo-text-parity.mjs` 已内置这段等待（加上后搜索页横向 flags 全部消失，总数 29 → 24；
  本轮修完三处后 23，逐条判完均非布局缺陷）。
- 截图与 rect 打架时，先问「这一刻页面还在动吗」，再看布局。

## 3. 错位分类学

| 类型 | 典型症状 | 识别特征 | 修法 |
| --- | --- | --- | --- |
| 双份留白 | 标题比卡片缩进 20/40 | 文字左缘 = 内容左 + 20×2；链上两层都有 padding | 容器 padding 归零，只留一层；或子元素去掉 |
| 原型自身不一致 | 原型里标题比正文右 20，实现是齐的 | 量原型这一屏所有左缘：标题/行/卡片不共线（如 `.mp-sec-pad` + `.mp-head` 都带 20） | **不照抄单条**：按「同类元素同一条左缘」取值，在 audit 里记成有意分歧（P1-5） |
| 宿主后置覆盖 | 改了主题值，计算样式没变 | 搜宿主同属性最后一条；权重/顺序 | 提高前缀权重 + 写在最后；或改宿主（手机宿主视作只读） |
| 上限残留 | 右列值/箭头不贴右缘 | `max-width: 55%` 等上限 | 主题 `max-width: none` |
| 字重残留 | 值/标题看着偏粗 | 宿主 500，原型 400 | 主题显式 400 |
| 右对齐溢出 | 胶囊右端出界 4px | 宿主 `margin-right: -4px` | `margin-right: 0`；只比右缘 |
| 字号/字距 | 按钮文字偏小、偏挤 | `font: 600 13px` + `letter-spacing: -0.1px` | 显式 14px / `letter-spacing: normal` |
| 间距叠加 | 两个元素之间 12 而非 6 | 元素自身 margin + 父级 gap | 去掉元素 margin |
| 数据差异（假红） | 同一位置文案/条数不同 | 文字内容对不上、条数不同 | 不比坐标，比同类元素间距/字号 |

本轮 cover-tint 实际定罪的 8 处（设置行、搜索、发现入口、本地按钮、单集标签等）见
`docs/prototype-gap-audit-2026-12-10.md` 8.7 的表格。

## 4. 假红判定准则

- 容器整宽不同、文字左缘一致 → 不是错位；只比文字的 left / right。
- 同文案同字号，宽度差 3–5px → 字体栈/字距差异，不是 padding。
- 右对齐控件（`.mp-more`、`.mp-setval`）只比右缘；文字长度不同左缘天然会差。
- 居中标题比中心点，不比左缘。
- 条数/文案/空态不同（4 枚 chip vs 5 枚、「1 小时」vs「63 分钟」、有章节 vs 空态）
  → 不按坐标定罪，先比同类元素的间距/字号/颜色。
- 原型没有这个状态时（如原型 `.mp-chap.empty` 只有一条 CSS 钩子、没有任何标记，
  `.mp-chap` 行的名字列天然在 20+24+12=56）→ 不能拿「原型有章节的那一屏」去量
  「实现空态那一行」。空态只按原型声明的字体/颜色/对齐（15px/400/左对齐/t3）核，坐标免比。
- 背景图/封面/头像图不同 → 不比像素内容，只比容器几何。

## 5. 工作回路（红 → 最小化 → 单变量 → 断言入库）

1. **先造红命令**：断言用户描述的那个症状（「文字左缘 = 20」），不是「没报错」。
2. **最小化**：缩到「拿掉任一条件就不红」，它就是回归测试的雏形。
3. **一次只动一个变量**：同时改 padding 和字重，红了也分不清是谁。
4. **修在正确层**：宿主已提供的不要重复写；手机宿主只读时，主题用 `html[data-theme][data-ui="mobile"]`
   精确覆盖，并在注释里写「宿主已有 X，这里只补 Y」。
5. **断言入库**：写进 `scripts/check_mobile_ui.mjs` 的 `ctpar` 组（状态增量，不是截图），
   `test_mobile_shell_guards.py` 再拦静态结构。
6. **跑门禁**：见第 6 节；修完重跑第 1 步那条红命令，确认转绿。

## 6. 命令与工具卫生

```bash
# 声明级 + 已知差异
python scripts/check_cover_tint_parity.py --strict

# 渲染级（先清残留，再对账）
node .tmp-audit/geo-text-parity.mjs      # 报告 D:/tmp/ct/geo2/report.txt
node .tmp-audit/sec-probe.mjs            # 段落标题/容器左右缘（h2 无类名，geo 收不到）
node .tmp-audit/chain-parity.mjs         # 报告 D:/tmp/ct/chain/chain.txt

# 交互/状态门禁（ctpar 组）
node scripts/check_mobile_ui.mjs --only=ctpar
node scripts/check_mobile_ui.mjs

# 静态守卫 + 主题权重 + 分层/架构 + 全量
python tests/test_mobile_shell_guards.py
node scripts/check_theme_specificity.mjs
python scripts/check_layers.py
python scripts/check_arch.py
bash scripts/run_tests.sh
```

**工具陷阱（必须遵守）**：

- 探针用固定 CDP 端口；上一轮 headless Edge 没退时，新进程绑不上端口，脚本会连到**旧页面**，
  表现为「主题包已重建，读到的还是旧 CSS」。实测残留过 258 个。跑前先清：

  ```powershell
  Get-CimInstance Win32_Process -Filter "name='msedge.exe'" |
    Where-Object { $_.CommandLine -match '--headless=new|D:\\tmp\\(chain|geo)|myt-mobileui-profile' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  ```

  `check_mobile_ui.mjs` 的 `EPERM ...myt-mobileui-profile` 也是同一原因（profile 被占）。
- 长跑 headless 改代码后要 `Network.setCacheDisabled(true)`，否则子模块走启发式缓存，改了不生效。
- Windows 控制台 GBK：跑 Python 先 `$env:PYTHONUTF8='1'; $env:PYTHONIOENCODING='utf-8'`。
- `.tmp-audit/` 是一次性探针目录（`.tmp-*` 已 gitignore），结论必须落到 `scripts/` 里的门禁才算留住。

## 7. 真机终验与还原

1. 真机按 390dp 验收：`adb shell wm density 500`（物理 1220×2712 / 520 → 390.4dp）；
2. 装包、逐屏 `screencap`，重点看状态栏沉浸、玻璃、封面、`我的`/搜索/设置/发现/本地/单集；
3. 收尾必须还原：`adb shell wm density 520`、`adb forward --remove tcp:9444`；
4. 真机数据是用户真实数据，不种 demo 种子、不改用户偏好/主题；一次性探针也要先备份再还原。

### 7.5 真机也会暴露「不是像素」的错：死键

对齐扫描只量位置，量不出「点了没反应」。2026-12-12 真机在设置列表页连点两次返回，
`08-after-back1.png` 与 `09-after-back2.png` **逐字节一致**——位置全对，功能是死的。

1. 点之前一张、点之后一张，哈希相同就说明这一击没有产生任何视觉变化；
2. 再用同尺寸浏览器（同 UA、同主题）跑 `elementFromPoint` + 点击分支，找出被谁拦下。
   这次是 `23-cover-tint.js` 的 capture 处理器把 `.settings-pane.active` 当成「已在分组」，
   而设置列表页的 `#pane-play` 一直挂着 `.active`，于是每击都退化成
   `setSettingsMode(page, '')`（空键 = 什么都不变）；
3. 修完把「点完 hash / 状态要变成 X」写进门禁（状态增量断言），别只留一张截图。

### 7.6 「观感差」（分层 / 硬边 / 脏边）怎么定位到像素

用户说的是「顶栏和下面分层」「这里有一条线」，不是「某个元素偏移 3px」。这类差异
**没有参照元素可以量 rect**，要做的是「同一页、同一时刻，只切换一个变量」的三张图：

1. **A 正常**、**B 只摘掉被怀疑的那层**（`display:none` 或 `background:none`）、
   **C 换成候选写法**；
2. 用 `B` 当基准反推 `alpha(y)`：`out = base*(1-a) + veil*a`，逐 5dp 打印；
3. `A` 与 `C` 逐像素差：**最大差 0** 才说明「换写法观感不变」；不为 0 就看差在哪个 y 段；
4. `alpha(y)` 与原型同屏截图逐 10dp 对比。**只有原型与实现同屏、同 tint 源时才能比绝对色**；
   tint 源不同（原型 demo 封面 vs 用户正在听的封面）只能比曲线形状与「收边在哪」。

本轮实例：宿主顶栏是一块不透明 `var(--bg)` 板（88% 硬收边），原型是半透明纱 + blur。
把纱搬到元素自身 `background` 后，A/C 在 0–160dp **逐像素相同**，同时满足了
「sticky 元素别用 `::before{z-index:-1}` 画底」（旧内核会把伪元素提到内容之上）。
**判据**：观感类改动必须给出「A/C 像素差 + 与原型 alpha 曲线」两组数，截图只作旁证。

另一类同源错误：**主题自己多画的一层**。`themes/cover-tint.css` 曾给 `.mp-podhead` 补白色
径向光晕（原型没有），它从 podhead 顶边 y≈107dp 才开始画，正好在正文起点横出一条亮带。
查法：对目标区域做竖向一阶差分，找「只有一侧有」的跳变；对照原型同位置是否也存在。

### 7.7 真机像素与原型对齐前先校准坐标系

真机截图和原型截图**不是同一坐标系**，直接量差会把「状态栏长得不一样」记成「内容偏高」：

1. **密度**：`adb shell wm density 500`（物理 1220×2712 / 520 → 390.4dp，对齐原型 390dp），
   截图 px→dp 除 **3.125**；原型 780×1688 是 390dp@2x，除 **2**。
2. **状态栏**：真机（HyperOS / Android 16）状态栏文字在 **13.8–27.8dp**，原型 mock 的
   `.sbar` 文字在 **26–37.5dp**——原型把状态栏画得更高。两者相差约 **12dp**，
   所以「内容 y 比原型低」里必须扣掉这 12dp 再判；扣完本轮实测普遍只差 1–5dp。
3. **系统叠加层不是应用元素**：设备左侧那条 `2.5dp × 62dp` 白色圆头竖条，全页 DOM 里没有
   对应 rect，亮度还随页面变化（124 / 217），是 HyperOS「全局侧边栏」手柄。量背景时
   采样取 `x ≥ 15dp`（基色取 `x=350dp`），别把它当主题画错。
4. **同文案同字号宽度差 3–5px**：真机字体栈与 headless Edge 不同，`13px` 两字 chip 实测
   47 vs 43。只比左右缘对齐/行内间距，不按宽度定罪。

### 7.8 「质感不对」先量整屏底色：右缘取样 + 比色相

「质感差很多」这类反馈，逐屏 rect 往往全对，问题在**整屏底色**。固定口径（本轮定下来，
`docs/prototype-gap-audit-2026-12-10.md` 8.13 的三列表就是这么来的）：

1. **取样点**：`x = W − 10dp`（真机 `W−30px` 左右，原型/浏览器 `W−20px`），避开左侧系统
   手势条与居中内容；`y = 200/400/600/800dp` 四点就够看出「顶部主色 → 底部压深」的走向。
2. **比色相，不只比 RGB**：`(27,58,83)` 与 `(39,54,56)` 的平均亮度只差 6，但色相 207°→187°
   （蓝→灰绿）、红通道 +12——用户说的「脏」就是这一条。差异 ≥8/255 或色相偏 ≥10° 必须查。
3. **先确认染色源一样**：原型用 demo 的 `c1/c2`，真机用「正在播那集」的封面。**探针要主动写
   `--cover-tint`/`--accent-runtime-deep`**（等价于 `paintCoverTone()`），否则浏览器里这两个变量
   为空、渲染出来「天然等于原型」，会得出「浏览器没问题、只有真机脏」的错误结论——本轮就是
   这样浪费了一轮。用「手写变量后截图 = 真机」来证明因果。
4. **主题的整屏只允许两层**：`c1` 平铺 + `transparent → c2` 的渐变（原型 `theme.css:123`，
   整层 `opacity:.55`）。把封面原图 `blur()` 后铺满**不是**染色：它会把封面里的其它色
   （黄底海报的黄）混进主色，等于给整页加了一层灰。封面原图只在「节目页顶部 bleed」这一处
   原型本来就有封面的地方出现；**播放封面页 `#mtPlayerCover` 原型没有任何封面图**，只有
   `tint + .screen::before 渐变 + 自身 .18→.42 黑纱` 三层（见 audit 8.13.1），别再给它铺
   `--cover-art`。
5. **c2 用成对规格值**：原型 `data.js` 的 `c2` 不是 `c1 × 常数`（hwmym 红 0.37 / 绿 0.50 / 蓝 0.52）。
   内置节目照抄成对值（差 ≤1），外站才用 `c1 × .45` 近似（差 ≤4）；没有封面时也必须给 c2
   （取主题解析后的主色再压深），让 `--ct-deep` 永不落回半透明黑，否则底部再暗 15 个蓝通道。
6. **量「差 3 个通道」时先怀疑探针连到了旧实例**：残留的 headless Edge 会继续占着调试端口，
   新一轮探针静默连上去，量到的是改前的 CSS（本轮 `.mt-pc-art` 阴影明明已按原型收回，
   仍读到左缘 −3，实际是旧主题包 + 旧浏览器）。起探针前 `taskkill /T` 清同名 profile，
   或在脚本里核对 `diag`（主题包里是否还有旧值、`ctMobileStyle` 是否含旧串）。
7. **`data-mt-kbd` 这类「按输入模态」的规则，探针必须把焦点与模态分开量**：headless 里
   `Input.dispatchTouchEvent` 点按本身**不会**点亮 `:focus-visible`（实测 `fv:false`），
   所以「触摸态该不该画环」用触摸验不出来。确定性做法是：`Tab` → 脚本 `.focus()` 拿到
   `fv:true` 且 `data-mt-kbd=1`（有环 2px），再**只 `delete` 标记**、焦点和 `fv` 都不动，
   此时读到的 `outline:none` 才是第 54 节的功劳；触摸路径另用「按一下标记是否被摘」单独断言。
   软键盘打字会发字符 `keydown`，探针也要断言它**不**点亮标记，否则「输入完关浮层」还会闪回白框。
8. **release 包的真机 WebView 没有 devtools socket**（`/proc/net/unix` 里没有
   `webview_devtools_remote_*`，`dumpsys package` 也没有 `DEBUGGABLE`），`--device=<serial>`
   那套 CDP 断言只能在 debug 包上跑；release 包验收改用「截图 + 物理按键」：
   `adb shell input tap <x> <y>` 打真手指、`adb shell input keyevent 61` 打 Tab，
   `screencap` 取图后用**近白像素计数**判描边（本次同一区域 3429 → 195，比肉眼看更硬）。
   要量计算样式就别在用户装的 release 包上折腾——debug 与 release 签名不同，装 debug 必须
   先卸载，会清掉用户真实数据。
9. **「怎么退出」也要有断言，退出不一定是按钮**：门禁只验「点开生效」时，展开态没有
   任何收回入口也会全绿。本轮底栏先补了颗下箭头，用户直接否掉（原型没有），最终改成
   「5 秒没操作自动收回 + 点当前标签立即收回」。给每次模态变化补一条「怎么回去」的断言：
   可见按钮能立刻收回、闲置计时到点能自动收回、长按目标真的存在（三格要逐格验，
   不是只验胶囊）；先量候选控件的 `display` / `getBoundingClientRect()` 再谈逻辑分支——
   「元素在 JS 里存在」和「手指够得着」是两件事。


## 8. 交付检查清单

- [ ] `check_cover_tint_parity.py --strict` 未解释值差 = 0；
- [ ] 文本边缘对账：所有 flag 已逐条解释（真错位修掉，假红写明原因）；
- [ ] 新修的每一项都有 `check_mobile_ui` 断言（状态增量，不是截图）；
- [ ] `test_mobile_shell_guards.py` / `check_theme_specificity.mjs` / `check_layers.py` / `check_arch.py` / `run_tests.sh` 全绿；
- [ ] 真机截图 + 像素量复核，density / adb forward 已还原；
- [ ] 文档记录：改了哪些值、根因属哪一类、怎么复现验证。
