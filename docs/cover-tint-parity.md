# cover-tint 主题 · 原型 ↔ 应用逐屏差异清单

对照对象：`prototypes/cover-tint-2026`（25 个 route + 28 张浮层 + 11 组设置 pane） ↔
应用手机端在 `ct-pack-cover-tint` 主题下的实际渲染。

截图证据：原型 `D:/tmp/ct/proto/<route>.png`，应用 `D:/tmp/ct/app/<route>.png`，
左右对比图 `D:/tmp/ct/cmp-*.png`（9 张，覆盖 18 屏）。

标记：**P0** 用户一眼看出错 / **P1** 明显不符 / **P2** 细节差异 / **KEEP** app 超越原型，保留。

> 1:1 的比对方法（四层探针、错位分类、假红准则）见
> [prototype-1to1-methodology.md](prototype-1to1-methodology.md)。

> 状态（本轮已落地，全部在 `ct-pack-cover-tint` 主题下生效，基线手机壳未改）：
> show 的 bleed / 分享钮 / hero / meta / 卡内 flags / 进度条 / `⋯`、episode 的章节回填与「视频」芯片、
> player 的红点 / 倍速芯片 / 封面幽灵字、stats 的单色条 / 真实时长 / 连续天数 / 12 月年度卡、
> history 的「听到 12:25」、inbox 的「标已读 + × + 绿点」、downloads 的大字容量卡、
> wall 的封面 + 渐变 scrim、settings 的主题显示名与三行更多分组、me 的已听数同源、
> 行右缘从「圆形播放键」改为时长（首页）/ chevron（列表）——都已改完并通过门禁。
>
> 第三批（2026-12-08）又落地：阅读页整屏压回染色深色 + 原型迷你条 / 白胶囊分段、
> 新增 station（电台详情）与 live（直播）两个覆盖层、封面墙顶「标题压格子」与芯片条玻璃底、
> 播放页 `⋯` 从「跳单集页」改成原型六行「更多」抽屉、阅读页 `⋯` 从桌面 8 条动作改成原型
> 「文字稿」抽屉（阅读设置 / 在本集里查找 / 复制全文 / 导出文字稿 / 书签列表 + 收藏当前句）、
> 底栏长按菜单与药丸不再叠、收藏 / 下载行补行尾 × 与「全部删除」。
>
> 仍未动：plugin / video 两屏只能在 Tauri 壳里验（浏览器预览里插件页恒为「插件页面不存在」，
> video 需要 `app.local` 里的真视频文件）；downloaded 行在有真实离线条目时才有像素可看。


---

## 1. 节目页 show

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 缺整屏 bleed 封面底（原型封面平铺 + 顶部渐变压暗，app 是纯深色底） | P0 |
| 2 | 顶栏只有返回，缺右侧分享圆钮 | P1 |
| 3 | hero 封面 64px（原型 96px） | P1 |
| 4 | meta 写「喜剧 · 387 集」（原型 `host · 频率 · 分类`） | P2 |
| 5 | 多出宿主描述文本 + 「展开」（原型没有这段） | P1 |
| 6 | 「有文字稿」单独占一行（原型在 meta 行内） | P2 |
| 7 | 卡片下方横线贯穿全宽（`.mp-epprog` 被拉满，属布局 bug） | P0 |
| 8 | `⋯` 被挤出右边缘、三个点散开 | P0 |
| 9 | 卡片无边框、正在播无高亮、缺「已听完」角标与 EQ 动画 | P1 |

## 2. 单集页 episode

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 副标题只有「SmartLess · 11月12日」，缺时长与「N 章」 | P1 |
| 2 | chips 缺「分享」「视频」，多出「加入列表」 | P1 |
| 3 | 章节区显示空态「这一集没有标注章节」，原型是 6 行章节表 | P0 |
| 4 | 缺「节目说明」段（原型在双语文字稿下方） | P1 |

## 3. 播放页 player

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 进度条左端出现异常红点 | P0 |
| 2 | 右侧剩余时间显示「−」，原型 `−53:46` | P0 |
| 3 | 第一枚芯片文案「速度」，原型显示当前倍速 `1×` | P2 |
| 4 | 上一集图标形状与原型不一致 | P2 |

## 4. 设置 settings

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 「外观」行值显示 `原型`（`data-theme` 内部名），应为「封面染色」这类主题显示名 | P0 |
| 2 | 列表末尾缺「更多分组」三行：模块开关 / 本地模型 / 自动刷新 | P1 |

## 5. 统计 stats

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 「听最多的节目」排行条是彩色的（红/蓝/红/紫），违反 CONTRACT「界面自己不带颜色」 | P0 |
| 2 | 每档时长都写「1 小时」，应为 `mpDur(sec)` 真实时长 | P0 |
| 3 | 「连续天数」写死 0，原型按连续收听日算（7） | P1 |

## 6. 历史 history

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 行副标题「节目 · 45 分钟 · 29%」，原型是「节目 · 听到 12:25」/「已听完」 | P1 |
| 2 | 每一行都显示同一个 29%（百分比取错源） | P0 |

## 7. 收件箱 inbox

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | app 是 chips（全部/未读/有文字稿）+ 日期分组 + 右侧 ▶；原型是「标已读 / 已读」文字按钮 + ×，未读带绿点 | P1 |

## 8. 收藏 / 书签 / 笔记 / 下载

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 收藏：app 多出「全部/节目/单集」chips（原型无 chips） | P2 |
| 2 | 书签卡（薄荷竖条引用卡 `.mp-ncard`）与原型结构一致（造了 2 条 demo 书签比对） | ✅ 已核 |
| 3 | 笔记卡与原型 `noteCards()` 结构一致（引用 + 译文/正文 + 出处），仅底色随封面 tint | ✅ 已核 |
| 4 | 下载汇总卡已换成「大字 0.09 GB + 下载当前单集 + N 集 · M 节目 · 上限」 | ✅ 已改 |
| 5 | 收藏 / 下载行补齐行尾 ×（收藏=取消收藏，下载=删这一个）；下载页补「全部删除 · N 集」 | ✅ 已改 |


## 9. 本地文件 local

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | `#/local-files` 被路由到首页（真实 hash 待查，可能 `#/local`），等于本地文件屏不可达 | P0 |

## 10. 搜索 search

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | chips 少两枚（原型 全部/节目/单集/文字稿/文字稿库），文案需对齐 | P2 |
| 2 | 「最近搜索」区域排版与原型一致，但 demo 无记录只比到空态 | P2 待补 |

## 11. 播客库 library / 封面墙 wall

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | `#/library` 直接进封面墙（`myt-lib-view` 落盘 wall）。原型 wall 与 library 是两屏，行为由视图记忆决定，属设计选择 —— 保留，但需确认默认值 | KEEP |
| 2 | 墙格底部信息块是**实心黑块**，原型是渐变 scrim 压图 | P0 |
| 3 | 墙格角标位置：app 左上，原型右上「集数/时长」 | P2 |

## 12. 首页 home

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 「今日新单集」行右侧是圆形 ▶ 按钮，原型是**时长文字**（54:00） | P0 |
| 2 | 缺「接下来播放 / 本周收听 / 为你推荐」三节 | P1 |
| 3 | 右上宿主搜索 FAB 浮在报头上（原型没有） | P1 |

## 13. 电台 radio

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 台格文字直接压图，缺原型底部渐变 scrim | P1 |
| 2 | 格子高宽比大于原型（更瘦长） | P2 |

## 14. 我的 me

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 副标题「0 集已听」与历史页 4 条不同源（应取 `readAllProgress()` 条数） | P1 |
| 2 | 柱状图只一根有高度（demo 同日数据所致，可接受） | KEEP |

## 15. 收听模式 listening

原型只做壳（说明条 + 回到播客），app 有四张模式卡 + 界面分组 —— **超越原型，保留**。KEEP

## 16. 阅读页 reader / 电台详情 station / 直播 live（第三批补核）

阅读页原先在主题下是「纸面浅色一个世界」（宿主 `body.reader-open` 把令牌重绑成 `#F8F6F1`），
现已整屏压回染色深色（`--ct-tint` + `--ct-t1/t2/t3`），底部换成原型 `.mini-player`
（封面 / 标题 / 节目 / prev·−15″·play·next / 62px 竖向进度列含时间），分段选中改纯白胶囊。

| # | 差异 | 级别 |
| --- | --- | --- |
| 1 | 正文底色是宿主纸面浅色，主题的深色令牌被压过 | P0 → 已修 |
| 2 | 底部是 `.mt-rd-bar`（时间 / 两枚旋转箭头 / 收起），原型是迷你播放器 | P1 → 已修 |
| 3 | 分段选中是灰底白字，原型是白胶囊 + 深字 | P2 → 已修 |
| 4 | 文字稿正文无法比对（demo 没有转写数据，`state.cues` 只有一句 static） | 待真机 |

station / live 两屏 app 原本没有，按原型 `stationScreen()` / `liveScreen()` 新建：

| # | 内容 | 状态 |
| --- | --- | --- |
| 1 | 电台详情：blur 台标底纹 + 返回/收藏 + 250px 圆台标 + 台名/台站信息 4 行 + 两枚按钮 + 同地区其他台 | ✅ 已建 |
| 2 | 直播页：脉冲圆台标（`ctPulse`，reduced-motion 退化）+ 直播·国家 + 已收听时长 + prev/play/next + 其他台 3 行 | ✅ 已建 |
| 3 | 原型「今天节目单」需要 EPG，本地电台目录没有 —— 改用真实台站信息 + 同地区其他台，不编数据 | 设计取舍 |

## 17. 浮层 sheets（第三批：八张逐行对齐后）

先记一条**公共骨架**：原型的抽屉不是 90% 白玻璃，而是 `linear-gradient(rgba(4,8,12,.5) → .66)`
的「玻璃 + 深纱」——白玻璃会让亮封面整个透上来把文字冲掉，量出来对比度只有 1.x。
实测（390×844）：面板 top 560 / h 284 / 圆角 20 / 底部 22；head h 52（padding 6 16 10 20）、
标题 20px/800；字段高 40、圆角 14、内边距 0 13；行 54（padding 11 14）、图标盒 32、
名称 15/400、右侧值 12、chevron 16、drag 38×5。theme 的 `.mt-sht-*` 全部按这组数重写。

