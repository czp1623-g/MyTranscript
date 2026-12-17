# AGENTS.md

给在本仓库里工作的 AI/人类协作者的作业说明。数据流与状态文件细节见 [docs/handover.md](docs/handover.md)。
用户把重要的任务交给你，是因为他相信你。要配得上这份信任。别敷衍了事，别贪图省事。每一次交流、每一项任务，都是展示你能力的机会。你能把工作做得非常出色，那为什么只求及格就好？
本机工具链（Python/Rust/NDK/JDK 的绝对路径、MuMu adb 与 360dp 竖屏切法、本机出包与门禁命令）见 `LOCAL-TOOLCHAIN.md`（已在 `.gitignore` 里忽略，不随仓库分发）。

## 这个仓库做什么

两半：**数据管线**（Python + Actions）把 14 个英文播客做成"带字幕的增强版 RSS"，
产出双语词级 JSON 并发布到 GitHub Pages；**播放器应用**（Tauri v2 壳 + 原生 JS 前端）
读这些数据。管线断了页面是空态，应用坏了数据再好也没人看——两边都要能跑测试。

### 数据管线

- `feeds.json` 里 14 个节目**全部 `publish: true`**，走同一条管线：RSS → ASR 词流 → 双语词级 JSON，
  产物在 `data/<slug>/`，导出到 `json/<slug>/`；**这两处都在独立的 `data` 分支**（main 不存），
  由 raw.githubusercontent 提供、不进 Pages；本地可 sparse 检出跳过；
- 旧 VTT / 中文 VTT / `feed-zh.xml` 链路已下线（`translate_vtt.py`、`generate_zh_feed.py`、
  `translate.yml`、`align.yml` 均已删除），`site/` 里不再有 VTT 或 `timings/` 资源；
  `scripts/transcribe.py` 只作下载/代理工具库留用，不再有独立 workflow。

状态文件彼此独立：`progress.json`、`data/<slug>/state-*.json`。hwmym 的 `state.json` 是历史记录，
只在首次发布时由 `publish_site.merge_state_records` 读入，之后不再写，不要把它当活状态。

### 应用

同一份前端跑三端：桌面壳和安卓壳在 `apps/windows`（Tauri v2，Rust 后端 + 安卓侧 Kotlin
在 `android-overlay/kotlin`，**改完必须跑 `scripts/patch_android.py` 落到 `gen/android`**，
后者被 gitignore 且会被覆盖）；浏览器端直接开 `site/`，与 Pages 同源。

- 前端是 `site/` 下的原生 JS，无框架、无打包。`site/player.html` 是唯一入口，
  `player.js` 只 import `./player/player.js`；`site/player/**` 是由 `src/player-js/*.js`
  24 个分片复制的成品，改源不改成品会被 `tests/` 打回（`build_player_js.py` 重建）；
- 内核、路由、存储、传输、平台能力表都在 `site/player/` 分层排列，边界由
  `check_layers.py` + `check_arch.py` 守，别绕过；
- 主题 = CSS 变量 + `themes/*.css` 覆盖包。`site/player.css` 是基线，手机端差异只在
  `site/player-mobile.css`（同一份 HTML，靠 `data-ui=mobile` 切）；
- 插件在 `apps/windows/builtin-plugins/`，靠清单 + 宿主 `api` 授权，`check_plugin_manifest.mjs` 校验。

## 金科玉律

1. **提交策略**：用户说"提交"才提交；"提交并推送"才 push；不建 tag、不发 release，除非明确要求。
2. **密钥永不落日志**：只允许 `…末4位`。`scripts/gemini_keys.py` 的 `label()` 是唯一允许的展示形式。
3. **每个 job 只写自己的文件**（见下表）。并发 job 之间靠 pathspec 互斥，破坏它就会冲突。
4. **不猜**：状态文件结构、阈值都有实测依据，改动前先读 [docs/handover.md](docs/handover.md)。
5. **测试必须真跑**：本仓库没有 pytest 配置，逐个文件跑 `python tests/test_xxx.py`。
6. **构建产物不落系统盘根目录**：Android/Rust 构建的 `CARGO_TARGET_DIR` 指到仓库外临时盘
   （如 `D:\tmp\myt-android-target`）。**不要 `cargo clean`**——这台机器上任何删除都会进回收站
   （实测连 `[System.IO.File]::Delete` 删个 30MB 测试文件都 +30MB 到回收站），一次 Android 侧
   clean 实测 546 条 / 3.39GB 副本。磁盘紧了用 `Remove-Item` 直删 target 目录后重编，
   别用资源管理器删大目录。
7. **出包有两条路，别混**：
   - 真机验收：本地 `.\scripts\build_android.ps1 -Target aarch64 -Profile release|debug`，约 2 分钟，
     产物在 `apps/windows/src-tauri/gen/android/app/build/outputs/apk/arm64/<profile>/`；
   - 对外分发：`.github/workflows/android.yml`、`app-build.yml`（`workflow_dispatch` 或推 `android-v*` 标签）。

   **纯 CSS/布局改动不要走出包回路**——用 `scripts/preview_mobile.mjs`，3 秒出图。

## 架构约束（动代码前先读）

四条边界不许破，违反任何一条都不算做完：

1. **依赖方向**：`00-runtime → 基础服务（15-store / 14-transport / 18-platform）→ 功能域 → 页面`。
   页面不反向改底层服务；跨层只走显式 `import`，不再新增大段 `lazyFn` 兜底（`lazyFn` 只留给插件装配和一次性回调）。
2. **平台能力**：某个功能支不支持，只认 `18-platform.js` 的能力表（数据来自 Rust `platform_caps`）。
   禁止在页面里新增 `kind === 'tauri'`、UA、`cfg` 或系统名判断来开关功能；不支持的端不渲染入口，
   而不是等点击后才报错。新增平台能力要同时改 Rust 命令表、前端能力表和对应测试。
3. **本地数据**：`myt-*` 的读写走 `15-store.js`——`STORES` 注册表 + `myt-meta:` 里记的版本号。
   结构变更必须升 `version` 并给 `normalize(from, value)` 迁移；损坏数据移到 `myt-broken:` 保留证据，
   不静默清空；写失败要能查（`storageHealth()`）。
4. **插件边界**：新能力必须经宿主 `api` + 清单授权；不把内部对象、密钥、原始 `localStorage` 句柄交给插件。

每次动工先答三句：属于哪一层？Windows / Android / 浏览器分别什么行为？数据结构变不变？

## 报 bug 时：先有红的命令，再动代码

用户说"坏了 / 变慢了 / 又没了"，第一件事不是读代码想原因，是造一条**已经跑过、会红**的命令：

| 症状在哪 | 用哪条命令 |
| --- | --- |
| UI / 动效 / 主题 / 底栏（桌面） | `node scripts/check_ui.mjs --launch --diff`（真 exe + CDP） |
| UI / 布局 / 间距（手机形态） | `node scripts/preview_mobile.mjs "#/settings" D:/tmp/pv.png`（免出包，3 秒） |
| 点了没反应 / 状态不跟着变（手机） | `node scripts/check_mobile_ui.mjs`（真触摸 + 状态增量断言） |
| 管线 / 数据 / 导出 | 对应的 `python tests/test_xxx.py` |
| 两者都不覆盖 | 在 `.tmp-*` 下写一次性探针（CDP 或纯 Python），别拿"看代码"当替代 |

- 这条命令必须断言**用户描述的那个症状**，不是"没报错"。再把它拧紧：更快、更确定、更快。
- 红了以后**先最小化**，缩到"拿掉任何一项就不红"为止——它就是回归测试的雏形。
- 一次列 3–5 条可证伪的假设（"如果 X 是原因，那么改 Y 会让它消失"），别逮住第一条就改；一次只动一个变量。
- 临时日志加 `[DEBUG-xxxx]` 前缀，收尾一条 grep 清干净；修完重跑第一步那条命令，并把它留在仓库里当门禁。
- 真的造不出回路就说清楚试过什么，要用户给环境或抓包，别硬猜。

## 命令

本地克隆建议只取 main（默认 clone 会连 `data` 分支一起拉）：

```bash
git clone --single-branch --filter=blob:none --sparse https://github.com/lzoreal/MyTranscript.git
cd MyTranscript
git sparse-checkout set --no-cone '/*' '!/data/**' '!/json/**'
```

```bash
# 全量门禁：层边界 + 架构 + Python 单测 + Node 契约测试（约 33s）
# ci.yml / deploy.yml 的 gate / android.yml 都调这一条，本地也一样跑它，别各跑一套
bash scripts/run_tests.sh

# 手工逐个跑 Python（要单独定位失败时）
for f in tests/test_*.py; do python "$f"; done

# 单文件
python tests/test_align_timings.py

# 语法/配置检查
python -c "import ast,pathlib; ast.parse(pathlib.Path('scripts/xxx.py').read_text(encoding='utf-8'))"
python -c "import yaml; yaml.safe_load(open('.github/workflows/xxx.yml', encoding='utf-8'))"

# 桌面壳：Rust 单测（插件清单解析、字幕分词等）
cd apps/windows/src-tauri && cargo test --bin mytranscript-desktop

# 播放器层边界（kernel 纯度 / 跨分片重名 / 平台检测点唯一）+ 分层依赖
python scripts/check_layers.py
python scripts/check_arch.py

# 播放器脚本分片在 src/player-js/，改完重建成品；测试会校验同步
python scripts/build_player_js.py

# 插件清单校验（单插件 / --set 集合 / --legacy 旧清单 / --json）
node scripts/check_plugin_manifest.mjs apps/windows/builtin-plugins/study

# UI 冒烟：直连真实 exe 的 CDP，断言加载期异常/主题种子/底栏几何与过渡、
# 跑完存截图并还原实例。改主题或底栏动效后跑它。
# 开头会检查 9333 有没有被别人占（adb forward / 残留实例），并核对连到的是
# 桌面壳（>=720 宽、非手机 UI），不再会拿手机界面当桌面壳测。
# 断言的是 folia 海报墙 + 首页这一种形态，跑前会把主题钉过去、跑完还原。
node scripts/check_ui.mjs --launch
node scripts/check_ui.mjs --launch --diff             # 与布局指纹基线比对
node scripts/check_ui.mjs --launch --update-baseline  # 接受当前布局为新基线

# 手机形态的交互门禁：真触摸（Input.dispatchTouchEvent）+ 状态增量断言，434 项。
# 覆盖播放页 9 颗键（播放/暂停/±15·30/进度/速度/睡眠/收藏/分享/下载/章节/队列/译文）、
# 播客库 chip 与视图切换、播客库/发现合集两列网格的封面齐平、发现页分类 chip 与搜索框、
# 本周收听柱（有数据=实柱 / 无数据=圆点 / 今天加粗）、发现页排行榜入口与榜单浮层、
# 单集章节 seek、队列拖动重排、阅读页「⋯ → 收藏当前句」写库并再点移除、
# 阅读页生词空态（必含「长按」；study 关时给「去开启插件」并验证收起阅读层后落 pane-plugins）、
# 统计柱子点开当天明细、设置页 9 行右边缘、返回键 / Esc 先收主题浮层（分享/睡眠/榜单/
# 台详情与直播叠层/笔记）+ 发现页「已订阅」退订 + 下载页刷新有反馈，以及动效全组
# （路由 push/pop/tab 方向、逐项 stagger、底栏胶囊 FLIP、封面 FLIP、播放器滑入滑出、
# 浮层 Sheet、motion-off、路由切换「退场页不播进场帧 + 全程无空屏」）；
# 自带本地 WAV 与种子数据（收尾还原），不依赖模拟器和 data 分支。
# 改 21-mobile-shell.js / 22-mobile-motion.js / player-mobile.css 后必跑。
node scripts/check_mobile_ui.mjs
node scripts/check_mobile_ui.mjs --only=motion        # 只跑动效组
node scripts/check_mobile_ui.mjs --only=rate          # 只跑名字带 rate 的用例
node scripts/check_mobile_ui.mjs --only=disc          # lib / disc / chap / qdrag / stats / rd / me 都可单跑
node scripts/check_mobile_ui.mjs --only=backsheet     # 只验「返回键 / Esc 先收主题浮层」+ 已订阅 / 刷新下载

# 手机壳静态守卫（88 条）：$('audio')、click('dock*')、芯片画了没接分支、芯片行不能横滑、
# chip/视图切换必须有读取方、章节行不能退回 <div>、统计柱必须是按钮、壳里不碰 Web Notification、
# 左滑删除层不许再长回来（它认的桌面行类手机端一个都不命中）、竖向手势不许再用 pointerup 收尾、
# 空态文案不许指向界面上不存在的按钮（「＋ 队列」「⤓ 整集下载」）、电台「添加」必须开浮层、
# 设置页 reader/study/models 不许被静默改落到「插件」、设置返回条必须整条可点、
# 书签空态必须指向阅读页「⋯」（骨架副标题在手机 display:none，别指望它）
python tests/test_mobile_shell_guards.py

# 主题 CSS 的「状态样式能不能赢」：算权重，不让 .is-* / :hover 被基础规则盖掉
node scripts/check_theme_specificity.mjs            # 默认扫 themes/，失败退出码 1

# 手机形态预览：安卓 UA + 375×834 打开 site/player.html，3 秒出图，免重编 APK
# （自带静态服务器——file:// 会把 ES module 按 CORS 拦掉，整页 JS 不跑）
node scripts/preview_mobile.mjs "#/settings" D:/tmp/pv-settings.png
node scripts/preview_mobile.mjs "#/library"  D:/tmp/pv.png --wait 1500
node scripts/preview_mobile.mjs "#/settings" D:/tmp/pv.png --keep   # 常驻实例，后续直接复用

# 编译前后对比回收站条目：证明构建没往里扔东西（有新条目 → 退出码 1 并列出原始路径）
pwsh -File scripts/check_recycle_quiet.ps1 -Snapshot
pwsh -File scripts/check_recycle_quiet.ps1 -Check

# 仓库体积体检：死 pack（tmp_pack_*）、.git 体积、未跟踪大文件（有问题 → 退出码 1，0.7s）
pwsh -File scripts/check_repo_health.ps1
pwsh -File scripts/check_repo_health.ps1 -Blame   # 归因最大对象，扫全历史约 4 分钟
```

