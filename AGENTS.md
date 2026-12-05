# AGENTS.md

给在本仓库里工作的 AI/人类协作者的作业说明。数据流与状态文件细节见 [docs/handover.md](docs/handover.md)。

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
# 全部测试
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

# 手机形态的交互门禁：真触摸（Input.dispatchTouchEvent）+ 状态增量断言，95 项。
# 覆盖播放页 9 颗键（播放/暂停/±15·30/进度/速度/睡眠/收藏/分享/下载/章节/队列/译文）、
# 播客库 chip 与视图切换、发现页分类 chip 与搜索框、单集章节 seek、队列拖动重排、
# 统计柱子点开当天明细、设置页 9 行右边缘，以及 31 项动效（路由 push/pop/tab 方向、
# 逐项 stagger、底栏胶囊 FLIP、封面 FLIP、播放器滑入滑出、浮层 Sheet、motion-off）；
# 自带本地 WAV 与种子数据（收尾还原），不依赖模拟器和 data 分支。
# 改 21-mobile-shell.js / 22-mobile-motion.js / player-mobile.css 后必跑。
node scripts/check_mobile_ui.mjs
node scripts/check_mobile_ui.mjs --only=motion        # 只跑动效组
node scripts/check_mobile_ui.mjs --only=rate          # 只跑名字带 rate 的用例
node scripts/check_mobile_ui.mjs --only=disc          # lib / disc / chap / qdrag / stats 都可单跑

# 手机壳静态守卫（12 条）：$('audio')、click('dock*')、芯片画了没接分支、芯片行不能横滑、
# chip/视图切换必须有读取方、章节行不能退回 <div>、统计柱必须是按钮、壳里不碰 Web Notification、
# 左滑删除层不许再长回来（它认的桌面行类手机端一个都不命中）、竖向手势不许再用 pointerup 收尾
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

## 改动完成后

1. 跑完 `tests/` 全部文件，确认 `OK`；
2. 跑 `python scripts/check_layers.py` 与 `python scripts/check_arch.py`；
3. **动了选择器结构（不只是数值）的，必须跑 `node scripts/check_ui.mjs --launch --diff`**；
   新增/改动状态样式，`node scripts/check_theme_specificity.mjs` 必须为 0；
4. **动了 `21-mobile-shell.js` / `22-mobile-motion.js` / `player-mobile.css` 的，必须跑
   `node scripts/check_mobile_ui.mjs`（动效改动加 `--only=motion`）
   与 `python tests/test_mobile_shell_guards.py`**——出图好看不代表按钮能点；
5. 如果动了 workflow，`yaml.safe_load` 通过；
6. 涉及 Data 格式（JSON / sidecar / state / progress）的改动，必须同时更新 `docs/handover.md`；
7. 新增平台能力或改动存储结构，同步更新 `docs/handover.md`；
8. 不自行 push；等用户确认。