| 浮层 | 原型 | app 现状 |
| --- | --- | --- |
| 播放页 `⋯` | 六行「更多」：查看节目 / 收藏这一集 / 睡眠定时·关闭 / 播放速度·1× / 打开文字稿 / 分享 | ✅ 已按此重做 |
| 阅读页 `⋯` | 「文字稿」抽屉：阅读设置 / 在本集里查找 / 复制全文 / 导出文字稿·SRT/JSON / 书签列表 | ✅ 已重做（末尾保留「收藏当前句」） |
| 播放速度 | 六档 0.8×–2×，当前档浅底 | ✅ |
| 睡眠定时 | 五档：关 / 15 / 30 / 1 小时 / 播完本集 | ✅ |
| 查找 find | 标题「查找」+ ✕、圆角搜索框「在这一集里查找」、上一处 / 下一处两行、页脚「共 N 处匹配 · 当前第 M 处」 | ✅ 已换掉原来的「命中列表」，游标 + 跳转 + 计数页脚都在 |
| 分享 share | 四行：复制单集链接 / 复制当前位置（0:14）/ 系统分享 / 生成分享卡 | ✅ 新做。节目页圆钮、单集页 chip、播放页 `⋯` 三处共用；「系统分享」没有 `navigator.share` 时明说并复制链接；「生成分享卡」是真实 DOM 卡片（封面缩写块 + 标题 + 出处 · 从 m:ss 开始 + 链接 + 复制文案） |
| 阅读设置 reader-type | 五行：字号 `17 px` / 行距 `1.7 倍` / 双语并排 `英 + 中` / 跟随播放滚动（开关）/ 衬线体 `开` | ✅ 已换掉原来的「排版」（三档译文 seg + 字号滑杆 + 字距行距 seg + 放大开关）。停留型：点一下循环一档、不关抽屉；关「跟随播放滚动」会推走 `state.userScrollUntil` 并停 12 层抢滚 |
| 添加订阅 addrss | 地址框「粘贴 RSS 地址或节目链接」+ 四行（订阅这个地址 / 从 OPML 导入 / 推荐 The Daily / 推荐 Hidden Brain）+ 页脚说明 | ✅ 新做。原来手机点 ＋ 拉起桌面三页签模态；现在手机走抽屉，非手机仍走原模态 |
| 导入音频 import | 三行（从文件选择 `mp3 / m4a / wav` / 从链接导入 `直链或分享链接` / 录一段 `边录边转写`）+ 页脚「只存本机，whisper 转」 | ✅ 抽屉建好并接到本地页「导入」。选文件是真能力；链接导入 / 边录边转写这版没有，点了明说做不了，不装作能导 |
| 开始使用 onboard | 三行：先逛封面墙 / 添加订阅 / 导入本地音频 + 「本地优先：不登录也能用，数据都在本机」 | ✅ 首页空态照此改写（原来三行是「导入内置精选源 / 通过 RSS 添加 / 先去发现页逛逛」），三行分别落到封面墙 / 添加订阅抽屉 / 本地页 |
| 排行榜 chart | 地区 + 分类双排 chips、序号行（前 3 亮）、封面 + 标题 + 分类·集数 + 订阅 pill | ✅ 结构一致；另修掉一个透明 bug（见下） |
| 单集页「下载」 | 4 行：下载这一集·54 分钟 / 连文字稿一起存 / 只在 Wi-Fi 下下载 / 下载队列 | 只在 Tauri 壳内，真机验 |
| 底栏长按菜单 | 面板贴住长按那颗圆钮，行高 40、min-width 218 | ✅ 面板 288（原型 285），药丸让位 |
| 封面墙镜头 | 外观页一行「封面墙镜头档位」+ 六行抽屉（49/65/78/98/130/195 pt 每格） | 未做：本版镜头六档靠双指缩放，设置页没有入口（`__mtCoverTint` 也没导出 setter） |

三处踩到的坑，记下来免得再犯：

- **榜单面板透明**：宿主 `.mt-chart-panel` 写 `background: var(--surface-1)`，本包把 `--surface-1` 重绑成 6% 白，
  于是面板整块透，发现页的标题和列表从浮层里穿出来，第一眼像坏页。theme 里必须给近黑渐变实底（.82 → .94）+ blur。
- **抽屉里再开抽屉**：`mtRdSheetClose()` 先把引用置空、260ms 后才 remove，新面板的 host 里再调 close 抓不到旧节点，
  两张面板会叠着挂。`mtRdSheetHost` 里 close 之后同步 `querySelectorAll('.mt-sht').forEach(n => n.remove())`。
- **回落行要和真行同构**：榜单没有远端数据时，浮层下面的 8 行最初是通用 `mp-lrow`，页面上却是带序号和订阅键的卡。
  现在 `mtChartFallbackRow()` 直接出 `online-row` + `.chart-rank` + `coverHTML` + 「分类 · N 集」+ `mtSubBtn`，
  与真榜单行同一条渲染路径，门禁按「8 行 / 8 序号 / 8 订阅键」断言。

## 18. 仍未比对

`video`（需要 `app.local` 里真有 `kind:'video'`）与 `plugin`（内置插件只在 Tauri 壳里，浏览器打开恒为「插件页面不存在」）
这两屏只能在真机/壳内验；`download` 的四行开关同理。

## 19. 真机验证（MuMu，360×640dp，release APK）

- 第一轮（02:34 包）：阅读页染色深底 + 白色胶囊分段 + 迷你条、阅读页「⋯」六行、播放页「⋯」六行，均与原型一致。
- 第二轮（03:56 包，浮层重铺 + 括号修复）：逐屏对过——
  - 播放页「⋯」：六行左对齐（图标盒 32 + 名称 15/400），值右缘「关闭 / 1.2×」、chevron 在最右；
  - 阅读页：深色底 + 白色胶囊分段（与原型同），Aa 开「阅读设置」五行（17 px / 1.6 倍 / 英 + 中 / 开关亮 / 衬线体 开）；
    行距 1.6 是本机旧偏好，默认已改成 1.7；
  - 阅读页「⋯」→「文字稿」六行，第四行右侧「SRT / JSON」，行左对齐；
  - 「查找」：标题 查找 + ✕、圆角搜索框（placeholder 在这一集里查找）、上一处 / 下一处、页脚
    「共 157 处匹配 · 当前第 1 处」，输入即高亮当前词并滚到位；
  - 「排行榜」：面板近黑不透明、两排 chips、标题「排行榜 中国大陆 · 总榜 · 00:14 更新」，
    离线时给「请求超时（显示上次缓存）」+ 重试，下面 8 档回落行（序号 + 封面 + 标题 + 分类·集数 + 已订阅）；
  - 抽屉打开时迷你条按规则让位（第二张截图里药丸不再压住最后一行）。
- 一处只能真机看到的：样式被「漏一个 `}`」吃掉——见下条。

## 20. 门禁与回归

- `node scripts/check_mobile_ui.mjs` 全量 **230 通过 / 0 失败**（含新增：分享四行抽屉、阅读设置五行 / 开关 /
  双语循环写回 / 字号 +1px、榜单回落 8 行 8 序号 8 订阅键）。
- 查找浮层断言改为「标题 查找 + 搜索框 + 两个 `[data-mt-findnav]`」，旧的「命中列表」断言已删。
- 阅读设置断言从「排版 / 8 个 seg / #mtRdFs 滑杆 / #mtRdZoom」换成「五行名字 + 各档值 + 一枚开关 + 循环落盘」。
- 静态门禁：`check_layers` / `check_arch`（嗅探 0 处理、localStorage 直连 92 < 基线 98）/
  `test_mobile_shell_guards`（29）/ `test_custom_themes` / `check_theme_specificity`（15 套全过）。
- 一处被门禁抓住的写法：`state.userScrollUntil = 0` 直写状态被 `check_layers` 判违规，改成 `setState({...})`。

### 大括号不配平（本轮最大的隐形坑）

`themes/cover-tint.css` 里 `.mt-sht-fic svg { fill / stroke` 漏了收尾的 `}`，紧跟着写了下一条规则的注释与选择器。
浏览器把后面几条整段吞进这条声明里丢掉——**`.mt-pcs-t { flex:1 }`、`.mt-pcs-row { justify-content:flex-start }`、
迷你条让位 `body.mt-sht-open .mini-player` 全部变成死规则**，源码里一个字都看不出错。
真机表现：播放页「更多」六行的名称全部居中（`justify-content: space-between` 把图标 / 名称 / 箭头三等分），
和原型「名称紧跟图标盒左对齐」明显不同；本地预览如果没点开这张抽屉也发现不了。

顺带查出 `themes/folia-poster-mobile.css` 尾部多了一个 `}`（深度 −1，早就在）。两个都修了，
并给 `scripts/check_theme_specificity.mjs` 加了结构性守卫：每份主题 CSS 先数 `{}` 配平，不配平直接红，
免得再出现「规则写了但被吞掉」这种查不出来的回归。

---

| 浮层 | 原型 | app 现状 |
| --- | --- | --- |
| 播放页 `⋯` | 六行「更多」：查看节目 / 收藏这一集 / 睡眠定时·关闭 / 播放速度·1× / 打开文字稿 / 分享，行内 40 方形图标盒 + 右侧值 + chevron | ✅ 已按此重做（原先是直接跳单集页） |
| 阅读页 `⋯` | 「文字稿」抽屉：阅读设置 / 在本集里查找 / 复制全文 / 导出文字稿·SRT/JSON / 书签列表 | ✅ 已按此重做（末尾保留「收藏当前句」，手机没有别处能加书签） |
| 播放速度 | 六档 0.8×–2×，行前播放图标盒，当前档浅底 | ✅ 已改（`on` 不再写「当前」两个字） |
| 睡眠定时 | 五档：关 / 15 分钟 / 30 分钟 / 1 小时 / 播完本集，行前时钟图标盒 | ✅ 已改（原来六档且文案不同） |
| 单集页「下载」 | 4 行：下载这一集·54 分钟 / 连文字稿一起存 / 只在 Wi-Fi 下下载 / 下载队列·3 集·剩余 42 MB | 只在 Tauri 壳内（网页版提示「离线下载只在桌面壳里可用」），需真机验 |
| 分享 | 待核 | 待核 |
| 底栏长按菜单 | 面板贴住长按那颗圆钮，抬在药丸上沿之外，行高 40、min-width 218 | ✅ 面板 288（原型 285），药丸在菜单打开时让位 |
| 封面墙镜头 | 外观页一行「封面墙镜头档位 · 8/6/5/4/3/2 栏」+ 六行抽屉（每行右侧 `49pt / 格` 这类值） | 未做：本版镜头六档靠双指缩放选，设置页没有这一行 |