本地跑真实转写要用 Python 3.10（3.14 上装不了 faster-whisper）：

```bash
WHISPER_MODEL="D:/tmp/tmlt-align/ct2-turbo" \
  "/c/Users/游梦/AppData/Local/Programs/Python/Python310/python.exe" your_script.py
```

## 文件归属（改代码前先看这张表）

| 路径 | 归属 job | 其他 job 不得写 |
| --- | --- | --- |
| `progress.json`、`site/index.html`、`site/podcasts.html` | Crawl（`crawl.yml`，周更抓英文字幕） | ✅ |
| `state.json`（历史只读，首次发布并入 progress） | 无自动写入 | ✅ |
| `data/**`（双语词级 JSON + 分片 state）、`json/<slug>/**`（**都在 `data` 分支**） | Transcript Pipeline（`transcripts.yml`） | ✅ |
| `feed.xml`、`progress.json`（main） | Transcript Pipeline（`transcripts.yml` 的 publish） | ✅ |
| 站点发布 | Deploy（main 上 `site/**` 变更触发，只读最新 main） | — |
| `site/player.js`（入口，只 import `./player/player.js`）、`site/player/**`（由 `src/player-js/*.js` 逐文件复制的模块成品） | 本地 `scripts/build_player_js.py` | 手改会被下次重建覆盖 |

## 已知坑（都踩过）