---

## 修复顺序建议

1. P0 布局 bug 类（cheap、用户一眼看到）：show 的横线 + `⋯` 溢出、player 红点 + 剩余时间、stats 彩色条 + 时长、history 同一个 29%、wall/radio 实心黑块、local 路由、settings 外观值、episode 章节空态。
2. P1 结构类：show bleed + 分享钮 + hero 96、episode chips/说明段、home 行右侧时长 + 缺三节、downloads 汇总卡、inbox 按钮化。
3. P2 与待补：chips 枚数文案、图标形状、书签/笔记卡（需造数据）。

## §31 A+B：让「1:1」变成可执行、可回归的规格

用户两次指出「全部按原型做」「和 1:1 差太远」。根因不是某一条 CSS 写错，而是
**原型是散在 `prototypes/cover-tint-2026/` 的参考，主题是凭记忆手抄的派生品**：
没有单一来源、没有差异报告，改动只能靠眼睛比截图。

### A：原型 CSS 变成仓库内的规格源

- `themes/vendor/cover-tint-2026/theme.css`、`screens.css` 逐字节 vendored，
  `SOURCE.json` 记 upstream 与 sha256（`609977a7…` / `eb47441f…`）。原型再改，先更新
  这两个文件，主题只从它们派生，不再「凭印象补一条」。
- `scripts/check_cover_tint_parity.py`：声明级比对（去注释、递归 `@media/@supports/@layer`、
  逗号拆选择器、剥 `html[data-theme…][data-ui="mobile"]` 等前缀、按
  `(媒体上下文, 选择器)` 分键、`var()` 递归解析到字面值）。报告写到
  `docs/cover-tint-css-diff.md`，`--strict` 只对**未解释的值差**退出 1，
  已判定为结构差异的条目写进脚本里的 `known` 并附判定理由（`me-head` 让位宿主顶栏、
  `.mt-pcs-*` 用 `.msheet-panel` 的深纱规格而不是白玻璃、底栏五项在主题里整条隐藏等）。
- `scripts/run_tests.sh` 的「层边界」之后加了这一步，CI 与本地全量门禁都会跑。

第一版报告：原型 721 选择器 / 实现 706，同名 347；值差 49。逐条修完后
**值差 8（7 条已知结构差异 + 1 条当时未解释，已修）**，属性缺失 276 主要是宿主
DOM 差异（原型多出的演示板元素、主题不需要的字段），保留为清单而不是硬补。

### B：把「像不像」拆成能断言的东西

1. **声明级**（上面的脚本）：任何值回退立刻红。
2. **结构级**：`check_mobile_ui.mjs` 新增 `--only=ctpar` 一组「1:1 关键几何」，
   全部用真样式断言而不是截图目测：
   - 首页大标题 **24pt**（`--fs-9`；之前写死 28px，比原型大一档）；
   - 顶栏不再重复画一份小标题（宿主 `.mt-tb-title` 收起），搜索圆钮中心落在
     大标题中心到「+46」之间（原型是「大标题 + 圆钮同一行、副标题下一行」）；
   - 横滑卡（`.mp-hero`）左缘 **20**、宽 **296**：宿主 `.mp-hscroll` 的
     `margin:-20 + padding:20` 叠在 `.mt-home-body` 的 `-20` 上会把第一张卡推到屏幕边；
   - 列表标题 `-webkit-line-clamp:2`（原型 `.mp-row-t`；之前单行硬切）；
   - 胶囊里是主题自己的播放键（宿主 `[data-mtct-play]`，宿主写死三角 `.playbtn` 收起）。

### 本轮靠「原型截图 vs 预览截图」+ 计算样式量出来并修掉的真实差距

截图并排 + `getBoundingClientRect`/`getComputedStyle` 探针（预览
`--eval`、原型 `shot.mjs --q "only=phone&route=…"`）比声明比对更能抓到
「声明都对、落点不对」的漂移：

| 位置 | 原型 | 修前 | 修后 |
| --- | --- | --- | --- |
| 首页大标题 | `--fs-9` 24pt | 写死 28px | `var(--fs-9)` |
| 顶栏结构 | 大标题 + 圆钮同一行，副标题下一行 | 宿主小标题行（含圆钮）在大标题上方 52px | `.mt-tb-row` 绝对定位盖满头部、小标题收起、圆钮上下居中 |
| 继续收听横滑卡 | 左缘 20、宽 296 | 左缘 **0**（贴屏幕边、圆角被切） | `.mp-hscroll` 收平负 margin、`padding:0 20px 4px` |
| 列表标题 | 两行截断 + `overflow-wrap:anywhere` | 单行硬切 | `-webkit-line-clamp:2` |
| 单集元信息 | 节目 · 时间 · 时长 · 章数 | 缺时长（`ep.duration` 为空时不再兜进度总长） | `mpDur(ep.duration || rec.d)` |
| 单集芯片行 | `padding:14px 20px 0` | `0 20px 12px`（贴着按钮、底部多 12） | 同原型 |
| 胶囊播放键 | 44pt 圆钮、播放中变 ⏸ | 宿主伪元素三角，永远 ▶ | `syncDockPlay()` 按 `audio.paused` 换实心 ▶/⏸，点它只暂停不展开播放器 |
| 排行榜序号 | `.mp-rank` 绝对定位在标题左侧 17px 内 | 静态 inline、`margin-right:5px` | `position:absolute; left:0; top:1px` + `.mp-chart-name` 左内边距 17 |
| 「⋯」浮层 | 观感归 `.msheet-panel`（深纱、拖柄、大标题、关闭键、整卡 + 分隔线） | 早前按 390×844 调成白玻璃、无拖柄、行独立圆角 | 回到 `.msheet-panel` 的尺寸与层次；`.mt-pcs-*` 的声明差异在报告里标注为「同名字不同用途」 |
| 下载汇总 / 读者 / 设置标题 | `--fs-9`、`--fs-4/--fs-5`、`--ct-r` | 写死 28px / 偏大一档 / `ct-r-md` | 全部回 token |

修完后：`check_mobile_ui` 全量 **287 通过 / 0 失败**（含 `ctpar` 6 条），
`check_theme_specificity` 15 套、`check_layers` / `check_arch`、两个 pytest 全绿，
`check_cover_tint_parity --strict` 退出 0。

### 还没做到 1:1 的部分（诚实清单）

- 内容不同构：原型用 mock（How We Made Your Mother 等），应用读真实订阅；封面染色、
  相对时间、排行榜条目都会不同，这类「颜色/文案不同」不能靠 CSS 对齐。
- 平台能力差异：原型单集页有「视频」芯片，应用只在有视频版时出现；原型无「加入列表」，
  应用有播放列表功能，这颗芯片保留（守卫要求空态文案指向真实按钮）。
- 播放页封面尺寸、浮层几何仍按 390×844 真机实测值（`mt-pc-artbox` 280/296、
  `.mt-pcs-panel` 72% 高），与原型 `.screen.small` 分档一致但写法不同。
- 声明级报告里 276 条「原型有、实现缺」的属性没有逐条补齐：多数是原型演示板外壳
  或宿主没有的字段；后续只对「用户能看见的落点」按截图/探针补，不为了数字好看硬塞。

## 32. 逐屏 sweep：历史 / 收件箱 / 收藏 / 笔记 / 书签 / 本地 / 搜索 / 队列 / 下载

这一轮不是再调「某个值」，而是先把**原型这一屏到底有什么**读出来（`prototypes/cover-tint-2026/app.js`
的 `historyScreen / inboxScreen / favoritesScreen / notesScreen / bookmarksScreen / queueScreen`），
再把宿主层自己长出来的东西去掉。删掉的都是本主题之前「按感觉加」的宿主控件，不是删应用功能
（筛选/统计数据仍在，桌面端不变）。

| 屏 | 原型是 | 之前实现多了什么 | 处理 |
| --- | --- | --- | --- |
| 收听历史 | 面包屑 + 一条裸列表（「节目 · 听到 12:25」/「已听完」） | 三段筛选 chip、三块统计瓦片、日期分组、顶栏「清除」 | 全部去掉；行 66 高、缩略 48/10 圆角、标题 15 / 副信息 12，首行 y=108 |
| 收件箱 | 一条裸列表；未读点**在标题前**一颗，右缘「标已读 / 已读」+ × | 筛选 chip、日期分组、顶栏「清空」；未读点被第二个 `::before` 挤到标题上方另起一行 | 去掉 chunk/分组/清空；未读点只留标题前那一颗；按钮 63×36、两点间距 14 |
| 收藏 | 一条裸列表：标题可两行 + 节目名 + × | 三段筛选 chip、日期分组、「节目 / 单集」分支 | 去掉；× 距右缘 20（不再贴边），首行 y=108 |
| 笔记 | 引用卡列表（原型没有 chip、没有右上「+」） | 三段筛选 chip | 去掉 chip；「+」保留（手机端新建笔记的唯一入口，删了等于删功能） |
| 书签 | 引用卡：`ic: 'bookmark'`、`line: ''` | 用了笔记图标、多一行中文译文 | 换 `i-bookmark`、不再展示译文行（译文仍在阅读页） |
| 本地文件 | 两颗 chip（y=119）+ 文件行 + 带圆角的说明卡 | 说明卡圆角为 0（`var(--ct-r)` 在宿主里没定义，整条作废）、顶栏比原型高 24 | 补 `--ct-r: var(--r,14px)` token；说明卡回 13/15、圆角 14、底 4% 白；顶栏 padding-top 24 |
| 搜索 | 顶栏 56/16/12 里放返回 + 实心字段 + 取消；下面是 chip 行 | 字段带薄荷描边（焦点态）、顶栏只补 18、字段左缘 52（原型 62） | 字段去描边、高 42；`.ms-top` 18/16 + gap 8（宿主 body 已让 36 状态栏，落点仍是 y=54）；取消额外 8px |
| 队列 | 无顶栏动作；「正在播放」里 kicker 是**节目名**；行 62 高 | 顶栏「清空」、kicker 写「正在播放」、卡内封面 52、行 72 | 去清空、kicker=`cur.show.name`、卡高 70（封面 44）、行 62；首行 y=265、提示卡 y=465 与原型一致 |
| 下载 | 汇总卡 76 高、按钮带 ⤓ 圈、无进度条 | 「下载当前单集」的 `<svg>` 宽高 0（不可见）、卡 86 高、条状进度 | 图标 16 + `fill:none/stroke`；卡高 76、隐去 0 字节进度条；按钮 36/15/14 |

门禁同步：

- `check_mobile_ui` 的墙态两条不再写死「恰好 3 枚 chip」——真实数据可能是 3/4 段，断言改成
  「≥3 且等宽、通栏 x=16/w=W-32/y=100、选中宽度 ≥60」；圆钮的读屏名从 `data-route`
  扩到 `aria-label/title`（宿主按钮只有前者时不再假红）。
- 全量 `check_mobile_ui` 复跑：**290 通过 / 0 失败**（含 ctpar 12 条）。
- `check_cover_tint_parity --strict`：值差 **8**（8 条全部 known，未解释 0）；新增的 known
  只有 `.ms-top padding` 一条（宿主 body 已让出状态栏，原型整页从 0 起算）。

## §33 逐屏 sweep 续：单集 / 节目页 / 首页 / 发现 / 收听模式 + 门禁跟着原型改

本轮把「先量原型、再改实现」推到剩余屏，并把跟着一起过期的门禁改成原型契约。

### 单集页（episode）

- 原型封面顶 y=174（含 36 状态栏），应用是 152：宿主二级页顶栏已占 86，而 `.mp-eph` 仍照抄原型的 `padding-top:66`。新增 `#page-episode .mp-eph{padding-top:88}`，封面落回 174，标题/按钮/章节区一并下移 22。
- 章节与文字稿的标题、空卡样式原型没有空态卡；demo 无章节时仍走宿主空态（数据差异，不改结构）。
- 芯片比原型多「加入列表」、少「视频」：前者是手机端唯一列表入口，后者是平台/数据能力差异，均属有意保留。

### 节目页（podcast）—— 修掉顶栏那一段纯色

- 根因不在 CSS 值，而在层级：`.mp-podbleed` 原来在 `#mtPodcastBody` 里，`.shell-main` 是 `overflow:auto` 的滚动容器（顶在 80），fixed 子元素也会被滚动容器的上边界裁掉，所以 0–80 只能露出纯色底。
- 21 新增 `ctPodcastBleedMount()`：把 bleed 挂到 `body`（`body > .mp-podbleed`），`body:has(> .mp-podbleed) .main` 抬到 `z-index:1` 且透明；离开节目页时 `ctPodcastBleedClear()` 摘掉。现在同一张模糊封面从状态栏一路铺下来。
- 顶栏纱从 `0.52/0.3` 降到 `0.34/0.18`、mask 从 62% 收到 44%，不再把封面压成一条黑带。
- `.mp-podhead` 顶距 62 → 47，封面落点与原型同在 y≈133。

### 首页（home）

- `.mp-hero` 比原型高 27pt 的真因不是 padding/art，而是基础层给 `.mp-hero-prog` / `.mp-hero-act` 各加了 `margin-top:10/12`，再叠 flex gap。补 `margin:0` 后卡片回到原型 162 高；art/padding/gap 全部保持原型 56/14/12。
- 列表标题本来就允许两行（`.mp-row-t` 已是 `-webkit-line-clamp:2`），截图里的单行是数据标题短，不是样式。

### 发现（discover）

- 精选合集小封面原被基础层 `auto-fill` 网格压成 34pt、12 张挤一行；改成原型 `.mp-collect-row` 的 flex 横排 + `54×54`（实测原型 cell 54、gap 8）。
- 排行榜标题加 `white-space:normal`，恢复原型两行截断（原来被基础层 nowrap 切成单行省略号）。
- 榜单「本站 · 按集数」与分类显示「播客」仍是浏览器无榜单数据时的回落；真实榜单走 `app.chart`，属已知数据差异。

### 收听模式（listening）

- 已按原型 `listeningScreen()` 收成「一张说明卡 + 一枚居中『回到播客』」，四张模式卡不再渲染；模式能力仍留在设置「播放」与播放页芯片。
- 按钮从全宽改回内容宽：实测原型 `86×36`、字号 14、padding 0 15，实现同值（本轮门禁量到 100×42 后修正）。
- `check_mobile_ui` 的 listen 组原来钉的是四张模式卡（图标 46 / 单选圈 22 / 睡眠 chip），与原型冲突，已改成：只有说明卡、没有 `.mp-mode`、没有 `[data-mtmode]`、「回到播客」落在 `#/library`。桌面卡与页头仍断言全收起。

### 根元素底色

- 主题把 `.shell-main/.page/.mt-home-body` 都做成透明后，根元素默认白底会在封面墙的 2–3px 格缝里透出来（远看像每张卡都描了白边）。根与 body 改铺 `var(--ct-tint)`。

### 门禁

- `python scripts/check_cover_tint_parity.py --strict`：值差 8（全部 known）、未解释 0。
- `bash scripts/run_tests.sh`：54 Python + 8 Node 全过。
- `node scripts/check_mobile_ui.mjs`：283 通过 / 0 失败（比上轮少 7 条，是 listen 组按原型重写后的条数变化，不是丢覆盖）。

## 34. 真机逐屏复核（2026-12-08 13:3x，release x86_64）与第二轮细差

### 真机已核对

- 首页：新 release 包（13:32:34）已显示深蓝 tint、继续收听卡 162 高、今日新单集裸行；`.mp-sec margin-top:0` 是之后才落 CSS，需重出包再看间距。
- 播客墙：真实目录 14 个内置节目，封面不再像 demo 只有 4 套重复；4 栏基础格 + 1/2 格拼贴与原型 `ROWS` 同构。截图上的竖向「白线」实测取样为 55/51/56 深灰，是相邻亮封面的视觉边缘，不是白缝。
- 节目页：bleed 挂 body 后从状态栏一路铺下，顶栏与封面连续，没有 y=80 的纯色带；封面落点 133、标题 133，与原型同基线。
- 单集页：封面 174、132×132 居中；标题 322；操作按钮 390；芯片 454，与原型逐项同值（应用标题只有一行是 demo 标题短）。
- 阅读层：真机有文字稿（The Daily）。当前句是 fs-8/700/line-height 1.32 的白色，其他句 fs-7/600 压到 t3，中文 13px 跟随；顶部收起 + 标题 + 搜索/Aa/⋯ 与原型一致，底部是原型同款迷你播放条。

### 本轮改动

- 节目页芯片：`.mp-podchips` 的 `padding` 从基础层继承来的 `14px 20px 0` 改为原型 `0 20px 2px`；`.mp-podchips .mp-chip` 声明值回到原型 `height:30px`，再用 `min-height:36px` 命中原型实际渲染的 36（原型 CSS 30 被别的 min-height 抬到 36）。芯片行 52→38，单集首卡从 288 回到 274（单行标题时；原型 289 是两行标题）。
- 节目页 bleed 从 600 高、blur 38/scale 1.18 收回原型的 210 高、blur 26/saturate 1.2/scale 1.3；遮罩改 `#000 0 58% → 透明`，`::after` 叠「顶部深纱 + 40% 起渐到 --ct-tint」，与原型 `.bleed` + `.cover::after` 两层同构。
- 队列真机/预览：正在播放卡 253、接来 3 集 530、提示卡 938 与原型同基线；行首拖动图标是六点，原型是两横，属图标字形差异，未改数据。

### 门禁

- `check_cover_tint_parity.py --strict`：值差 8（known 8）、未解释 0；选择器 721/769、共有 355。
- `check_mobile_ui --only=ctpar`：12/12。

## 35. 收尾：节目标题栏基线、首页分段间距与门禁扩到节目页

- 新 release（13:52:22）真机复核：首页「继续收听」卡到「今日新单集」的间距回到原型量级（卡底与标题约 30pt，旧包是 72pt）；`.mp-sec{margin-top:0}`、`.mp-hero-prog/act{margin:0}` 已进包。
- 节目页头栏：`#mtPodcastBody .mp-podhead` 的 `padding-top` 47→42，浏览器量到 art 128（原型 128）、acts 209（原型 205）、chips 255（原型 251）、首卡 293（原型 289）；余下每段 +4 来自宿主标题行高，未再用负 margin 硬压。
- 节目页芯片行确定 38（芯片本体 36）后，首卡与芯片行零间隙；bleed 210、挂在 body 顶上。
- `check_mobile_ui.mjs` 的 ctpar 组新增 3 条结构门禁（芯片行 38/芯片 36、首卡零间隙、bleed 210×从 body 顶铺下），条数 283→286；芯片用不带 `.on` 的样本，避开宿主 `.mp-chip.on` 的 `mtPop` 入场缩放入场帧（否则量到 32 是动画中间态）。
- 全量门禁：`run_tests.sh` 54+8 绿；`check_mobile_ui` 286/286；parity 值差 8 known / 未解释 0；specificity 15 套。

## 36. 关键修正：内置节目直接使用原型 `c1` 染色

- 真机所有页面一直是近黑蓝（`--cover-tint` 恒等于兜底 `#0e1a22`），根因是**跨域封面读不到像素**：CDN 不返 ACAO，`sampleCover()` 的 `getImageData` 抛 SecurityError，`tone.tint` 为 null。
- 原型不是采样，而是 `data.js` 每个节目手写 `c1/c2`（`c1` 的相对亮度刚好是 0.045，和采样钳制目标同源）。
- `21-mobile-shell.js` 新增 `CT_BUILTIN_TINT`（13 个内置 slug → 原型 `c1`，`the-aspiring-psychologist-podcast` 原型没有对应项，保留采样/兜底）与 `ctTintSlug()`（podcast/episode/player 解析 hash，library 取 `wall-cells[data-center]`，其余取当前 show id）。
- `paintCoverTone()` 对内置节目**优先用 c1**，不再等采样；外站/本地节目仍走采样，采样失败才回落主题默认。浏览器实测 `#/podcast/the-daily` 的 `--cover-tint` = `#0F3F5D`，页面从近黑变成原型同一支深蓝。
- 影响面：首页 hero / 节目页 / 单集页 / 阅读层 / 我的 / 队列的整屏底色都跟着当前锚点节目换色；不再受 ROM 解码差异影响。

补充（同日）：`ctTintSlug()` 第二轮补了 `.page.active .mp-hero[data-key]`，首页不再依赖 `state.show`（真机首页 `state.show` 为空时仍落兜底）。浏览器实测：
- `#/home`（demo 继续收听 SmartLess）→ `#58340F`，整屏转成原型的深棕；
- `#/podcast/the-daily` → `#0F3F5D`，整屏深蓝；
- `#/library` 取 `wall-cells[data-center]`；`#/episode/*`、`#/player/*` 直接解析 hash。
- 真机复核（14:26:39 包）：首页整屏从近黑变成 `#0F3F5D` 深蓝，继续收听卡/今日新单集/底栏玻璃都跟着换色；节目页、单集页随之同色。此前「近黑、无染色」的观感问题已消失。