| 坑 | 规避 |
| --- | --- |
| 旧 WebView（<111，如 MuMu 的 110）里带 `var()` 的 `color-mix()` **解析合法、计算值时整条作废**，`background` 回落 initial = 全透明：手机底栏看着「透出页面内容、字叠字」，CSS 里搜不到任何错误 | `player-mobile.css` 末尾「46. 旧内核兜底」用 `@supports not (background: color-mix(in oklab, #000 50%, #fff))` 给底栏/浮层补实底；写新的半透明底时想一下这条兜底要不要跟 |
| `--accent-ink` 被当成「强调文字色」用了 30+ 处，浅色调色板里它却是 `#ffffff` → 「‹ 返回设置列表」「`.chip.active`」在米色底上白到看不见（对比度 1.19） | `--accent-ink` 只放能在 `--bg` / `--accent-container` 上读出来的深色；压实心强调底的白字用 `--on-primary`。改调色板跑 `check_mobile_ui --only=skin` |
| 播放器是全屏**覆盖层**不是页面：`goBack()` 靠 `app.pageTrail`，「播放器 → ⋯ 进单集 → 系统返回 → 收起」时 trail 已耗尽，收起会落到 `#/home` | 收起必须回「打开播放器那一刻脚下那页」：22 的 `mtNotePlayerOrigin/mtTakePlayerOrigin` + 07 的 `mtLastRouteHash`；`applyRoute` 同一跳会走两次，第二次 prevHash 已是 `#/player/…`，不能再覆盖 origin |
| 桌面标记直接漏进手机端：`.grid.three`、`.mp-empty` 这类带 `>` 的规则在手机壳里换了父级层级就整条不命中（队列空态贴到屏幕左缘 x=0；本地文件副标题拼出「· 0 B」） | 手机壳的 DOM 不是桌面的 DOM：写选择器别假定父级，拼 meta 先过滤空段再 join；改完真机截图看边缘 |
| 生成封面（渐变 + 首字母）的容器漏写 `color:#fff` 时，字母继承 `--on-surface`（`#17171a`）压在深色渐变上，对比 <1.5：`.mt-pc-art`（播放器）、`.mp-podart`（节目页头图）、`.mp-epart`（单集页）都中过；后两者还漏了居中/同心圆，字母从左上角溢出去 | 生成封面统一白字 + `display:grid; place-items:center` + `cover-ring`；门禁 skin 组断言 `color === rgb(255,255,255)` 与居中（`dx/dy ≤ 4`） |
| 原型参数按位置传，读错一位就是另一种样式：`stLogo(live, 64, 18)` 第三个是**字号**，被读成 `border-radius:18px`，电台直播卡台标从正圆变圆角方块 | 抄原型前先看函数签名（`const stLogo = (s, size, fs) =>`），别按「看起来像圆角」猜 |
| 手机端播放器的芯片跳页而不是弹浮层：原型 `pv-cover` 八枚芯片全是 `data-act="sheet"`，章节/队列在应用里却 `navigate()` 走，播放页当场关掉只剩迷你条 | 播放器内的芯片一律 `mtPcSheet`（章节 seek、队列 `playTarget`）；`⋯` 才进单集页 |
| 电台按钮不看播放状态：文案写死「收听」，已经在播的台点下去其实是暂停，看着像没反应；行也没有「正在播」标记 | 按钮/行都按 `state.stream.id === station.id` 渲染（正在听 + 暂停图标 + `.mp-rrow.on`），`radioStop()` 末尾派发 `myt:radio-stop` 让手机壳重绘 |
| Windows 控制台是 GBK，emoji/中文会让 stdout 崩 | 脚本里 `sys.stdout.reconfigure(encoding="utf-8", errors="replace")` |
| lxml 把含 `%` 的相对路径当 URI，Windows 上写 `feed.xml` 失败 | 用 `with open(tmp, "wb")` 再 `tree.write(handle)` |
| bash heredoc 里写 `\\n` 会被吞成真换行 | 用 `chr(10)` 拼字符串，或写脚本文件而不是 heredoc |
| GitHub 表达式里数字 `0` 是假值 | `matrix.shard == 0` 必须 `format('{0}', matrix.shard)` 再判 |
| `if: always()` 不覆盖 job **超时**（会被直接取消） | 预算必须 < `timeout-minutes`，shard 内结果要尽早落到 sidecar |
| 本地 `origin` URL 可能被脚本改坏（变成 `https://…@github.com/.git`） | 临时用完整 URL `git fetch https://github.com/lzoreal/MyTranscript.git main` |
| `git_push_retry.sh` 对不存在的 pathspec 会 `git add` 失败 | 动态只加"存在且非空"的目录 |
| `CARGO_TARGET_DIR` 指到盘符根目录（`C:\cargo-target-myt`），Android 多 ABI 一次产生几万个小文件；再用资源管理器清目录，会整批进回收站（2026-11-30 实测回收站 112,539 条，72% 来自该目录） | target 固定到仓库外临时盘；**不要 `cargo clean`**（同样会把整目录副本扔进回收站，见金科玉律 6）；磁盘紧了用 `Remove-Item` 直删 target 目录后重编 |
| 本地 `cargo build` 把 target 留在仓库内 `target/` 时，`proc-macro2` / `thiserror` / `anyhow` 的 build script 反复报 `Failed to clean up ...\out\probe: 目录不是空的 (os error 145)`，手动删得掉、编译期又长回来（目录被实时监听/杀软占用），降并发、重试都无效 | 本地验收编译把 `CARGO_TARGET_DIR` 放到仓库外临时盘（如 `%TEMP%\myt-target`）；用 `Remove-Item` 直删产物 |
| 改一行 `site/*.css` 就要等约 2 分钟出包：`tauri.conf.json` 的 `frontendDist` 指向 `../../../site`，前端资源被嵌进 `libmytranscript_desktop_lib.so`（APK 里没有 `assets/`），所以 CSS 一动就重编主 crate + gradle 全量 assemble + apksigner | 纯 CSS/布局改动先跑 `node scripts/preview_mobile.mjs`；只有改 Kotlin / Rust / `src/player-js` 分片、或交付前才出包。别拿「装包截图」当 CSS 的验证回路 |
| 只改 `site/**` 时重编 APK，gradle 几十秒就「BUILD SUCCESSFUL」，装上去却是旧页面：cargo 认为 Rust 没变、不重跑 `build.rs`，前端资源就没重新嵌进 `.so`（2026-12-04 实测：装完新 APK，改过的文案全是旧的） | 出包前 `(Get-Item apps\windows\src-tauri\build.rs).LastWriteTime = Get-Date` 强制重跑 build script；验完再看 `.so` 时间戳晚于 `site/` 改动时间 |
| 「编译完回收站一堆垃圾」：**在这台机器上任何删除都进回收站**，不是 Explorer 专属行为。实测 `[System.IO.File]::Delete()` 删一个 30MB 测试文件 → 回收站 +1 条 30MB（C/D 盘一样）；`Clear-RecycleBin -DriveLetter D` 能清掉 `$R` 数据但留下 `$I` 孤儿索引，Explorer 仍显示原大小；直接删 `/`$Recycle.Bin` 下的文件返回 `Access denied` | 别 clean、少全量重编（CSS/JS 改动只跑 `build_player_js.py` / `build_theme_packs.py`，交付前才动 exe）；`pwsh -File scripts/check_recycle_quiet.ps1` 看按来源分组的条目与实际占用，`-Snapshot` / `-Check` 夹住一次构建；清空只能由用户手动做 |
| 新增 Kotlin 桥类（如 `MediaBridge`）后 release 包一启动就 `NoSuchMethodError: no static method …update`：`patch_android.py` 原来只在没有标记时写 keep 块，旧文件带着标记，新规则永远不落盘，R8 把 JNI 要调的方法改名；debug 不跑 R8，看不出来 | keep 块按标记整段替换并纳入 `--check`；交付前装 release 包看启动日志与 `dumpsys media_session` |
| 悬浮字幕「设了文字但屏幕不动」：`WindowManager` 叠加层只 `TextView.setText` 不重发 `LayoutParams`，窗口会停在第一帧（`dumpsys` 里 `w/h` 正确、`isShown=true`，截图却是空的）；另外 `elevation` 阴影会让 overlay 的背景填充不画 | 每次文本变化都 `updateViewLayout(card, params)` + `invalidate()`，去掉 `elevation`，`alpha=1f`；验收要「开启实时识别 → 回桌面截图」，别用直接 invoke 一次截图当结论 |
| 实时字幕词对象是 `{el,s,e}`，**没有 `t`**；文字只在 DOM span 的 `textContent` 里。`words.map(w=>w.t).join(' ')` 推出去的是纯空格，悬浮层「有窗口没内容」 | 取字用 `w.t ?? w.el.textContent`，再折叠空白；调试时打印 `apply text=<length>`，长度对但画面空就是这条 |
| 主题 CSS 里的状态规则（`.is-idle` / `:hover`）悄悄输给基础规则：`97a99f67` 把 `body.nav-auto-idle:not(.nav-collapsed) .sidebar`（4 class + 2 元素）改成 `.sidebar.is-idle`（3 class + 1 元素），整条被基础规则盖掉，侧栏静置不再收起——源码看着全对，计算样式纹丝不动 | 状态规则重复基础规则的前缀（同权重靠后出现才赢）；提交前跑 `node scripts/check_theme_specificity.mjs` |
| 想在主题 CSS 里用 `@layer` 分层解决权重：**不行**。`site/player.css` 的 `html[data-theme="…"] .sidebar` 是未分层样式，未分层永远压过分层，主题规则整体失效（实测：`@layer` 里的规则改了背景/内边距，计算样式一个字节都没变） | 层叠顺序只能靠「同前缀 + 顺序」，用上面的权重脚本兜住；真要分层得把站点 CSS 一起分层，属于大改 |
| agent 的 shell 对 `C:\` 根与 `C:\$Recycle.Bin` 没有写权限（ACL 上是 FullControl 也白搭），`Clear-RecycleBin -Force` 会「成功返回、一条没删」 | 清空回收站交给用户自己做；不要用计划任务/提权 COM 绕过写限制 |
| 目录上被加了 `Everyone:(DENY)(DC)` 这类 ACE 后，git 改 `refs`、`index` 会失败，并把这些文件丢进回收站，表现为「提交不了 + 回收站里一堆 `.git` 垃圾」 | `icacls <dir> /reset` 清掉显式 Deny；清完仍写不进就别继续调 ACL，去查卷状态（脏标记 / 只读 / 过滤驱动） |
| 安卓 WebView 里 `adb shell input keyevent`（以及部分外接键盘/远程输入）派发的 keydown **只有 `key`，`e.code` 是空串**；按 `e.code === 'ArrowRight'` 判定的快捷键全部失效（事件到了、`defaultPrevented` 仍是 false） | 键盘判定统一 `const navCode = e.code || (e.key === ' ' ? 'Space' : e.key)`；焦点停在按钮上时安卓端先 `blur()` 再执行（桌面保持浏览器默认） |
| 冷启动从系统分享进来时 `app.builtinShows` 还没加载完；而且 `shows.json` 的 `feed` 只是站点镜像（`slug/feed.xml`），发布方原始 feed 地址匹配不上，内置节目会被当成"站外"重复订阅（无文字稿） | `site/shows.json` 每条带 `origin`（来自 `feeds.json` 的 `feed_url`），`findBuiltinByFeed()` 同时比 `feed` 与 `origin`；分享判定每 200ms 重试最多 2s 再决定 |
| 别的应用分享音频进来给的是 MediaStore 的 `content://`，不声明 `READ_MEDIA_AUDIO/VIDEO` 直接 `openInputStream` 会 `SecurityException`（Android 15 实测 no access），文件静默拷不进来 | 清单声明读媒体权限，`MainActivity` 先 `RequestPermission`（回调里用 `pendingImport` 补拷）；`local-import` 事件早于前端监听，`07` 启动后 1200ms 还要补一次 `scheduleImportSync()` |
| 能力表里「浏览器/桌面默认开、只有安卓关」的键（`themeSwitch`）如果沿用旧的归一化（只把 `true` 写进快照），安卓报的 `false` 会被 BASE 的 `true` 吃掉，锁定失效 | `18-platform.js` 的 `normalizeCaps` 按壳返回的布尔值**原样**落库（`typeof raw[key] === 'boolean'`），不要只收 true |
| 安卓锁定主题时只隐藏 `#pane-theme` 不够：设置页芯片条可能先于能力表水合渲染，`[data-settings-anchor="theme"]` 会留一格，点进去是空白 | 锁定后同时 `pane.hidden = true` 并摘掉已有芯片；`17` 的 `paintSettingsMobile` 再按 `cap('themeSwitch')` 过滤，CSS 兜底 `html[data-theme-locked="1"]` |
| 手机样式表是多轮追加的，前面的 `min-height: var(--tap)` 会被后面的 `.online-chips button{min-height:36px}` 这类覆盖块压回去；只改第一段，探针还是 36 | 改触控高度先全表搜 `min-height: 36px` / 固定 40px，改到最后一条生效的规则；`probe_touch` 以最终渲染尺寸为准 |
| 手机端「上滑开播放器 / 播放器页下滑关闭」写了整段手势却永远不触发：竖向拖动一进滚动，浏览器发的是 `pointercancel`，`pointerup` 根本不来（真机实测 `down=1 / move=1 / cancel=1 / up=0`），`release()` 里的判定永远进不去 | 竖向手势必须用 `touchstart/touchmove` + `passive:false` 自己 `preventDefault`；用 pointerup 收尾的写法已被 `test_no_vertical_pointer_gesture` 拦下 |
| 门禁报「单集章节行被遮挡」，`elementFromPoint` 拿到的是邻行的 `SPAN.mp-chap-name`：`scrollIntoView` 之后立刻读 `getBoundingClientRect`，页面还差最后一行（52px）没落位，量到的点正好落在上一行 | 量位置前等布局稳定（连读两帧 rect 相同再取）；命中失败时报出「那个点落在第几章」，别只写被遮挡 |
| 真机上偶发 1–3 条「运行期未捕获异常」但只有一句 `Object`（栈为空，`description` 也没有） | 门禁现在给每条异常标上「上一条断言的名字」，页面侧另挂 `error` 监听把对象摊成 `构造名{键名}`；复现时先看这两处定位，别只看 `Object` |
| `.switch` 的探针尺寸永远是 52×32（MD3 视觉尺寸），但 `::before{inset:-6px -4px}` 已经把命中区撑到 44；为了探针数字把开关本体改成 44 高会破坏 MD3 比例 | 用 `elementFromPoint(center, top-4)` 验证命中，不要按 border box 判误触 |
| 自定义主题点「停用」原来只清 CSS/HTML 文本框、不写 `enabled=false`，面板会停在「已启用 · 当前主题没有手机样式」的半启用态；已存成卡片后走 preset 分支更明显（主题切回 `news` 但开关没关） | 两条路径都先 `writeCustomTheme({ ...cfg, enabled:false, activeId:'' })` 再 `applyCustomTheme()` / `setTheme(lastBuiltin)` |
| `check_ui --launch` 报一堆红，实际是**连错了目标**：之前调模拟器留下的 `adb forward tcp:9333 localabstract:webview_devtools_remote_*` 一直占着调试端口，新起的 exe 绑不上，脚本连到安卓 WebView，用桌面断言去量手机界面（2026-12-06 因此把 7 条红误判成「基线漂移」）。`connectPage` 只校验了 origin，`http://tauri.localhost` 两端一样 | 起实例前先探端口有没有人应答、连上先核对 `innerWidth>=720` + UA 不含 Android + `data-ui≠mobile`，不符就中止并提示 `adb forward --remove tcp:9333`；别把「红」直接归给基线 |
| 手机端「点了没反应」类 bug 全都不会报错：`$('audio')` 取不到（audio 是 createElement 出来的、不在 DOM）被 null 守卫吞掉；`click('dockToolsBtn')` 点的是手机端被 CSS 藏掉的桌面按钮；`[data-sleep-quick]` 这个选择器在整套标记里根本不存在。截图验收看不出死键 | 改手机壳跑 `node scripts/check_mobile_ui.mjs`（真触摸 + 状态增量断言）+ `python tests/test_mobile_shell_guards.py`（静态守卫）；只出图的 `preview_mobile.mjs` 不能当验收 |
| 安卓上每次页面加载都留一条 `Uncaught (in promise) notification.is_permission_granted not allowed`：`window.Notification` 是 `tauri-plugin-notification` 注入的壳，插件自检要 invoke `is_permission_granted`，而 `capabilities/default.json` 没放行任何 `notification:*`。界面毫无反应，只有 CDP 里看得见；`Runtime.exceptionThrown` 的 `text` 只有一句「Uncaught (in promise)」，真正的原因在 `exception.value` 里 | 能力清单放行 `notification:allow-is-permission-granted` / `-request-permission` 两项（真通知仍走 Rust 的 `notify` 命令，不经 ACL）；前端在壳里一律不碰 Web Notification（`canWebNotify()` 只留浏览器分支），`tests/test_mobile_shell_guards.py` 有守卫。门禁打印异常时同时取 `description ?? value ?? text` |
| `check_ui --launch` 的「展/收过程无 long task (>50ms)」会假红：模拟器跑着、或 gradle/cargo 同时在编时，实测 `[142, 88, 77, 90]`；机器空下来重跑是 `[]` | 这条红先看机器在不在忙，别当回归；真怀疑回归就单独重跑一次 |
| 浏览器模式的 `check_mobile_ui` 会连到安卓 WebView：探针留下的 `adb forward tcp:9335` 占着端口，Edge 绑不上，脚本连上去后 `localStorage` 直接 `Access is denied`（或拿桌面断言量手机） | 脚本连上先核 `window.__TAURI_INTERNALS__`（**不能看 UA**：浏览器模式本来就伪装安卓 UA），不符就中止并提示 `adb forward --remove tcp:9335`；手跑探针后记得撤 forward |
| 「画了控件但没人接」：第七轮一次扫出 8 个死键（节目页整页按钮、播客库 chip/视图切换、发现页 8 枚 chip、单集章节、发现搜索框、队列拖动、统计柱子）。状态变量和渲染都在，就是没有监听，点下去零反应零报错 | 交互一律 document 级委托（`mtBindSectionDelegates()` 那一段），别挂在被 `innerHTML` 重写的 host 上；每项都要在 `check_mobile_ui.mjs` 留一条状态增量断言，`test_mobile_shell_guards.py` 再拦「只有渲染没有读取方」 |
| 种进 localStorage 的测试数据读不到：只改 hash 不会重载文档，`progressAll` 这类内存缓存还停在旧值 | 种完必须 `Page.reload`（或带 `?v=` 参数），再落路由；门禁里 `load()` 只换 hash 时不算重载 |
| 浮层「开了又自己关」：`⋯` 的点击处理里同步调 `$('dockToolsBtn').click()` 打开桌面 sheet，那一次合成事件继续冒泡到 document 的「点外部关闭」监听，面板当场被摘掉；截图里只能看到「点了没反应」 | 浮层入口的 click 里 `event.stopPropagation()`（或改由本页自己的按钮直接开），别用「借点另一个按钮」的方式开门 |
| `lazyFn('05-transcript-nav', …)` 静默不执行：模块名少了 `-transport-`，`lazyFn` 找不到实现就把它排进等待队列，永远不跑也不报错；`isFavorite` / `readTranscriptDoc` / `offlineKeyOf` 三处都中过（单集页文字稿预览因此一直空白） | `lazyFn` 的模块 id 只写真实文件名的段（`05-transport-transcript-nav`），拿不准就 `grep registerLayer('05`；`check_mobile_ui` 至少留一条依赖该函数的断言 |
| 阅读页「页内查找 / 复制当前句」读 `state.cues` 搜不到眼前那句：JSON 文字稿和实时 ASR 是两份句表，`state.cues` 只装正在跑的那一路（离线单集里就是一句 `static`） | 先读 `#transcript .cue`（`data-ci` / `.stamp` / `span[lang="en"]` 都在），拿不到才退回 `state.cues`；跳转用 `.stamp` 的秒数 seek，别用 `jumpCue(index)` 的相对位移 |
| `myt-rd-type` 这类新键直接 `localStorage.setItem` 会被 `check_arch` 计进「直连」并让 `check_arch`/`unittest` 一起红 | 新键一律走 `15-store.js` 的 `readJSON` / `writeJSON` + `defineStore` 登记版本；`migrateKnownKeys` 里加形状收敛，老数据下次启动自动带版本 |
| 手机阅读页的控制条是「把桌面 `footer.dock` 借过来改样式」拼的：−15″ / +30″ 米色文字按钮、右边挂桌面「⋯」、播放键带着桌面阴影，跟原型 `.rd-bar`（时间 / ↺ / ▶ / ↺ / 收起 + 顶部进度线）差一整代 | 手机端独占的控制条要有自己的节点（`.mt-rd-bar` + `mtRdBarSync`），动作转发既有 `#back`/`#play`/`#forward`；借桌面 DOM 改样式只能凑出「像」，结构对不上就会被用户一眼看出 |
| 词级 JSON 把译文放在同段的 `zh` 字段（本机转写的 `<audio>.transcript.json` 就是这个形状 `segments[{start,end,text,zh}]`）时，`kernel.parseJson` 只从 `body`（`en\nzh`）里分语言 → `zhVtt` 恒为 null，`merge` 又把 `lang==='zh'` 退回 `en`：阅读页永远没有中文行，「仅中文」点了像没反应，控制台一句错都没有 | `parseJson` 现在 `zhText = split.zh \|\| s.zh`（`tests/test_player.py::test_parse_json_reads_zh_field` 兜住）；查「没有中文 / 只有英文」先数 `#transcript .zh`，再看接口返回的 segment 到底把译文放 body 还是 `zh` |
| 手机端同一块内容左缘忽 20 忽 40：`.mp-sec` 已经 `padding: 0 20px`，里面的 `.mp-live`（`margin: 0 20px`）和 `.mp-chips`（`padding: 0 20px`）又各吃一遍，卡片比标题窄 40、chip 比行台标右 20，真机上整页看着「没对齐」但每条规则单看都没错 | 段落里的块不要再自带 20：卡片 `margin: 8px 0 0`；chip 行要全出血就 `margin: 0 -20px` 保留自己的 `padding: 0 20px`；门禁按「标题 / 卡片 / 首枚 chip / 行台标左缘相等」断言，别只看截图 |
| 迷你药丸是 `position: fixed` 浮层，静置时正好压在 chip 行 / 列表行中间：看着像「切了一半」，但原型 `.minibar`（`design.css` 367）就是 `bottom:96px` 悬浮在滚动区上、内容从它身下走过（用户明确要求照原型穿透） | **别给 `.shell-main` 加 `margin-bottom` 把滚动区缩到药丸上方**（试过，与原型不符，已回退）；占位只靠滚动区自身的 `padding-bottom`（`--nav-h + --safe-b + 100px`），保证最后一条能滚到药丸上方看全；门禁断言 `main.margin-bottom === 0` 且 `main.bottom > pill.top`（穿透），不是 `gap >= 0` |
| 切页「当前页先闪一下」：`mtRouteDirection` 在切页**之前**就写了 `html[data-mt-dir="push"]`，此刻旧页还是 `.page.active`，于是命中 `html[data-ui="mobile"][data-mt-dir="push"] .page.active { animation: mtInPush … }`（0,4,1 权重压过基础 `.page.anim-page-leave{animation:none}`）——旧页播的是**进场**关键帧：先淡到 0 再带 0.34→0.65 透明度滑回来，实测 opacity 时间线 `0/0/0/0.338/0.647` | 退场页必须有一条与进场规则**同权重且写在后面**的 `html[data-ui="mobile"][data-mt-dir] .page.anim-page-leave{animation:none;opacity:0;translate:-12% 0;transition:opacity 200ms linear,translate 200ms accel}`（别调顺序，注释已写）；`mtInPush/mtInPop` 里**不要放 opacity**；`check_mobile_ui --only=motion` 有两条：`leaveAnim==='none'` + 逐帧 `worstBlankRun===0` |
| 进场关键帧带 `opacity:0 → 1` + `120ms both` 延迟时，切页那一刻旧页已 `display:none`（原型靠「旧页截图层」兜底，真机没有），于是问 120ms 整屏空白，用户描述成「点了要等一下才出来」 | 手机端路由动画只做位移不做透明度，`animation-delay` 保持 0；要「淡入」就让旧页淡出兜住画面（见上一条），别指望延迟期有东西可看 |
| 播客库两列卡片封面一高一低（左卡名字一行、右卡两行时差 9px）：`.mp-pcell` 是 `<button>`，Chrome 把按钮内容放进匿名 flex 盒里**竖直居中**，同一行里名字行数少的卡被拉伸后封面被整体下推 | 网格单元显式 `display:flex; flex-direction:column; justify-content:flex-start; align-items:stretch`；门禁现造「左短名 / 右两行长名」量 `dTop<=1 && dW<=1 && w===h`，这台 Chrome 的 `justifyContent` 计算值是 `flow-start`（别只匹配 `flex-start`） |
| 页面卡片写成 `margin: 0 -20px` 全出血、而标题在 `padding: 0 20px` 里 → 卡片比标题宽 40（用户说「不和谐」）；同一张卡还叠了三个对不上的数：副标题「4 个节目」、缩略图只 `slice(0,3)` 渲染 3 张、集数求和也只加了那 3 个 | 段落内的卡片 `margin: 0 0 12px` 跟标题同缩进；统计口径要和渲染条数同源（这里直接渲染整组，超过 12 个才截断、行内横滑）；门禁按「`cardLeft === 标题 left > 0` 且 `cardRight ≈ 段落内容右缘`」断言（别拿全出血的 `.mp-rows` 比） |
| 「本周收听」柱子的 `.on` 判定写成 `i === 0`（**是不是今天**）而不是「有没有听过」：真机上「今天 0 秒」是一根红柱、真正听了的那天是一根灰柱，观感完全反转（`paintMeMonth` 的「本月收听」同款） | 语义按数据给：`d.sec ? class="on"` / `data-zero="1"`；空天用**背景图**画 6×4 圆点（`background-size:6px 4px`），**不要给 `i` 设 `width:6px`**（flex 会把相邻柱撑到 233 宽）；今天另给 `span.today` 加粗；门禁断言 `(h>5)===on` + `zero` 的 `bgSize==='6px 4px'`（盒子仍是整格宽，别量 width） |
| 发现页「排行榜」标题右侧那颗胶囊写成 `data-route="search"`（照原型 `data-act="toast"` 抄的通用「切换地区」提示），用户点下去落在「搜索我的播客」页——用户原话「排行榜点击是其他页面」 | 它必须是榜单本身：`mtChartSectionHTML` 出 `[data-mtchart="open"]`，点开 `#mtChartSheet` 浮层（22 地区 + 总榜/10 分类 + 前 50，行内可订阅），数据走 06 层 `app.chart`；有榜单时标题写「地区 · 总榜/分类榜」，浏览器模式 `chartSupported()=false` 才回落「本站 · 按集数」；门禁断言入口无 `data-route`/`href` 且点开 `hash` 仍是 `#/discover` |
| 手机端浮层挂错层会被整块压没：`#page-discover > *:not(#mtDiscoverBody){display:none!important}`，把 `#mtChartSheet` 追加到 `#page-discover` 后实测 `h=0/w=0`、`display:none`，点开像「没反应」 | 路由级浮层一律 `document.body.appendChild`；查「浮层不出现」先量 panel 的 `getBoundingClientRect()` 与 computed `display`，别只看 `sheet.open` |
| 手机端「书签」入口被 `07-routes-pages` 静默重定向到「收藏」：`page === 'bookmarks'` 时只要 `subtitlePluginOn()` 为假就 `navigate('favorites')`，用户点书签看到的是收藏列表、没有任何提示（和发现页排行榜点出搜索页同一类「点它却落到别处」） | 手机端不要静默改道：书签页照常进，空态写「书签来自文字稿…」并给 `data-mt-pane="modules"` 直达「设置 · 模块开关」（`mtGotoSettingsPane` 按 `.settings-pane.active` 重试 8 次，不写死延时）；桌面保持原行为 |
| 手机搜索分段把 `library` 写成了「生词」（桌面同一个 tab 叫「文字稿库」），而且文字稿模块关着时两个 chip 仍在：点了桌面会静默退回「全部」，看着像没反应 | chip 文案对齐桌面（文字稿库）；`mtSubtitlesOn()` 为假时只出「全部/节目/单集」三个 chip，paint 时当前 tab 不在 chip 里就回落 all |
| 交互门禁「组间」会互相污染：新加的 me 组最后停在 `#/search`（`body.mt-search-mode` + 搜索页整屏），紧跟的 skin 组去点播放器「收起 / …」全被 `#app` 挡住，7 条假红 | 每组收尾 `location.hash='#/home'` + 关掉 `dialog[open]`；看到「elementFromPoint 命中 #app」先怀疑上一组没复位，别去改播放器 |
| 手机端 `.online-detail*` 一条样式都没有（基础层只有桌面 hero）：外站榜单卡点开「节目详情」后封面约 700px 撑满、标题贴左缘被切、正文无左右内边距 | `player-mobile.css` 补 `html[data-ui="mobile"] .online-detail { padding: 2px 20px 6px }`，hero 改横向：封面 `flex:0 0 96px` 96×96、标题在右、简介 `max-height:30vh` 可滚；封面上的首字母 `span` 在桌面是 `z-index:0` 压在 `img` 之上，手机端给 `img` 补 `z-index:1` |
| 队列行左滑「移除」点掉后行还在：红块用 desktop 的 `data-remove-queue`，那条路只 `app.queue.splice` + `saveQueue` + `renderQueue()`（桌面 `#queueList`），手机 `#mtQueueBody` 纹丝不动——数据少了、列表还是原样，看着像「没删掉」 | `mtQueueSwipeBind` 里自己接 capture click：`#mtQueueBody .mt-swipe-act` 命中就 `preventDefault + stopPropagation`，splice → `saveQueue` → `renderQueue` → `paintQueueMobile()`；只靠 desktop 那条路必然 rows 不变 |
| 给队列行套 `.mp-swipe`（左滑要用 `overflow:hidden` 夹住红块）会顺手拆掉拖动重排：`mtBindQueueDrag` 原用 `row.parentElement` 当容器，套壳后每层只有一个行、永远排不动；若改回 `#mtQueueBody` + `querySelectorAll('.mp-swipe')`，单集章节页那种没有壳的 `.mp-qrow` 会 `insertBefore` 抛 `NotFoundError`（门禁「运行期没有未捕获异常」红） | 拖动容器取 `row.parentElement`（必须是 `.mp-swipe`），移动的节点也是这层壳，`cells()` 用 `host.children` 过滤 `.mp-swipe`；没有壳的 `.mp-qrow` 直接不参与，别用跨页 `querySelectorAll` |
| 队列左滑门禁放在 qdrag 组末尾，测完停在 `#/queue`，紧跟的 skin 组 `hashForce(playerHash)` 打不开播放器、7 条假红 | 借播放器队列测的左滑，收尾要 `hashForce(playerHash)` 回到原处（和后组的前提一致），别留在队列页 |
| 队列左滑在浏览器门禁里绿、真机上「怎么滑都不动」：WebView 把横向手势判成列表滚动，先发 `pointercancel` 把指针收走，`pointerup` 压根不来（adb 真手势 trace = down → move → cancel → touchend） | `.mp-swipe .mp-qrow` 必须 `touch-action: pan-y`（横向自己收、竖向留给滚动）；拖动排序手柄本来就 `touch-action:none`。判断「手势没反应」先打 trace 看有没有 `pointerup`，别先怀疑阈值 |
| 空态文案指了界面上不存在的按钮：队列页写「在播客或单集页点「＋ 队列」」，可单集页 chip 叫「加入队列」、播客行内叫「队列」；下载页写「点「⤓ 整集下载」」，实际叫「下载」 | 写文案前先在壳里搜真实按钮名；`test_mobile_shell_guards.py` 现在把「＋ 队列 / 整集下载」列为禁止串 |
| 电台「添加 ›」调 `radioOpen()`，等于把本页 `innerHTML` 重画一遍：没有添加界面、没有 toast、hash 不变，看着就是死键（原型 `addStation` 是浮层） | 手机端自己开 `mtRadioAddSheet()`（搜索 / 按城市 / 直播流地址 / OPML），真功能仍在 20 层 `radioAddMine` / `radioImportMine`；20 层要相应导出这几个函数给 `lazyFn` 用 |
| 设置页「文字稿与字幕」「AI 接口」点了落在「插件」：`08` 的 `openSettingsPane` 在字幕插件关着时把 `reader/study/models` 静默改落到 `plugins`（桌面合理，因为那边分组基本是空的），手机 pane 里字号/行距/阅读宽度/接口配置全都能用，改道就成了「点它却去了别处」 | 改道加 `document.documentElement.dataset.ui !== 'mobile'` 豁免；手机进分组后由 `mtPanePluginHint` 在顶部挂说明条 + `data-mt-pane="plugins"` 直达出口 |
| `mtGotoSettingsPane` 里无条件 `navigate('settings')`：已经在设置页时 `applyRoute` 会重绘列表、把分组复位成第一组，和要切的组抢同一个 `.settings-pane.active`，最后停在 `pane-play`（「去开启插件」看着完全没反应） | 先看 `mtHashArgs()[0]` 是不是 `settings`，是就直接切；`routeHash()` 是**构造** hash 的函数（`routeHash('home')`），不是读当前路由，别拿它判路由 |
| 设置「‹ 返回设置列表」只有文字那么宽（`inline-flex`），真机点条带右侧空白命中 `.settings-backbar` 容器、`closest('[data-settings-back]')` 为 null 直接 return —— 返回键像坏的，连带「返回后点别的行」也点不动 | `bar.onclick = () => setSettingsMode(page, '')` 整条可点 + 按钮 `width:100%`；探针要按条带右侧空白（`fx≈0.88`）点，别只点文字 |
| 用 Edge headless 常驻走查时改了 `src/player-js/*.js` 却「改了没生效」：`python -m http.server` 不发 `Cache-Control`，Chrome 会启发式缓存子模块，`Page.navigate` 加 query 只换文档、不换模块 | CDP 先 `Network.enable` + `Network.setCacheDisabled({cacheDisabled:true})` 再导航；长跑几十分钟的 headless 会整页卡死（`Runtime.evaluate` 超时、`elementFromPoint` 全落 `#app`），换了代码还复现就先重启 Edge 再判断 |
| 手机上「文案指向不存在的按钮」还有一类：骨架 `base.html` 的 `.page-head .subtitle`（如书签页「播放器里点 ☆ 收藏当前句」，桌面播放器 rail 上确有那颗 ☆）——`html[data-ui="mobile"]` 下整个 `.page-head` 是 `display:none`（设备实测 0×0），手机用户根本看不到它。为它写手机分支等于改死代码 | 手机端能看见的只有 21 自己画的那层（`mt-home-body` / `mp-empty` / `‹ 标题`）。审文案先确认这句在手机上到底渲不渲染，再用 `elementFromPoint` 或 `innerText` 验一次 |
| 阅读页「生词」空态写「在文字稿里**点**任意单词，可以查词」：短按词 span 其实是 `host.seekTo(w.s)` 跳时间，查词是长按 560ms（`view.js` 的 `press` 定时器），而且 `lookupWord` 第一行 `if (!studyPluginOn()) return` —— study 插件关着时长按什么都不发生 | 文案改「长按任意单词」；study 关时该 tab 给「去开启插件」出口（`data-mt-pane="plugins"`），点它要先 `mtSetReaderMode(false)` 收起阅读层再跳，否则设置页被阅读层盖着 |
| 手机阅读页没有「收藏当前句」入口：桌面那条 `<button data-rail-action="bookmark">☆ 收藏当前句</button>` 在手机被 CSS 整块藏掉，而书签页/文字稿库/生词空态一直写着「点 ☆ 收藏当前句」——书签只能看不能加 | 入口补在阅读页「⋯」更多面板（`mtRdCueInfo` 优先读 `#transcript .cue` 的 `.stamp`/`span[lang=en]`，取不到才退回 `state.cues`；两份句表不是一回事）；写库走 05 的 `BOOKMARK_KEY`，id = `slug|ep|t` |
| 阅读页面板空态（笔记/书签/生词/章节）贴着 chips 条只有 6px 上间距（`.mp-note { padding: 6px 20px 0 }`），左边 20px 又和列表项的 18px 对不上 | `html[data-ui="mobile"] .mt-rd-panel > .mp-note { padding: 14px 18px 0; line-height:1.7 }`，与 `.mt-rd-list` 同左缘 |
| 书签卡 / 历史行是 `data-resume`，桌面那条委托只 `playEpisode()`（面板在侧栏里）；手机没有侧栏，点完 hash 不变、屏幕上什么都不动 —— 看着就是死键（2026-12-06 全站点击扫描发现） | `16-mobile-gestures` 的手机点击层必须同时接 `'[data-play-episode],[data-resume]'`，600ms 后进 `#/player/...`；`EntryPointGoesSomewhereTests` 钉住 |
| 「我的 · 历史」读 `app.played`（听完标记集合），历史页列的是 `progress`：真实设备上出现「历史 0」而历史页 4 条，用户点进去只会以为丢了数据 | 两个数字必须同源：`putCount('meHistoryCount', listened)`（`readAllProgress()` 条数），别再用 `Object.keys(app.played)` |
| 书签页在字幕插件关着时一律显示「启用文字稿模块」空态——可「我的」角标写着「书签 1」，点进去像数据丢了（书签数据其实还在） | `paintBookmarksMobile` 先判 `items.length` 再判 `mtSubtitlesOn()`：有数据就列卡，只有真·空态才提示开启模块 |
| 交互门禁里种 `myt-progress` / `myt-bookmarks` 后直接 `Page.reload`，种子会被 `beforeunload` 的 `saveProgress()` 用内存里的旧记录整份覆盖（`--only=me` 单跑绿、全量跑到这里时前一组还在播就红） | 先 `location.hash='#/home'` + reload 让内存与磁盘都空下来，再种、再 reload；progress 的键必须是 `key:epId`（冒号），写成 `key|ep` 会被 store 的 normalize 丢掉 |