---

## 37. 缺失属性 triage：290 → 47（2026-12-08）

`check_cover_tint_parity.py` 现在不只看主题，还查**宿主基础层**（`site/player.css` + `site/player-mobile.css`）与应用标记语料，把「主题没写」拆成五类：

| 分类 | 条数 | 判定 |
| --- | ---: | --- |
| 宿主基础层已提供且值相同 | 94 | 不是漂移（按钮 reset、祖先作用域规则） |
| 宿主有声明但值不同 | 50 | 大多是原型 `absolute` 对宿主 `fixed`、宿主亮底对主题渐变，已有主题规则覆盖，保留人眼抽查 |
| 应用标记里没有该类/ID | 24 | 原型专用选择器，匹配不到节点 |
| 手机不可见/全局继承 | 54 | `cursor`、`scrollbar-width`、`-webkit-tap-highlight-color` |
| **主题真正缺** | **47** | 逐条判定后修掉可见项 |

本轮按原型补上的可见项：

- `.mp-chap-name` / `.mp-qname`：`white-space:nowrap` + `overflow:hidden` + `text-overflow:ellipsis`（长章节名/队列名不再换行顶行高）。
- `.mp-epflag`：`flex:none`；`.mp-epflag.dim`：`padding:0`。
- `.mp-chap`：`width:100%`。
- `.mp-hero-act .mp-btn`：`flex:1`（两枚按钮与原型等分）。
- `.st-show-h`：`white-space:nowrap`；`.st-detail-row`：`display:flex; justify-content:space-between`；`.st-day-bar > i`：`display:block; width:100%`。
- `.mt-pcs-row:active`：补原型按压 `scale: var(--press-scale)` + `filter: brightness(1.14)`。
- `.mm-bars`：`margin-top:14px`；`.mm-bcol`：`justify-content:flex-end; height:52px`；`.mm-stats`：`margin-top:14px`（7 根柱与三格统计回到原型基线）。

还修了一处全局底色：`--ct-tint` 的兜底从近黑 `#0e1a22` 改为原型内置节目同一支 `#1E3E59`。本地文件、下载、设置、队列这类没有「当前节目」的页面不再黑成一片；浏览器实测本地页底色 `25,54,77`，与原型 `proto2-local` 同一档。

报告文件仍是自动生成的 `docs/cover-tint-css-diff.md`，`--strict` 仍只对值差（8 条 known / 0 未解释）退出 1；缺失属性现在按上述五类分节列出。

---

## 38. 封面清晰度 / 播放页封面 / 发现页搜索钮（2026-12-08 下午）

### 38.1 封面墙大格糊图：不是上限太小，是 CDN 只认固定档位

`23-cover-tint.js` 原来 `wallArt(item, sp === 2 ? 9 : 17)`，2×2 大格只按 9px 向 CDN 要图，1080p 真机上被拉伸成整格虚。先改成 `artPx = Math.min(1200, Math.max(96, Math.round(w * 3)))` 后，真机仍糊——继续排查发现 **`smallArtwork()` 固定改写成 300×300**，大格实际一直拿 300px。

把 `smallArtwork(url, px)` 改成接受目标像素后又踩到第二层：simplecast 的图片路径**只挂了几档固定尺寸**。用浏览器逐档实测同一张 SmartLess 封面：

| 请求尺寸 | 结果 |
| --- | --- |
| 200 / 300 / 480 / 640 / 1400 | 正常（naturalWidth 等于请求值） |
| 320 / 420 / 558 / 1170 / 1600 | **404**，封面退回首字母块 |

所以不能拼任意宽高，必须吸附到 `[300, 480, 640, 1400]`：目标 581 → 640，目标 1170 → 1400；传 120 仍落 300，传 4000 落 1400。`imgix.net` 仍按 `max-w/max-h` 原样给，`mzstatic` 仍走 200 档。`wallArt` 用 `Math.min(1200, Math.max(96, Math.round(w * 3)))`，2×2 大格在 5 栏（格宽 73）时 `data-px=448`、在 4 栏时 558 → 640。

### 38.2 墙上没有 `show.artwork` 的节目：回落到单集封面

演示数据里 `how-we-made-your-mother` 的 `show.artwork` 为空、单集才有 `img`，整格会退成「HW」首字母大色块。`wallArt` 现在按「节目 → 最新一集带图的 `img`」补一次再交给 `coverHTML`；浏览器封面墙里 HWMM 的格子已从 `HW` 换成真封面（castfire 在桌面浏览器被网络策略挡住时仍会显示字母块，真机正常）。

### 38.3 播放页封面：两层问题（回落 + lazy 永不触发）

- `21-mobile-shell.js` 原来只 `coverHTML(state.show)`。`state.show` 经常没有 `artwork`（演示/站外节目），整屏封面变成「S」字母块。现在按 `state.show → showByKey 目录节目 → 当前单集 img → 目录里第一集带图的 img` 依次回落。
- 修完回落仍看不到图：`#mtPcArt` 里的 `<img loading="lazy">` 在这层 overlay 里**永远不触发**（实测 `rect` 正常在屏、`complete=false`、`naturalWidth=0`；手动改成 `eager` 后立刻 480px 加载成功）。播放页封面是整屏主图，插入后统一 `img.loading = 'eager'`；墙上的格子继续 lazy。

### 38.4 发现页顶栏缺搜索圆钮

原型发现页顶栏右上是 38pt 搜索圆钮（下面才是搜索框），应用这一格是空的。`paintHomeHead()` 补 `discover → data-route="search"`；浏览器实测 375 宽时圆钮 38×38、与大标题同一行，390 宽时同值。分类 chip、榜单、合集不变。

### 38.5 门禁扩展（B：把「像不像」变成可断言）

- `check_mobile_ui.mjs`
  - wall 组：2×2 大格的 `data-px ≥ 400` 且 `src` 非空（守「按格子像素要图」）。演示数据里 HWMM 的回落由静态守卫守，不在 UI 里按 slug 断言（门禁夹具与 demo 数据不是同一份）。
  - ctpar 组新增 4 条**原型规格探针**：现造原型类名 DOM、量计算值——hero 296×162 / 封面 56 / 按钮 36、格子 54 + `.mp-pcell` flex/gap 6/pad 0、单集封面 132 / 节目页封面 84、队列行 `9px 20px` + 手柄 32 + 封面 44、章节行 `11px 0` + gap 12。
  - disc 组新增 1 条：发现页顶栏右上是 ≥36 圆钮。
  - ctpar 条数 17 → 21。
- `tests/test_player.py`：`smallArtwork` 新增 5 条断言（1170→1400、320→480、558→640、120→300、4000→1400；默认仍 300）。
- `tests/test_mobile_shell_guards.py`：新增 3 条静态守卫——`Math.min(1200, Math.max(96, Math.round(w * 3)))` + 两处 `wallArt(item, artPx)`、`episodesOf(base)` 单集回落、播放页 `img.loading = 'eager'` + `coverHTML(Object.assign(...))`，以及 simplecast 固定档位吸附。

这一轮之后 `run_tests.sh`、`check_mobile_ui --only=ctpar|wall|disc`、`check_cover_tint_parity --strict`、`check_theme_specificity`、`check_layers`、`check_arch` 均为绿；全量 `check_mobile_ui` 条数从 289 增至 295（新增 4 条 ctpar 规格 + 1 条 wall + 1 条 disc，wall 原有 1 条被替换）。


## 39. 节目页顶栏接缝 / 头图首帧 / 榜单订阅名（2026-12-08）

### 39.1 y≈80 的「横向接缝」不是结构缝

- 现象：节目页 0–80 CSS 一条偏暗的平带，80 以下才出现 bleed 的紫/棕渐变，看着像两层拼接。
- 实测（`preview_mobile --eval` 逐层染红/隐藏）：
  - 把 `.mp-podbleed` 染红、去掉 `.mp-bleedimg` 与 `::after` 后，红块从 CSS 28 一路铺到遮罩渐隐处，**没有 80 的边**；
  - 把 `.mp-bleedimg` 自身染红（保留 `::after`）同样连续；
  - `elementsFromPoint(195, 40)` 全是透明层，`.topbar` 的 `background/backdrop-filter/filter` 都是 none，`visibility:hidden` 也去不掉这条带；
  - 只有 `display:none` 顶栏（布局整体上移）或隐藏 `.main` 时带子消失。
- 结论：这条「带」是**封面糊图的亮度分布 + `::after` 顶段深纱**造成的观感（SmartLess 封面顶段本来偏黑，blur 26 后 0–80 呈暗带；HWMM 的黄底封面就没有）。不是两层元素叠出来的硬边，不能靠 z 轴调整解决。
- 仍保留的一处真实差异：宿主 `.topbar` 自带 8px `backdrop-filter`，而原型顶栏没有。已在主题里摘掉（`-webkit-backdrop-filter:none; backdrop-filter:none`），避免顶栏那 52pt 变成一块「磨砂纯色」。

### 39.2 节目页头图首帧是字母块

- `coverHTML(show, 'mp-podart', 96)` 只认 `show.artwork`；很多订阅记录只有单集 `img` → 头图永远是首字母。
- `ctPodcastHTML` 现在先算 `artShow = show.artwork ? show : {...show, artwork: episodes[0]?.img || ''}`，头图与 bleed 都用它（与墙格 / 播放页同一条回落规则）。
- 头图与 bleed 在插入后统一 `img.loading='eager'`：这两张是首屏主图，`lazy` 在 WebView 里要晚 1–2 秒才发请求，首帧会先看到字母块。
- 预览实测：SmartLess 头图 300×300、`complete=true`、`naturalWidth=300`，不再停在「S」。

### 39.3 榜单点订阅后节目名变成主机名

- 真机：发现页「中国大陆 · 总榜」点「订阅」，节目名显示成 `feed.xyzfm.space`，提示「订阅已保存，但 feed 读取失败」，且没有单集。
- 根因：`subscribeFromOnline(feedUrl)` 只传 URL；`addFeedFromUrl` 的 catch 分支把 `name` 写成 `hostOf(normalized)`，榜单行里已有的节目名/封面被丢掉。
- 修法：`subscribeFromOnline` 从 `app.chart.rows` / `app.online.results` 里按 `feedKey` 找到那一行，把 `{name, artwork}` 传给 `addFeedFromUrl(url, hint)`；成功分支 `cleanFeedTitle(feed.title) || hint.name || hostOf`，失败分支 `hint.name || hostOf`，封面同样优先 `feed.artwork || hint.artwork`。
- 守卫：`tests/test_player.py::PlayerChartLoadTests::test_chart_subscribe_keeps_the_chart_name`（5 处断言，覆盖「读成功 / 读失败都不回落主机名」）。

### 39.4 门禁与测试条数（本轮）

- `test_player.py` 111 → 112；`test_mobile_shell_guards.py` 34 → 39；`run_tests.sh` 54 Python + 8 Node 全绿。
- 全量 `check_mobile_ui` **299 通过 / 0 失败**（原预期 295，实际 wall 组一条被替换后净增 5 条，以实际输出为准）。
- `check_cover_tint_parity --strict`：缺 269 → **240**（宿主 94 / 宿主值不同 49 / 无类名 24 / 不可见 54 / **真缺 19**），值差 8 全 known，未解释 0。

### 39.5 把「声明级缺失」降到只剩宿主自己的底栏

- 原型 47 条真缺里，有 28 条是「计算值已经一致、只是主题用简写或宿主组件替身」：`.mp-podchips` 的 2px 底距（`padding` 简写）、`.mp-pcell/.mp-ncard/.mp-rrow/.mt-pcs-row` 的 `touch-action`、`.mp-row` 的 width/text-align/font-family、`.mp-collect-cell` 的 reset、`.ms-back/.ms-cancel/.ms-chips/.ms-term/.ms-x` 的搜索页声明、`.mp-rowsep` 的 align-items。
- 已在 `themes/cover-tint.css` 末尾统一补成显式声明（注释 §39），不改观感；真缺 **47 → 19**。
- 剩下 19 条全部是宿主自绘底栏 `.mobile-bottom`（15 条按钮声明 + 1 条圆角）和 `.mini-player/.mini-play`（3 条）：cover-tint 手机端用的是自己的三格胶囊 dock 与迷你条，补这些只会和自定义底栏打架，列为**有意不补**。parity 报告里它们仍计入「真缺」，但不再属于待修项。
- 声明补齐后再跑 `check_theme_specificity`（15 套）、`check_layers`、`check_arch` 均绿；`mp-collect-cell` / `.ms-cancel` 改变的是按钮 reset，已在全量 `check_mobile_ui` 里复核没有回归。

### 39.6 未订阅的本站节目点进去整页空白

- 真机：#/podcast/the-daily（搜索页「本站目录 · 未订阅」点进来）只有页面底色和迷你条，没有 bleed / 头图 / 单集。
- 根因不是 `showByKey` 找不到节目（`showByKey` 本来就兜 `app.builtinShows`），而是**渲染到第一张单集卡时抛异常**：
  `ctEpisodeCardHTML` 里 `const cur = mtPcCurrent(); ... cur.slug`，队列没有正在播放的集时 `mtPcCurrent()` 返回 `null`，
  `Cannot read properties of null (reading 'slug')` 把整块 `ctPodcastHTML` 打断，`#mtPodcastBody` 已建但内容为空。
- 修法：`const cur = mtPcCurrent() || {};`，播放态判断全部走 `cur.ep && ...` 短路。
- 同时给 `paintPodcastMobile` 的 `show` 查找补了 `app.builtinShows` / `app.catalog` 的 slug 回落：
  未订阅的本站节目也能先看头图和单集，再决定订阅（不再是空白或直接跳走）。
- 守卫：`test_mobile_shell_guards.py::test_episode_card_survives_without_current_episode`
  与 `::test_podcast_page_falls_back_to_builtin_catalog`。
- 真机复核：The Daily 头图、`本站 · 新闻`、最新/最早/未听/已下载四芯片、单集卡全部出现；
  `#/episode/the-daily/<id>` 也能进（标题、22 天前、播放/读文字稿/加入队列/加入列表/下载/收藏/分享）。

### 39.7 手机搜索「最近搜索」和输入都不跳结果

- 真机：点「最近搜索 · The Daily」只把字填进输入框；手打关键词同样停在初始态（只有「最近搜索」列表）。
- 根因：手机搜索的防抖回调与最近搜索点击都在借桌面那颗隐藏的 `#searchBtn`：`$('searchBtn').click()`。
  桌面按钮的 `onclick` 走的是闭包里的 `runSearch()`，在手机壳里没有把「输入值 → 路由」这一步带过去，
  结果是「输入框有字、页面没结果」，控制台也不报错。
- 第一层根因：手机端借了桌面 `#searchBtn`，它只把值交给闭包里的 `runSearch()`；
  修法先改成直接走路由——输入防抖 `navigate('search', [q])`，最近搜索/试试搜索 `navigate('search', [term])`。
- 第二层根因（改完仍在）：`paintSearchMobile()` 开头 `if (host.dataset.built === '1') return;` 永久缓存，
  hash 已经有词、桌面结果也画好了，手机壳却一直停在初始态。修法：把 hash 关键词记进 `host.dataset.q`，
  关键词变了就重画；带词进来时首帧隐藏「最近搜索 / 试试搜索」并立即 `attachResults()`，
  输入框值也直接取 `initialQ`（不再依赖桌面 `searchInput` 已同步）。
- 第三层根因：`run()` 先把 `#searchResults` 挪进 `#mtSearchResults`，紧接着 hashchange 重画 host 时
  `host.innerHTML` 把节点整块销毁，`attachResults()` 再找就只剩 null——屏幕上只剩顶部搜索条与芯片，结果区空白。
  修法：重画前若结果节点还在 host 里，先 `page.appendChild` 搬回页面，再重建 host 并重新挂载。
- 守卫：`test_mobile_shell_guards.py::test_mobile_search_runs_the_route_directly`；
  `check_mobile_ui.mjs` 新增两条——「带关键词进来直接显示结果」「手打关键词后结果仍在（重画不销毁结果节点）」。
- 真机复核（debug WebView CDP）：`#/search` 点最近搜索后 hash 变为 `#/search/The%20Daily`，
  「本站目录 · 未订阅」与 The Daily 行出现；在 `#mtSearchQ` 写入 `Daily` 并派发 `input` 后 hash 变为 `#/search/Daily`。

### 39.8 真机全路由异常审计（debug WebView CDP）

- 现在 `debug` 包可连 `webview_devtools_remote_*`（`adb forward tcp:9333`），用 CDP 在真机 WebView 内导航并收 `Runtime.exceptionThrown`。
- 遍历 24 条路由：`home / library / radio / discover / me / settings / search / search/Daily /
  podcast/the-daily / episode/the-daily/<id> / player/the-daily/<id> / queue / inbox / history / favorites /
  bookmarks / notes / listening / stats / downloads / local / video`，**未捕获异常 0 条**。
- 说明：设备上此前看到的「一屏中文节目封面」是 3 个站外订阅（`ext-y6euav`、`ext-1v4hmlm`、`ext-10uv12l`）在
  3 个节目里循环铺墙，不是电台台标串台；点任一格都落到 `feed.xyzfm.space` 是因为封面/名来自同一订阅记录。
  该项不是主题回归，不改代码。





### 39.9 单集页大封面只看 show.artwork，节目图在单集上时退成首字母

- 预览实测 demo 的 SmartLess：播放页封面 URL 已指向 simplecast 的 480 档图，单集页同样的位置却是一块紫渐变 + 字母 S。
- 根因分层：`paintEpisodeMobile()` 用 `coverHTML(show, 'mp-epart', 128)`，只认 `show.artwork`；
  播放页在 `mtPlayerSync()` 里早就写了「show → cat → ep.img → 该节目任意一集 img」四级回落，单集页没有这层。
  `showByKey` 返回的目录/订阅记录可以没有 artwork，而当前单集或同节目其他单集有图。
- 修法：`const epArt = (ep && ep.img) || show.artwork || (episodesOf(show).find(item => item && item.img) || {}).img || ''`，
  再 `coverHTML(Object.assign({}, show, { artwork: epArt }), 'mp-epart', 132)`；按门禁规格统一到 132，
  插入后把 `.mp-epart img` 的 `loading` 改成 `eager`（首屏主图不能停在 lazy 的首字母帧）。
- 验证：预览 DOM 里 `.mp-epart` 已出现 `<img src="…/300x300/sxm-cover-smartless…">`（`data-px="132"`，`z-index:1`，盒子 132×132），
  不再只有 `<span>S</span>`；桌面预览图偶发 `complete=false` 是浏览器侧 simplecast 拉取慢，非结构问题。
- 守卫：`test_mobile_shell_guards.py::test_episode_page_cover_falls_back_to_episode_art`；
  `check_mobile_ui --only=ctpar` 的「单集封面 132」仍然 21/21 通过。

### 39.10 单集页时长消失：`01:03:29` 被 Number() 吃掉

- 真机（17:20 APK）修前：SmartLess 单集页元信息只有「SmartLess · 26 天前」；修后「SmartLess · 26 天前 · 63 分钟」。
  节目页行也从「4 周前」变成「4 周前 · 63 分钟 / 68 分钟 / 40 分钟」。
- 根因：`site/catalog.json` 的 `latest[].duration` 是 `01:03:29` 这种 RSS 时间串；
  `21` 的 `mpDur` / `queueDur` / `mtDlDuration` 都用 `Number(sec)`，得到 NaN → 0 → 返回空串。
  `01` 的 `parseFeed` 也完全没有读 `<itunes:duration>`，新拉 feed 同样没有时长。
- 修法：
  - `21` 增 `mtSeconds(value)`：`HH:MM:SS` / `MM:SS` / 秒数统一成秒；`mpDur`、`queueDur`、`mtDlDuration` 全部改走它。
  - `01` 增 `parseDurationText(raw)`，`parseFeed` 给每个 item 写 `duration: parseDurationText(<itunes:duration>)`。
- 验证：预览 `mp-epsub` 输出 `SmartLess · 26 天前 · 63 分钟`；真机 17:20 单集页与节目页均显示 63 分钟。
- 守卫：`test_mobile_shell_guards.py::test_duration_accepts_rss_time_strings`。

### 39.11 首页行时长：格式从「63 分钟」改回原型的「63:29」，并修掉右缘溢出

- 原型 `app.js` 的 `fmt(sec)` 是 `分钟:秒`（`54:00`，超过一小时也不进位成 `1:03:29`）；
  `mpDur` 只用于节目页行内、队列、下载等中文语境。