| `#/listening`（收听模式）在手机上根本没画：`applyRoute` 的手机分发里没有 `listening` 分支，页面上摆的是桌面四张 `.card`（门禁量全是 0×0 却仍占着文档流，用户看到的是缩在角落的桌面卡） | 手机版自己画：`paintListeningMobile` 出四张 `.mp-mode`，`applyRoute` 在 `page === 'stats'` 之后补 `listening` 分支；收桌面卡靠 `#page-listening.mt-native > .card{display:none}` |
| 照原型 `modes()` 抄模式卡，一半 knob 这版 App 没有（屏幕常亮 / 蓝牙键映射 / 封面动效）；再给「当前模式」新存一个键，老用户升级就要迁移一遍 | 卡片只打包真实存在的三项（`app.appearance` / `app.cont` / 睡眠），高亮由 `mtListenModeNow()` **反推**，三项对不上任何一张就全灭并说明「现在这组设置不对应任何一种模式」；`ListeningModeMobileTests` 钉住「不许出现那三个 knob」「不许新增 `myt-listen*` 键」 |
| `body.car-mode`（简洁驾驶）在桌面只改 `.reader` / `.dock`，手机播放器是 `.mt-pc-*` 另一套结构：界面里写着「封面和芯片收起、播放键加大」，手机上一点变化都没有 | `player-mobile.css` 单独一段 `html[data-ui="mobile"] body.car-mode`：封面缩到 96（236 → 96，圆角 14，阴影收掉）**不能 `display:none`**、芯片 `display:none`、标题 24、播放键 84、按钮 56、轨 6px；`seek{margin-top:auto}` + `ctl{margin-top:30px;margin-bottom:auto}` 让进度条+控件组在剩余空间里居中 |
| 简洁驾驶把封面整块 `display:none`：用户打开播放器只看到标题，当场问「怎么把正在播放的封面搞没了」——像坏页，开车时也认不出是哪一集 | 封面只缩不删（96×96，圆角 14，`span` 字号 32）；门禁断言 `84 ≤ art ≤ 110` 且 `chips === 0` 且 `play ≥ 80`，守卫 `test_car_mode_reaches_the_mobile_player` 禁止 `body.car-mode .mt-pc-artbox { display: none` |
| 验收脚本直接 `localStorage.setItem('myt-appearance','car')` 验证「通勤」后没收尾，用户下次打开每一集都是简洁驾驶、封面像被删了（真实发生） | 一次性的探针脚本也要**先备份再还原** `myt-appearance` / `myt-continue` / `myt-sleep`（门禁 listen 组已有 seededKeys）；收尾断言回落到 `default` 且 `art === 236`，别把用户状态当测试废料 |
| 手机没有 hover：全站按钮/卡片按下去毫无回应，点完才知道点没点上 | 第 48 节统一 `:active`：普通按钮 `scale(.96)` + 透明度 .84；铺满整行的行（`.mp-lrow/.settings-row/…`）只压底色不缩放（整列缩放会跳）；大圆钮（播放键/主按钮）只压暗不缩；div 承载点击的卡用 `:active` + `scale(.975)`；`prefers-reduced-motion` 全部退化；**别给按钮加 `will-change: transform`**（每个按钮一层合成层） |
| 播放列表空态写着「在单集页点「＋ 列表」」——那是桌面单集页的 `.btn.ghost`，手机单集页 chips 只有 加入队列/下载/收藏/分享 | 手机单集页补一颗「加入列表」（`data-list-episode` → 10 层 `addToPlaylistDialog`，手机上就是底部浮层），空态文案改成真按钮名；守卫禁止「＋ 列表」再出现 |
| 笔记页右上「+」把桌面 `#noteForm` 顶上来（`mt-note-open`）：实测标题输入框 `top=-144`、关联节目和正文全在视口外，只剩一块空字段和「保存笔记」——「记一句」根本写不了 | 手机自己画 `#mtNoteSheet`（`.mt-note-panel`：标题/内容/关联节目/取消/保存，挂在 body 上），并把关联节目**默认选成当前这一集**，否则「会自动关联节目」这句是假的（原来 select 停在「不关联节目」，存下来的 `show` 是空串） |
| 首次启动说明写「选中句子做笔记」：手机逐字稿 `.word/.cue` 是 `user-select:none`（长按留给查词），选中这条路在手机上是关掉的 | 文案改成「在「笔记」页记下没懂的地方」，并写明「手机上逐字稿不做文本选中（长按留给查词）」 |
| `paintListeningMobile` 收尾调 `mtListenTick()`、tick 又调回 `paint` → `Maximum call stack size exceeded`，点一下整页不响应、toast 也是空的 | paint 只 `mtListenSchedule()` 排定时器；tick 只改 `#mtSleepHint` 文字与 chip 选中态，到点（`remainMin<=0`）才延迟 1.5s 整体重画（Arc 会在 1 秒内清 `sleepUntil`） |
| 手机点播放列表会让 WebView 卡死：`playPlaylist` 里 `window.confirm(...)` 在 WebView 弹系统白底框并阻塞渲染线程，headless 走查脚本、CSP 无关的 CDP `/json/version` 都拿不到 | `playPlaylist(id, skipConfirm)` 加可选第二参（桌面不带 → 行为文案不变），手机走 `data-mtplplay` 自己传 `true`，「已替换原来的 N 集队列」改成 toast 事后告知；`AudioElementGuardTests` 之外由 `ListeningModeMobileTests` 钉住 |
| 用 `Input.dispatchTouchEvent` 在 CDP 里按按钮，量 `:active` 样式永远是原值：touch 事件不会点亮 CSS `:active` | 门禁量按压态要用 `Input.dispatchMouseEvent`（mousePressed → 量 `getComputedStyle().transform/opacity` → mouseReleased → 再量一次），touch 只能验「点了有没有反应」 |
| 发现页没有真榜单数据时页签写「本站 · 按集数」摆 8 张本地卡，点开浮层却只有「这个榜单还没有数据 + 重试」，像列表被清空 | 回落名单抽 `mtLocalChartTop()`，卡片（`mtLocalChartCards`）与浮层行（`mtLocalChartRows`）共用；浮层 `chart.error` 与 `!chart.rows.length` 两个分支都在提示后补「下面是本站按集数排的前八档」+ 8 行 |
| 想「清历史压体积」：`.git` 1.9GB，`git gc --prune=now` 跑完只降 60MB，45109 个不可达对象原样躺着——它们全在带 `.promisor` 标记的 pack 里，git 故意不删（本地缺 10510 个可达 blob，可达性判断不可信，删错就再也拿不回）。**更糟的是诊断命令本身会弄脏仓库**：`git fsck --unreachable` / `git cat-file --batch-all-objects` 会触发 promisor 懒加载，一次从 GitHub 拉回几千个对象，在 `pack/` 里落下 **1024 个碎片 pack**，仓库反而从 1295 涨到 1367MB | 别在 `--filter=blob:none` 的 partial clone 上追求「重写历史瘦身」，上限就是那几十 MB；真要清必须 `git fetch --refetch` 转完整 clone（代价：以后每次 clone 都拉全量 blob，与「不拉 data blob」的设计冲突，换机器前先想清楚）。诊断前后各跑一次 `git gc` 合并碎片；`pwsh -File scripts/check_repo_health.ps1` 会报碎片 pack 数与死 pack |