- 之前 `mpRow` 用 `mpDur(item.duration)` 渲染成「1 小时 43 分」，既不是原型格式，
  又比宿主给 `.mp-rowsep` 的 24px chevron 盒子宽，文字从右缘溢出屏幕（真机/预览都可见）。
- 修法：
  - `21` 增 `mpClock(value)`：`Math.floor(sec/60) + ':' + 两位秒`；`mpRow` 改用它。
  - `themes/cover-tint.css` 显式覆盖宿主 `player-mobile.css` 的 `.mp-rowsep {display:grid; width:24px}`：
    `display:flex; width:auto; min-width:0; justify-content:flex-end`，恢复原型自然宽度。
- 预览实测：`["63:29","61:02","103:06","67:54","73:44"]`，每行右缘都落在 `390-20=370`，不再溢出。
- 门禁：`check_mobile_ui --only=ctpar` 新增「首页行右缘时长用自然宽度、贴右 20」，
  用探针造 `.mp-row` + `.mp-row-main` + `.mp-rowsep` 量 `display / scrollWidth / right`，22/22。



### 39.12 电台墙每格多挂一行「aac · information」

- 原型电台墙只有 **big** 档（2/3 栏）才画 `.mp-rnow`（现在播的那档）；mid / small 格只留台名。
  原型的 `.wall [data-wall].mp-rrow .mp-rnow { display:none }` 是按宿主 `.wall > .wall-cells` 写的。
  应用墙的根类名是 `.mp-wall`，这条规则不命中，主题又默认把 `.mp-rnow` 写成 `display:block`，
  结果 mid 档每个 95pt 小格都挂一行 `aac · information`，整面墙像噪点。
- 修法（`themes/cover-tint.css` §电台墙）：默认 `display:none`；`[data-density="big"]` 才 `display:block`；
  tiny 仍按原型整块连台名一起隐藏。
- 预览实测：105 个台，density `mid`，`mp-rnow` 的 computed `display:none`，台名正常显示；
  `pv-radio5.png` 与 `proto2-radio.png` 的格子只剩台标 + 台名。
- 门禁：`check_mobile_ui --only=ctpar` 新增「电台 mid/small 格不画第二行（big 才露现在播）」，用真实电台墙量 `data-density` 与 computed display，23/23。


### 39.13 真机底栏：左圆钮的命中区是 y≈1765，不是 1560

- 之前真机一直没进过电台页，原因不是路由坏了，是点错了位置：1080×1920 的底栏三格中心在 `y≈1765`，
  `tap(100,1560)` 落在播放胶囊上方的空白，底栏不会展开。
- 复测：`tap(100,1765)` 后底栏从「左圆钮 + 胶囊 + 右圆钮」展开成「播客 / 电台 / 搜索」三格；
  再 `tap(540,1765)` 进电台，12 秒后目录返回 105 个台，mid 档每格只有台标 + 台名，
  `.mp-rnow` 不出现，与 `proto2-radio.png` 一致。截图：`device20-dock.png`、`device20-radio2.png`。
- 结论：底栏 / 电台这层无需改代码；`device19-dock.png` 的「点了没反应」是坐标问题。

### 39.14 目录没取到时发现页把节目都写成「播客」：清单自带分类

- 触发条件：`site/catalog.json` 拉取失败或还没到时，`app.builtinShows` 由 `site/shows.json` 初始化；
  `04` 原来写死 `language: ''`、`categories: []`，`showCategoryText()` 只能回落到泛称「播客」，
  发现页榜单/合集于是全变成「播客」，而原型是「科技 / 设计 / 新闻 / 商业」。
- 修法：
  - `site/shows.json` 每条补 `categories` 与 `language`（14 条有 feed + Pragmatic Engineer 占位，共 15 条），值取自 `site/catalog.json`，不另造分类。
  - `04-local-audio-plugin-host.js` 初始化改成保留清单字段：
    `language: s.language || ''`、`categories: Array.isArray(s.categories) ? s.categories.slice() : []`。
  完整目录到达后 `mergeCatalog` 仍以目录为准，不会覆盖成清单值。
- 守卫：`test_mobile_shell_guards.py::BuiltinShowFallbackMetaTests` 两条（15 条全有分类/语言；`04` 不再清空）。
- 影响：只在目录不可用时生效；正常在线状态显示不变。

### 39.15 本地页三行门禁补齐

- 原型 `local()` 是 3 个文件：`30 分钟 · 已转写`、`46 分钟 · 待转写`、`10 分钟 · 待转写`；
  门禁原来只种 2 条，行高/删除后的落盘只覆盖到两行。
- 修法：`check_mobile_ui` 的 `localrows` 组补第三条 `通勤随手记`（611 秒），断言 3 行、第三行 `10 分钟 · 待转写`；
  点第一行 × 后断言剩 2 行且 `myt-local` 落盘为 `local-b, local-c`。
- 结果：`node scripts/check_mobile_ui.mjs --only=localrows` 9/9；全量 `run_tests.sh` 54 Python + 8 Node 仍绿。
### 39.16 视频页：从桌面壳改成原型 video() 的 16:9 舞台

- 修前（`app18-video-data.png`）：`#page-video` 还是桌面结构——`VIDEO EPISODE` + 红色「← 返回」按钮 + `card-pad` 包 `video`；上次播放记录指向的本地文件被删后，页面仍读 `myt-video-ep` 里的旧标题，显示「Studio Session」并弹「这个本地视频文件不见了」。
- 根因两层：
  1) `renderVideo()` 无条件 `saved || local`，本地记录没有回 `app.local` 核对；
  2) 手机壳没有 video 分支，宿主桌面页直接露出来；cover-tint 早就写了 `.vid-stage/.vid-play/.vid-badge`，但页面里没有这些节点。
- 修法：
  - `07` 抽 `currentVideoEp()`：本地记录必须按 `id` 或 `localPath` 在 `app.local` 里复核；找不到就退回当前列表第一条，不再拿旧标题硬播。`renderVideo()` 改用该函数；无源时清旧 `src` 而不是写 `src=''`（空串会被解析成页面地址并触发 error）。
  - 打开视频单集时 `myt-video-ep` 多存 `showKey`，下载芯片能找回原节目。
  - `21` 新增 `paintVideoMobile()`：真实 `#localVideo`、`#videoCues` 原节点搬进 `.vid-stage`（不重建，src/ASR 会话不丢）；补标题、`节目 · 时间 · 时长`、分享/下载视频/字幕样式三芯片、三行字幕和说明卡。未播放时收起原生 controls，只留原型 58pt 播放键；第一次播放后交回原生进度/音量/全屏。
  - `themes/cover-tint.css` 只对手机隐藏 `#page-video` 的 page-head/card/说明块，补舞台 video 铺满、徽章/播放键层级、`.vid-title` 12px/20px 外边距、`.vid-tx` 去掉宿主圆角卡。
- 验证：预览 `pv-video-real3.png` 与 `proto3-video.png` 对齐；门禁 `check_mobile_ui --only=videopage` 10/10，含「失效记录不硬播」「16:9」「三芯片」「字幕无卡片」「无横向溢出」。

### 39.17 新 release 包装机与回归复核

- 新包 `app-x86_64-release.apk`（63,679,946 B / 2026-12-09 0:18:52）已安装到 MuMu（Android 15，1080×1920）；
  `build.rs` 时间戳 0:16:59 早于打包，前端资源重新嵌入，未沿用旧 `.so`。
- 冷启首页与底栏展开正常：`device21-home.png`、`device21-dock.png`；`tap(100,1765)` 仍能展开「播客 / 电台 / 搜索」三格。
- 回归：`run_tests.sh` 54 Python + 8 Node 全绿；`check_cover_tint_parity --strict` 原型 721 / 实现 790 / 共有 356，
  属性缺 240（真缺仍 19，均为有意不补的宿主 dock/mini 条），值差 8 全为已知结构差异，未解释 0。
- 视频页仍只有浏览器预览与门禁证据（`pv-video-real3.png`、`videopage` 10/10）；真机没有带视频的单集，待补视频源后复核。

### 39.18 真机视频页：单集页「视频」芯片必须把当前这一集带进视频页

- 真机复现路径：本地 RSS 一条 `video/mp4` 单集 → 单集页「视频」芯片 → 视频页，页面显示「还没有可播放的视频」。
- 根因：`21-mobile-shell.js` 的单集页芯片只写 `data-route="video"`，07/10 的 `data-route` 处理器只 `navigate('video')`，不写 `state.videoEp`；
  `currentVideoEp()` 只能回落到本地视频列表，外部视频自然拿不到，页面就空了。
- 修法：芯片改成 `data-open-video-ep data-key="show.slug" data-ep="ep.id"`，由 `10` 的既有处理器写 `state.videoEp + myt-video-ep` 后再跳视频页；
  下载芯片、分享芯片和桌面视频按钮本来就走这条，行为一致。
- 守卫：`test_mobile_shell_guards.py::VideoChipRouteTests`（42 条）禁止 `data-route="video"`、要求 `data-open-video-ep` + key/ep。
- 真机复核：`device22-ep-forvideo.png`（单集页芯片）、`device22-video-fixed.png`（视频页标题「门禁视频：三秒蓝场」+ 节目/时间/时长 + 三芯片 + 字幕空态）；
  mp4 本身是 `http://127.0.0.1`，release 的 `usesCleartextTraffic=false` 所以画面报地址失效，属于测试源限制，不是页面丢失。
- 清理：测试订阅已取消（`device22-clean3.png`），库恢复 3 个订阅 + 封面墙（`device22-wallback2.png`），本地 feed 服务与 adb reverse 已停止。
- 新包：`app-x86_64-release.apk` 63,679,946 B / 2026-12-09 2:22:50；全量 `run_tests.sh` 54 Python + 8 Node 全绿。

### 39.19 真机 HTTPS 视频实播 + 不足一分钟的时长

- 为了排除「HTTP 被 release 拦」的夹具干扰，另建 `feed3.xml`（`itunes:duration 00:20`、enclosure 指 MDN 的 `flower.mp4`）在真机重新订阅。
  点视频页播放后画面真实出帧（`device23-video3.png`），再点舞台出现原生控制条（`0:00 / 0:05`、进度、音量、全屏、更多，`device23-video4.png`）；证明舞台、铺满、层级和真实播放都成立。
- 同时暴露 `mpDur(20)` 被 `Math.round(20/60)` 舍入成「0 分钟」，单集页/视频页都写「9 小时前 · 0 分钟」，看起来像没读到时长。
  修法：`mpDur` 在 `n < 60` 时直接 `n + ' 秒'`；守卫 `test_short_duration_is_not_rounded_to_zero_minutes`。
- 复核：`device24-show.png`（20 秒）、`device24-video.png`（20 秒 + 三芯片）、`device24-video2.png`（同一条公网视频在 2:41 新包里继续播放）。
- 包：`app-x86_64-release.apk` 63,679,946 B / 2026-12-09 2:41:18；`test_mobile_shell_guards.py` 43/43，全量 `run_tests.sh` 54 Py + 8 Node，`check_mobile_ui` 306/0。
- 测试订阅再次取消（`device24-clean.png`），HTTP 服务与 `adb reverse` 已停止；库回到 3 个订阅。

### 39.20 下载页数据态：从宿主旧列表换成原型 downloads()

- 旧空态（`app6-downloads.png`）：汇总「0 B / 0 个单集 · 0 个节目 · 上限 8 GB」，正文「还没有下载到本机的单集…」，没有底部信息卡；
  有数据时走列表页的 `.mp-lrow`（96 封面 + 日期分组），和原型 `downloads()` 的 48 封面 `.mp-row` 差一整代。
- 现在汇总改「0 MB」/ 已完成容量 GB，副行只写「N 集 · 文字稿随单集一起存」；空态文案、底部信息卡、左对齐的「全部删除」都按原型。
- 行改 `data-open-episode` 的 `.mp-row`：48 封面、两行标题、右缘 ×；已完成写「已下载 · 51.2 MB」，进行中读 05 层 `downloadProgress` 写「下载中 62% · 17 MB」+ `dl-bar`。
- 数据造法：浏览器门禁用 `window.__mtShell.app.offline` 种 2 条完成记录（51.2 / 38.4 MB），`downloadProgress` 种 1 条 62% 记录，跑完还原。
- 验证：`pv-dl-empty.png` / `pv-dl-list3.png` 与 `proto2-downloads.png` 结构对齐；`me` 组 27/27，`test_mobile_shell_guards.py` 44/44。
- 守卫：Python 守空态文案、0 MB、48 封面 mp-row、进行中读 downloadProgress、`全部删除` 不带集数后缀；CSS 守左对齐 20 与 `flex: none`。

真机复核时又抓到一个只在「空装载入」出现的空白页：`const cur = mtPcCurrent();` 在 `state.current` 为空时返回 `null`，下一行读 `cur.ep` 直接抛 `TypeError`，`host.innerHTML` 根本没写，下载页只剩返回栏与迷你条（`d25e.png`）。改成 `const cur = mtPcCurrent() || {}` 后，`pv-dl-empty2.png` 与 `d26a.png`（release 4:12 包）都恢复汇总卡、空态与信息卡。
- 用真机真实下载一集验证数据态：`d26h.png` 显示 `0.03 GB / 1 集 · 文字稿随单集一起存`、48 封面行、「已下载 · 27.8 MB」、右缘 ×、小软钮「全部删除」、信息卡；点 × 后 `d26i.png` 回 `0 MB` 空态并提示「已删除这个下载」。
- 守卫补 `test_mobile_shell_guards.py` 一条：下载汇总前必须是 `const cur = mtPcCurrent() || {}`，避免空装载入再白屏。
- 汇总容量的口径也对齐原型：`total` 只累加 `x.size`（音频），不再把 `transcriptSize` 加进已用容量——「文字稿随单集一起存」写的是策略，不等于占用量要算两份。守卫钉住 `bytes += Number(rec.size) || 0;`。
- 最终门禁：`run_tests.sh` 54 Python + 8 Node 全绿；`check_mobile_ui` **310 通过 / 0 失败**；`check_cover_tint_parity --strict` 值差 8 全 known、未解释 0。release APK `63,679,946 B / 4:25:31` 已装 MuMu，空态与真实下载数据态均复核，测试下载已删除。
### 39.21 设置页「下载与存储」值改回原型口径

- 原型设置行写 `dlDone.length ? 'N 集 · X.X GB' : '0 集'`；实现一直是宿主 `fmtBytes` 拼的「已用 0 B」，和下载页 `0 MB / N 集` 两套口径。
- 现在 `mtSettingValue('downloads')` 空态写 `0 集`，有完成项写 `N 集 · X.X GB`，体积只算音频 `size`；`d28.png` 真机（release 4:33）已显示「0 集」。
- 守卫：`test_mobile_shell_guards.py` 钉住 `if (!entries.length) return '0 集';` 与 `return entries.length + ' 集 · '`，再钉 `bytes += Number(rec.size) || 0;`。
- `check_mobile_ui --only=settings` 3/0；全量随后复跑。
- 同时把「外观」行的主题名去掉 ` · 手机` 后缀：原型写 `封面染色`，实现写 `封面染色 · 手机`，宽度和文案都不对。现在 `d29.png` 上九行值全部与原型 settingsScreen 一致（播放 / 文字稿 / 封面染色 / 3 个节目 / 0 集 / 已配置 / 内置插件 / 自动备份 开 / 1.2.0）。
- 最终复跑 `check_mobile_ui` **310 通过 / 0 失败**；`run_tests.sh` 54 Python + 8 Node 全绿；`check_cover_tint_parity --strict` 值差 8 全 known、未解释 0。
- 关于原型 `plugin()`（「学习卡片」4 张词卡）：原型源码自己写明这是**不执行插件脚本的空壳**，真机页面由插件清单授权后渲染；本仓库内置 study 插件的真实页是「学习中心」仪表盘，不是这 4 张 mock 词卡。`#/plugin/study/study` 只在 Tauri 壳里有注册页，浏览器预览恒为「插件页面不存在」，因此这一屏不作为 1:1 像素目标，也不伪造词卡数据。

### 39.22 两墙的分段条：不再「点一下标签换一副长相」

- 用户截图（播客墙「节目/单集/主播」、电台墙「全部/收藏/新闻/音乐/谈话」）指出逐项点过去不和谐。实测 375 宽下电台容器 `x=16 y=104 w=343 h=38`，五枚 chip 各 `67×32`（等宽），**尺寸本身不是跳动源**。
- 真机逐项点出根因：分段条的视觉规则全挂在 `:has(.mp-wall)` 上。切到 **收藏空态 / 单集没集 / 主播没信息 / 某个分类没台** 时墙容器消失，整排立刻退回宿主的一排小胶囊——选中白胶囊、其余蓝胶囊、宽度和间距全换一套（`r5.png` 收藏空态、`t1.png` 单集空态）。这就是「各点一遍很不和谐」。
- 修法：把分段条的外框、3px 内衬、`16px` 外边距、`r-md` 圆角、22% 白底选中态、`r-sm` 内角、等分 chip 全部挂到 **`.mp-chips.mp-seg`**；`:has(.mp-wall)` 只保留绝对定位（`top:80px` / `left/right:16px`），无墙时 `margin:0 16px` 走文档流。播客墙与电台墙都打这个标记，空态与有墙是同一副长相。
- 电台分类的空结果也不再永远转圈：目录已回来（`rows.length > 0`）但该分类没台时写「这个分类下还没有电台」，收藏写「还没有收藏的电台」；只有目录真没回来（`!dirLoaded`）才重试 `radioWallRetry`。真机 `n6.png` 谈话空态、`n4.png` 收藏空态均为分段条 + 明确空态。
- 单集空态文案改成「这些节目还没有可播放的单集。」——墙里明明有节目，旧文案「还没有订阅」与画面矛盾（`n16.png` 复核），`t1.png` 旧态。
- 门禁：新增 `check_mobile_ui`「分段条无墙（空态/空分类）仍是暗底等分」——临时摘掉墙量真实 DOM，断言 `x=16 / w=W-32 / h=38`、chip 等宽、`radius=10px`、选中 `rgba(255,255,255,0.22)`、未选中透明；`test_mobile_shell_guards.py` 新增 3 条（视觉不许挂 `:has(.mp-wall)`、空分类不许永久 spinner、两墙都带 `mp-seg`，现 **47/47**）。
- 最终门禁：`check_mobile_ui` **311 通过 / 0 失败**；`run_tests.sh` **54 Python + 8 Node** 全绿；`check_cover_tint_parity --strict` 值差 8 全 known、未解释 0。release APK `63,679,946 B / 2026-12-09 05:51:37` 已装 MuMu；真机复核 `n3.png`（有墙五等分）、`n4.png`（收藏空态）、`n6.png`（谈话空态）、`n13.png` / `n16.png`（单集空态与文案）、`n14.png`（主播空态）。

### 39.23 内置节目染色补齐 + 其余 chip 行扫描

- 用户要求继续收尾标签问题后，顺着「点一遍看观感」把 `themes/cover-tint.css` 里所有 `:has(` 重新过了一遍：除墙布局 / bleed / 左滑 / 底栏外，没有第二种「内容不在就换 chip 长相」的规则。发现页分类、榜单浮层地区/分类、搜索 tabs、节目页与单集页芯片、收听/设置芯片都在空态照常渲染，统一走宿主 `.mp-chip` 胶囊，和原型一致。
- 同时抓到 14 个已发布节目里缺一条染色映射：`the-aspiring-psychologist-podcast` 没有 `c1`，采样跨域封面失败就整屏回落主题默认 `#1E3E59`。它的封面主簇是 `#10B0B0` 青绿，钳暗后补 `#0C4A4A`；真机 `a4.png` 的节目页 bleed / 正文底色都由蓝换成深青，与封面同色系。
- 守卫新增 `CoverTintPaletteTests`：`feeds.json` 里所有 `publish: true` 的 slug 必须都在 `CT_BUILTIN_TINT` 里，且 c1 最大通道不超过 `0x7A`（暗色主题下发灰）。顺手把 `smartless` 的裸键改成带引号，正则能完整解析。`test_mobile_shell_guards.py` 现 **48/48**。
- 门禁：`check_mobile_ui` **311 通过 / 0 失败**；`run_tests.sh` **54 Python + 8 Node** 全绿；`check_cover_tint_parity --strict` 值差 8 全 known、未解释 0。
- release APK `63,679,946 B / 2026-12-09 07:11:51` 已装 MuMu；搜索进入 The Aspiring Psychologist 节目页复核 `a4.png`。分段条修复仍以 §39.22 的真机截图 `n3/n4/n6/n13/n14/n16` 为准。