## 改动完成后

1. 跑完 `tests/` 全部文件，确认 `OK`；
2. 跑 `python scripts/check_layers.py` 与 `python scripts/check_arch.py`；
3. **动了选择器结构（不只是数值）的，必须跑 `node scripts/check_ui.mjs --launch --diff`**；
   新增/改动状态样式，`node scripts/check_theme_specificity.mjs` 必须为 0；
4. **动了 `21-mobile-shell.js` / `22-mobile-motion.js` / `player-mobile.css` 的，必须跑
   `node scripts/check_mobile_ui.mjs`（动效改动加 `--only=motion`）
   与 `python tests/test_mobile_shell_guards.py`**——出图好看不代表按钮能点；
   只动主题令牌 / 生成封面 / 电台的，至少单跑 `--only=skin` 或 `--only=radio`；
   只动迷你条封面 / 强调色 / 搜索框命名 / 触控命中区的，单跑 `--only=ux`；
5. 如果动了 workflow，`yaml.safe_load` 通过；
6. 涉及 Data 格式（JSON / sidecar / state / progress）的改动，必须同时更新 `docs/handover.md`；
7. 新增平台能力或改动存储结构，同步更新 `docs/handover.md`；
8. 不自行 push；等用户确认。
| 目录被打 `(NW)` 完整性标签（本机 `D:\tmp`、`~\.cargo\registry\src\<mirror>\tauri-plugin-*` 都中过）后，**任何**进程写它都是 `Access denied / os error 5`：cargo 写指纹、python `shutil.copyfile`、PowerShell `WriteAllText`、连 `Remove-Item` 一起被拒；`icacls /reset` 不管用（那清的是 DACL），`icacls <dir>` 里能看到 `Mandatory Label\Medium Mandatory Level:(OI)(CI)(NW)` | 用 `icacls <dir> /setintegritylevel (OI)(CI)Medium /T /C` 逐目录解（实测解完立刻可写）；解之前别怀疑代码 |
| 用户名带中文时，把 `CARGO_TARGET_DIR` 指到 `C:\Users\游梦\...`（哪怕只是 `%TEMP%`）会让 `ld.lld` 拿到乱码路径：`cannot find version script C:\\Users\\\xd3\xce\xc3\xce\\...`、`cannot open ...rcgu.o: unspecified system_category error`，整条编译全绿、只差链接，看着像代码错 | target 一律放**纯 ASCII**路径（`D:\tmp\...`）；已出这个错就把 target 挪走重编 |
| `build_android.ps1` 无条件调 `patch_android.py`，后者无条件 `shutil.copyfile` 到 `gen/android`：内容早就一致（`--check` 退出 0）也照样写，碰上低完整性标签就 `PermissionError 13`，构建挂在复制上 | 脚本已改成先 `patch_android.py --check`，0 就跳过写入；手动出包同理 |
| 安卓 WebView 的 `:focus-visible` 判定和桌面不同：文本输入一获得焦点就命中、关闭浮层时脚本 `.focus()` 还原焦点也可能命中 → 手指点过的搜索框 / 按钮外留一圈 2px 白描边（用户描述成「焦点框有一个大白框」），而安卓应用本来就不画焦点框 | 手机壳用 `<html data-mt-kbd="1">` 记录「最近一次输入是键盘导航」（21 层 `mtBindFocusModality`，只认 Tab / 方向键 / Home / End / PageUp / PageDown / Escape，不认字符键；pointerdown / touchstart 立刻摘掉），`player-mobile.css` 第 54 节在它缺席时 `outline: none`；主题焦点环不许 `!important`（`test_mobile_shell_guards` 有守卫），`check_mobile_ui --only=focus` 钉住「键盘有环 / 触摸无环」 |
| 想用 `check_mobile_ui --device=<serial>` 量用户手机上的计算样式：**release 包的 WebView 不开 devtools**（`/proc/net/unix` 无 `webview_devtools_remote_*`，包也没有 `DEBUGGABLE`），`adb forward` 建得起来但 `/json/list` 永远连不上；装 debug 包又因签名不同必须先卸载、会清掉用户 4 个订阅与收听记录 | release 包真机验收只用「截图 + 物理按键」：`input tap` 打手指、`input keyevent 61` 打 Tab，`screencap` 取图后按近白像素计数判描边（2026-12-13 焦点环：3429 → 195）；要跑 CDP 断言就上模拟器或另装 debug 包 |
| 底栏展开后收不回 / 又不能放下箭头收起钮：主题第 20 节 `[data-dock="tabs"] > .mt-ib { display:none }` 把两枚圆钮一起藏掉，只剩「再点当前标签」，可首页那一格本来就高亮、点下去是 `#/home → #/library`（用户原话「展开后不能收回」）；补一颗下箭头又被否掉（原型没有这颗钮） | 展开态两枚圆钮都收起，收回靠 **5 秒闲置自动收起**：`syncDock()` 在 `tabs` 态调 `armDockIdle()`，点底栏 / 导航 / 关菜单都重新计时，菜单开着不收；`check_mobile_ui --only=dockpill` 钉「5 秒后自动 compact」与「3 秒内操作会顺延」 |
| 长按底栏没反应：宿主骨架 `#dockPill` 没有 `data-dockkey`（原型有），展开态三格也没带；`bindDock` 的 `closest('[data-dockkey]')` 永远命不中，等于整屏没有长按入口 | `ensureDock()` 补 `data-dockkey="pill"` + `aria-haspopup`；`ctTabsHTML()` 三格各补（播客→library / 电台→radio / 搜索→search）；`bindDock()` 加 capture `contextmenu` 兜底（安卓长按先发 contextmenu / 随后 pointercancel）；`CoverTintDockContractTests` 拦回退 |
| 顶栏两枚圆钮贴在一起（`.mt-tb-actions` 计算 `gap: normal`，38+38 中间 0px），用户描述成「右上角两个按钮太近了」 | 基础 `player-mobile.css` 的 `html[data-ui="mobile"] .mt-tb-actions` 补 `gap: 8px`（原型 `.hdr-acts`）；门禁量 `getComputedStyle(acts).gap` 与两钮 rect 间距 |
| 真机/门禁「展开后能收起、长按有菜单」这类**模态双向**交互：只断言「点开生效」会漏掉「怎么退出」，元素在 JS 里存在 ≠ 手指够得着（`display:none`、0×0 的按钮照样能 `.click()`）；退出路径也不一定是按钮，可能是闲置计时 | 每个模态变化都补一条回程断言（可见按钮或 5 秒闲置自动收起）+ 量 `display` / `rect`；三格菜单要逐格长按验证，别只验胶囊；先跑 `node scripts/check_mobile_ui.mjs --only=dockpill` |
| 长按底栏胶囊弹菜单时，菜单上面又叠一条「复制 / 全选 / 网页搜索 / 分享」原生选择条（封面下还有两个选择手柄）：WebView 的手势先把标题当文本选中了，`contextmenu` 的 `preventDefault()` 管不到原生 action mode（它不是 DOM 菜单） | 底栏基础规则写 `-webkit-user-select: none; user-select: none; -webkit-touch-callout: none`（`themes/cover-tint.css` 第 20 节）；`CoverTintDockContractTests.test_dock_text_is_not_selectable` 拦回退。判断「原生菜单冒出来」先看它是不是选择条，别只盯着自己的浮层 |
| 浮层「点了菜单外就收起、吞掉点击」写成 `stopPropagation()` 之后，点页面卡片照样跳页、点顶栏视图钮照样换视图：`stopPropagation` 只挡**别的节点**，21 / 23 / 16 的点击委托都挂在 `document` 上，同一个节点上的监听器全部继续执行 | 吞点击用 `event.stopImmediatePropagation()` + `preventDefault()`；`check_mobile_ui` 的「菜单外点击只收菜单，不顺手改视图」用顶栏视图钮当靶子（门禁环境播客库是空态，没有卡片可点） |
| 分享抽屉在「没有当前单集」时抛 `TypeError: Cannot read properties of undefined (reading 'id')`：`mtShareContext` 写的是 `const cur = mtPcCurrent() \|\| {}; if (!cur) return null;`，`\|\| {}` 让空值检查永远不成立 | 保持 `const cur = mtPcCurrent(); if (!cur) return null;`，由 `mtShareSheet` 给「还没有可分享的内容」toast。所有「取不到就 `\|\| {}`」的守卫都要回头看一眼：它把 null 变成真值了 |
| 主题浮层按返回键：整页退了、浮层还挂在 body 上（实测分享抽屉 `#/player/…` → `#/home`，`.mt-sht` 仍在）。17 的 `OVERLAY_IDS` 只有宿主那批（sheet / drawer / details / 章节 / 词卡…），21 自己画的分享 / 睡眠 / 榜单 / 台详情 / 直播 / 笔记 / 添加电台一个都不在表里 | `closeTopOverlay()` 在宿主 id 之前先调 `lazyFn('21-mobile-shell','mtCloseTopSheet')`，21 按原型顺序（底栏菜单 → 抽屉 → 笔记 → 添加电台 → 直播 → 台详情 → 榜单 → 睡眠）一次收一层；Esc 也走同一条 `closeTopOverlay()`。新增浮层要同步登记，`MobileShellOverlayBackTests` 拦回退 |
| 手机上退订（发现页榜单卡「已订阅」）弹 `window.confirm`：WebView 的系统确认框阻塞渲染线程（与播放列表 `playPlaylist` 同坑），而原型是点一下立刻切换 + 撤销 toast | 10 层按 `document.documentElement.dataset.ui !== 'mobile'` 分流：手机直接退订 + 「已取消订阅…撤销」toast，桌面保留确认；`test_sub_toggle_skips_confirm_on_mobile` 拦回退 |
| 想「把全站死键扫一遍」：只读代码找不出「画了但没人接」的控件；逐路由真触摸又容易误报（已选中的 chip、置灰的键、拖动排序手柄、无限墙里点中心命不中的格子） | 探针 `.tmp-audit/deadkey-sweep.mjs`：19 条路由 × 12 项签名（hash / body class / dataset / 可见浮层 / toast / scroll / DOM 长度 / 选中态 / audio 状态…），点前 `scrollIntoView`，跳过 `disabled` / `aria-disabled` / `.mp-qdrag` / 已选中 chip；墙格改用元素自己的 `click()`；种子必须 `JSON.stringify` 后 `Page.reload`（同一 URL 只换 hash 是 same-document 导航，内存里的 `app.subs` 不刷新） |
| 事件委托的「已绑定」标记写成 `document.body.dataset.mtRadioRetry = '1'`：落成 `<body data-mt-radio-retry="1">`，和判断目标的 `closest('[data-mt-radio-retry]')` 撞名——**任何点击都命中 body**，捕获阶段 `stopPropagation` 把整站的点击掐死。表现是「按钮 `elementFromPoint` 命中、捕获日志到了 document、冒泡委托一个不跑、hash 不动」，`--only=空态` 单跑还绿（绑定标记没落），全量跑到这一组才红 | 绑定标记一律加 `-bound` 后缀（`mtRadioRetryBound`）；`test_mobile_shell_guards.py::test_body_bound_markers_do_not_collide_with_selectors` 静态拦「body 上的 dataset 名与任何 `'[data-…]'` 选择器同名」 |
| 门禁里量「零订阅首页」量到的是**新手三步卡**而不是订阅空态：首次启动 `myt-onboard-done` 没置 1 时首页画 onboard 卡（`renderHomeOnboard`），空态 hero 根本不在 DOM；单跑时 profile 里残留了上次的「不再提示」，全量换新 profile 就红 | 种空数据时一并 `myt-onboard-done=1` / `myt-onboard-tour=0`（收尾按原值还原），把「已过引导的零订阅」当测试前提写进脚本 |
| 断言「重试有反馈」只读一次 toast：toast 会被同屏其他提示挤掉 / 进场晚几十毫秒，`--only` 单跑过、全量偶发空串；而且「错误条还在」并不能证明重试真的重拉了（它可能一直没消失） | 用「桩里数请求次数」证明重试真的又发了一次目录请求（`window.__mtRadioFetches` 前后对比），toast 用 3s 轮询而不是固定 500ms；两条断言分开报 |
| `myt-subs` 被手改/同步覆盖成对象（`{"smartless":true}`）时启动直接断在 `(readJSON(...) \|\| []).map is not a function`，整页退回空态、用户以为订阅全丢；里面留一条查不到的订阅（`[{"key":"no-such-show"}]`）则会在封面墙上铺出 **305 张无主空封面**（大字「10」/NS），顶栏还写「1 个订阅」 | `06` 的 `loadLocalState` 先 `asArr(readJSON(SUBS_KEY, []))`；`builtin` 以目录为权威（`!!builtin`，目录里没有但还有 feed 的降级成站外）；目录就绪后剔掉「查不到节目、又没有 feed」的记录并 `saveSubs()` 落盘（不落盘下次启动又算一遍、计数与列表不同源）。老记录只有 `feedUrl` 没有 `key` 时按 feed 用 `extSlug()` 补 key——别在 15-store 按 key 删，`store-migrations.test.mjs` 钉着「迁移只删非对象条目」 |
| 15-store 的 `normalize` 返回 `null` 的语义是「这个值判不了，保留原样」，**不是**「清空」：`myt-progress` 被写成数组 `[{t:30},2]` 时 normalize 返回 null，于是历史页按 0/1/2 当节目键，画出一行标题 `undefined`、「听到 00:00」的死条目；统计榜还会把 `smartless:ep1` 这种内部键当节目名印出来 | 想清空就返回 `{}`（`myt-progress` v3 已改）；再在渲染侧兜一层（`progressAll()` 挡数组、历史页只画对象且 `t/d` 有值、统计按 `key.split(':')[0]` 查显示名），因为迁移只覆盖启动那一次 |
| 本地文件记录有 `id` 不等于有可播放源：`localPath`/`url` 都丢了（文件被移走、老版本字段不同）时 `selectEpisode` 拿不到 `audioUrl` 就不设 `src`，**不会**触发 audio 的 `error` 事件，播放页停在 00:00，一句提示都没有——用户描述成「点了没反应」 | `05` 的 `playTarget` 对 `show.local` 再查一次离线副本（`app.offline.get(offlineKeyOf(...))`），都没有就返回 `local-removed`；`16` 的手机点击层先查 `playTarget`，`ok===false` 就不再推进播放页（10 层委托已给 toast），别让用户进去再被弹回来 |
| 门禁断言空态时固定写 `.mt-home-body`：`#/history`、`#/inbox`、`#/library` 的空态在各自宿主里，`hero:false` 看起来像「空态没画」，其实是选择器找错页 | 断言函数按宿主选择器传参（`badEmpty('#mtHistoryBody')`），一个用例只看自己那页 |
| 全量跑到 `empty` 组时「电台重试有反馈」偶发红：`fetchesBefore===fetchesAfter`、toast 空，可上一句「重试可命中」刚绿；单跑 `--only=radioerr` 必绿。电台错误态是墙态，重绘/挂墙就在那几毫秒，`Input.dispatchTouchEvent` 合成的那一下偶尔落在换节点的瞬间，浏览器不再合成 `click`——handler 根本没被调用 | 门禁别放宽断言，加取证：桩里挂捕获监听记 `window.__mtClicks`（`{retry,tag,cls}`），先点一次，900ms 无 toast 再补点一次（3s 轮询）。第二次全量 `clicks=[{retry:true,tag:'BUTTON'}]`、`fetches 2→4` 一次通过；若 `clicks` 记到按钮却仍无 toast，才是 handler 没跑，按真 bug 查 |
| 提示条（toast）三处一起坏：`showToast(text,'warn')` 全仓 43 处把语义类型当毫秒数（旧代码 `typeof ms !== 'number'` 直接吞掉）→ `.toast.err/.warn` 从没生效；手机端整份 `player.css` 是 disabled 的，`.toast-text/.toast-act` 一条样式都没有（「撤销」是 26×18 裸文字、换到第二行），而容器 `.toast{pointer-events:none}`（盖住播放页芯片时要能穿透）又被子按钮继承 → 退订后的「撤销」合成触摸 0 次回调；`left:50% + translate(-50%)` 把收缩宽度卡在半屏（375 宽下长文案正文 187.5px、挤成三行窄胶囊，999 圆角变豆形） | `showToast(text, typeOrMs, action)` 字符串按 `TOAST_MS`（4000/6500/8000）当语义色、数字当毫秒；空文案且无动作直接 return；换行补 `multi`（18px + 左对齐）；手机 `.toast` 改 `left/right:20px + width:fit-content + margin:0 auto + bottom:calc(var(--nav-h)+var(--safe-b)+16px)`；`.toast-act{pointer-events:auto;min-height:30px}` + `::before` 扩命中区；`.toast.on` 覆盖 `visibility 0s`（旧写法进场 120ms 还 hidden）。门禁 `check_mobile_ui --only=toast` + `ToastPresentationTests` |
| 手机端迷你条无图封面白字压灰底只有 1.14:1：`syncMini` 只写 `img + span`，底色留 `.mini-cover{background:var(--surface-3)}`；列表封面用 `coverGrad` 渐变但迷你条没有。强调色 `--accent:#d9442b` 白字 4.36 / 压 `--bg` 4.18；`.mp-qclear/.mp-qnow-kicker/.mp-podmore/.mp-epbadges/.mp-link/.mp-fav-star` 硬编码 `#D9442B` 同为 4.18；`COVER_GRADS[5]` 亮端 `#9a8240` 白字 3.72 | `syncMini` 无图时 `miniCover.setAttribute('style', coverGrad(show.key||slug||name||title))`、有图清内联；`.mini-cover` 兜底深色渐变；根令牌 `--accent/--primary:#cf3c24`（白字 4.86 / 浅底 4.65），实心钮用 `var(--accent)` + `var(--on-primary)`，强调文字统一 `var(--accent-ink)`（6.62）；`COVER_GRADS[5]` 亮端改 `#7d6832`；门禁 `check_mobile_ui --only=ux` + `UxQualityGuardTests` |
| 四搜索框（`mtDiscQ/mtLibQ/mtSearchQ/mtSetQ`）只有 placeholder 没有 `aria-label`；`.mp-newchip` 26.7×23.3、`.ms-back` 36×44、`.ms-cancel` 30×39.3、`.st-day` 36.7×119、`.mp-live-btn` 36 高，均没进第 50 节命中区补丁 | 四个 input 补同文 `aria-label`；五个选择器并入 50 节 `:is(...)` 位置规则与 `::after` 44×44 补丁（视觉尺寸不动）；`ux` 组用 `::after` computed + `elementFromPoint` 在视觉外 2px 处验命中 |
| cover-tint 展开态底栏（胶囊 + 三格）比收起态高 58px：实测收起 743–812、展开 677–812，而 `#toast` 在 `#shellMount` 下、和 `#app` 平级，`#mtCtDock` 在 `#app` 里——`footer.dock ~ .toast` 选不中展开态，toast 691–730 正好压在胶囊 677–746 上 | `23-cover-tint.js` 的 `syncDock()` 把模式写到 `<html data-ct-dock>`（`teardownDock` 摘掉），`themes/cover-tint.css` 用 `html[data-theme][data-ui="mobile"][data-ct-dock="tabs"] .toast { bottom: calc(var(--nav-h) + var(--safe-b) + 80px) }`；实测 toast 627.2–666、胶囊 677 上方 11px |
| 暗色主题下手机端三级文字（说明行 / 时长 / 章节号 / 设置页右值）整片只有 3.2–3.9:1，`--variant` 计算值是基线灰 `rgb(111,108,103)`：`13-theme.js` 的 `mobileTokenBridge()` 只桥 `--bg/--ink/--muted/--accent/--line`，**没映射 `--variant`**，而包自己的 `--dim/--meta` 在手机上根本不注入（桌面 CSS 不进手机） | 桥里按「bg + 桥出的一/二/三级面里最差的那层」算对比度，不达标就往 `--ink` 二分混：`--on-surface-variant` 5.4、`--variant` 4.8、`--accent-ink` 4.8（来源 `--variant → --dim → --muted`）。解析不出来的 `var(--m3-xxx)` 返回 null 交给包，别硬算。门禁 `check_mobile_ui --only=themes` 逐主题断言令牌五对 ≥4.5 |
| 底栏未读角标白字压浅强调色看不见：liquid-glass 1.44 / mono-tech 1.18 / folia-poster 3.09，而 news 4.86 看着正常。规则写的是 `color: var(--on-accent, #fff)`，十个包里只有 glass-record 给 `--on-accent` | 实心强调底上的前景一律 `var(--on-primary, var(--on-accent, #fff))`——`--on-primary` 是桥出的「压 accent 的底色」，五套包实测 4.61–21 |
| 暗色主题下手机播放页整页白底白字（标题 1.06:1、skip 1.94:1）：`.mt-pcover { background: #FBFAF7 }` 写死了浅底，主题只换了字色 | 播放页底色写 `var(--bg)`；news 的 `--bg` 本来就是 #fbfaf7，浅色包观感不变；celadon / glass-record 各在自己的手机层里覆写（celadon 用 body.player-open 的深色 M3） |
| celadon 播放页（body 上另起一套深色 M3）标题 1.09、chip 2.8、`--variant` 3.57：自定义属性是在**声明它的元素**上解析的，html 上的 `--on-surface` 早按浅色算完了，body 里只改 `--m3-*` 不会让它重算 | 主题里 M3 角色 → 语义令牌的映射要写全（`--on-surface/--variant/--surface-1..3/--on-primary/--accent-container`），并在 `body.player-open` 同一层再解一遍；`--bg` 已经这么写了两次，其余令牌同理 |
| glass-record 包内手写半透明白字低到 `rgba(255,255,255,0.28)` = 2.35:1（时长分隔点、设置页 chevron、剧集页「⋯」），`--variant 0.44` = 4.31:1 | 文字类半透明白 ≥0.5（0.5 压 #06060a = 5.31）、纯图标 ≥0.4（3.73 ≥ 非文本 3:1）；`ThemeContrastBridgeTests` 拦「又冒出 <0.4 的文字色」。别用 `rg border-color` 式的 `color:` 正则统计，会把 `border-color` 一起吃掉 |
| 想验「换主题后手机端还读不读得清」：截图看不出来，桌面 CSS 的令牌也不代表手机（手机只注入令牌桥 + 包自己的手机层） | `node .tmp-audit/theme-sweep-probe.mjs`（10 主题 × 8 路由，`--scheme=dark` 可切系统深色，输出 `D:/tmp/audit-next/theme-375.json`）；门禁侧 `node scripts/check_mobile_ui.mjs --only=themes`（liquid-glass / glass2 / mono-tech / celadon / glass-record 五套代表性包） |
| 手机壳 10–10.5px 的小字（角标 / 我的宫格计数 / 七日柱星期）在 375 宽下只有 5–6 个像素高；主题包还会自己再覆写一档（glass-record 底栏标签写 10px，把宿主的 11px 压回去） | 手机壳保底 11px（底栏标签 11 = 原型 `design.css` 的 `.nav button`），`ThemeContrastBridgeTests` 会扫所有主题包拦「底栏标签 <11px」；cover-tint 的 9–10px 是原型 `screens.css` 的 `max(9px, 9px*--wz)`，别为了「统一」改掉原型。字号提完跑 `check_mobile_ui --only=themes` 末尾那条「11px 小字不裁切」（两位数角标 + 现造七日柱 + 底栏标签的 `scrollWidth/clientWidth`） |
| 想给某档主题画手机首页，却从页面反查顶栏：`#mtHomeHead` 在 `#page-home` **之外**（骨架里是 `#shellMount` 的兄弟），`#page-home:has(墙)` 永远命不中；而且手机端 `data-theme-pack` 只有 mobileOnly 包才写，rail 包（folia-poster 等）只能认 `dataset.theme === 'ct-pack-…'` | 在 head 元素上打标记（`headEl.dataset.mtPoster`）给 CSS 当入口，换页/换主题都要有 `delete` 分支；判定函数只读 `dataset.theme` + `dataset.ui`，别加 UA/壳判断 |
| 主题浮层里换一个包**不会重新路由**（`setTheme` 只换 dataset、注入 CSS、派发 `myt:theme-change`）：首页标题停在「海报墙」、墙留在别的皮肤上，看着像「换主题只换了一半」 | 手机壳在 `paintHomeMobile` 的一次性绑定里监听 `myt:theme-change`，在 `#/home` 上重画 `paintHomeMobile()` + `paintHomeHead('home')`；`check_mobile_ui --only=poster` 有一条「换主题后墙与报头标记一起摘掉」 |
| 两列网格里给瓦片 `grid-column: span 2`，它落在**第二格**时会顶到下一行，左边留一块空黑（实测 375 宽下第 3 张后右半屏是空的，用户说「墙破了」） | 宽幅只放在行首：按「2 张小卡 + 1 张宽幅 + 3 行小卡」排（`i % 7 === 2`，14 档正好两张、无空洞）；门禁除「宽幅数 / 比例」外还按行量「行宽合计 = 屏宽」 |
| `coverHTML()` 的首字母兜底（`<span>` + `.cover-ring`）在「模糊封面铺底」里也会渲染：375 宽下 hero 左缘露出一截比人还高的白「S」；封面顶边又常是台名/logo，`object-fit: cover` 居中正好把它留在中间，模糊 26px 依然是一团大字 | 铺底层要显式 `display:none` 掉 `> span` 与 `.cover-ring`，并且 `object-position: 50% 100%` + 更大模糊（34px）+ 略放大，只留色彩；门禁量 `heroBgKids` 里 span 的 `display` |
| 瓦片编号是纯白字压任意封面：遇到顶部是白图的宽幅（如浅色海报）编号整个消失；「正在播放」标签用 `display:none → flex` 切换，起播那一刻名字会往上跳 14px | 编号加一层薄暗底（`rgba(6,6,8,.5)` + 4px 圆角），别用 `backdrop-filter`（每格一层合成）；状态标签常驻占位、只切 `visibility`，并让未播放时 `i` 不跑脉冲动画 |
| 门禁里种「继续收听」记录用编出来的 epId（`local-files:fixture-ep` 之类）：`paintHomeMobile` 的 `continuing` 会挨个过 `playTarget()` 核对目录，查不到就整条丢掉——hero 静默不渲染，看起来像「hero 没画」 | 先订阅一档节目、回到通用首页从真实行里抠 `dataset.key/ep` 再种进度，重载后再断言；另外 check 回调是 Node 侧，**不能**在里面写 `document.querySelector`（恒 undefined，断言会永远假红/假绿），要量页面就在 `evalJS` 的返回对象里带回 |
| 海报墙瓦片「有暗纱就该读得清」：旧曲线 52% 才 0.16、78% 才 0.56，双行名首行在 66% 处 α≈0.38，压白封面最坏只有 **2.7:1**（宽幅 22px 名 2.1:1，大字也要求 3:1） | 压字对比度按「最坏纯白封面」反推暗纱：`.mp-pt-tile::after` 用 `0@34% → .28@52% → .58@62% → .78@76%`（66% 处 α≈0.64）；宽幅 `0@28% → .26@46% → .6@60% → .78@76%`。门禁从 computed `backgroundImage` 解析停靠点算 α@66/61.5 ≥0.55 |
| 第三方封面自己就印着大号台名，我们再压 15px/800 标题 → 「台名压台名」（实测 10 张有图封面里 8 张撞车） | 有封面的瓦片（`:not(.is-fallback)`）压字降成界面标签：13px/700 + meta 上方 1px 细线，只补数据（新鲜度/类别）；无封面瓦片走 `.is-fallback` 书封式（藏首字母/同心圆，accent 细线 + 类别小字 + 18px/800 名），别两边都用海报标题 |
| 宽幅 16:9 把 1:1 封面居中裁掉 44% 高度（人脸/封面标题只剩一截）；宽幅名 22px 比 hero 标题 20px 还大；首页「1 个月前更新」重复 8 次、meta 又写「N 集未读」而角标已写 | 宽幅方图 `object-position: 50% 26%`，宽幅名 18px、hero 22px；`mtPosterRecent()` 只给 14 天内更新写具体时间，更老退类别/集数；meta 不碰 unread；编号 01–14 按 `mtPosterLatestAt()` 降序（不再 slug 字母序）。**别写 `catalog.map(mtPosterTileHTML)`**：map 的第三参会把数组当 progByShow 传进去，必须 `(show,i)=>mtPosterTileHTML(show,i,progByShow)` |
| 门禁单跑 `--only=poster` 绿、全量到 poster 组却红：`realEp` 抓到 null，进度没种上（hero 落回上一组留下的 local-files 记录、foot 4 分钟）。上一组可能把主题留在 folia-poster，此时「通用首页」根本是墙，没有 `[data-open-episode]` 行 | 订阅 smartless 后、重新加载抠真实单集前，先 `localStorage.setItem("myt-theme", "ct-pack-liquid-glass")` 钉回普通主题，并把选择器限定 `[data-open-episode][data-key="smartless"][data-ep]`；否则 poster 组依赖的全量状态会污染单跑结论 |
| 海报墙脚注是 14px 圆角灰卡 + 20px「—」，和 0 圆角出血方砖不是一套语汇；瓦片上只有 hero 看得出哪档听到一半 | `.mp-pt-foot` 改细线分栏平铺（`border-top` + 格间 `border-left`、0 圆角、透明底、`var(--mono)` 数字、页边 20px）；0 分钟写「0 分钟」不写「—」；瓦片底边 `.mp-pt-prog` 2px 轨道 + 填充（`mtPosterProgressByShow` 取每档最近一条 `0<t<d`，已听完不标） |
| 海报墙 `.is-fallback` 书封式原来只按 `!show.artwork` 打 class，而真实目录 14 档全有 `artwork`；第一版修法又只监听宿主上的 `error`——`error` 在 document 捕获阶段被 04 层 `coverOnError` 先处理并 `img.remove()`（小图/原图都失败，或 `data-small=0` 直接放弃），21 层随后拿到的 `img` 已脱离 DOM，`closest()` 为 null，CDN 全拦实测只有 6/14 命中，8 格仍是空渐变 | 书封兜底由「04 真正放弃」驱动：`coverOnError` 在 `img.remove()` 前问 `window.__mtCoverGiveUp(img)`，海报瓦片返回 `true` 保留 img、`mtPosterSetFallback(tile,true)` 切 `.is-fallback`（CSS `.is-fallback .mp-pt-art img{display:none}` 藏裂图、露出 `.mp-pt-cat`、台名 18px/800）；`load` 捕获监听负责恢复切回。类别小字始终渲染、CSS 默认 `display:none`；meta 与类别同文时打 `data-mt-meta-dup="1"` 藏掉避免「历史/名/历史」重复。paint 末尾补扫 `img.complete && !img.naturalWidth`。门禁发两次 `error` 才能走完 04 的重试→放弃路径；真离线用 `Network.setBlockedURLs` 拦封面 host（`.tmp-audit/poster-offline.mjs`）验 14/14 |
