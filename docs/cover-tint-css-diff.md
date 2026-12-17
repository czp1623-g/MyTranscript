# cover-tint：原型 CSS vs 实现（声明级差异）

规格来源：`prototypes/cover-tint-2026/theme.css` + `screens.css`（vendored 到 `themes/vendor/cover-tint-2026/`，哈希见 `SOURCE.json`）。

- 原型选择器（去掉演示板外壳后）：**735**
- 实现选择器：**840**
- 两边都有：**379**；实现缺失：**356**；实现多出（宿主适配层）：**461**
- 同名选择器下：属性缺失 **230**（其中宿主基础层已提供 **103**，宿主声明值不同 **48**，应用标记里没有该类名 **24**，手机不可见/全局继承 **55**，主题真正缺 **0**）、属性多出 **192**、**值不同 12**（其中已知结构差异 12，未解释 0）

### 1.1 已判定为结构差异（不是漂移，改动会与宿主冲突）

| 选择器 | 属性 | 原型 | 实现 | 判定 |
| --- | --- | --- | --- | --- |
| `.me-head` | `padding` | `58px 20px 14px` | `8px 0 14px` | 主题把顶栏让给宿主 #mtHomeHead（头像/设置在同一行），页面内从统计卡开始；原型是整页自带 58px 头部。改它会与宿主顶栏叠成两层。 |
| `.me-month` | `margin` | `0 20px 16px` | `0 0 16px` | 宿主 #page-me 已经有 padding: 0 20px（桌面遗留的页内留白）；主题再写 20 会叠成 40，卡片比四宫格窄 40、行图标整体右移 20（真机反馈「有的选项一直没对齐」）。 |
| `.me-sec` | `margin` | `16px 20px 0` | `16px 0 0` | 同上：#page-me 让出左右 20 之后，分组卡不再自带 20，否则与月卡/四宫格错位。 |
| `.mp-setpane-title` | `margin` | `2px 20px 8px` | `2px 0 8px` | 设置二级页标题挂在本应用已经缩进 14 的面板里，再自带 20 就落到 54（卡片内缘 34）；横向归零后标题与卡片外缘同为 20。原型的 20 是相对整屏写的，这里相对面板。 |
| `.ms-top` | `padding` | `56px 16px 12px` | `0 16px` | 原型搜索页整页从屏幕顶开始、自带 56px 上留白；本应用该页挂在 body.mt-search-mode #page-search 里，沉浸式改造后由页面自己让出 safe-t + 12（≈56.8），顶行再补上边距就成了两遍（字段行/分类条会比原型低 19-21px）。 |
| `.mt-home-kicker` | `padding` | `0 20px` | `0 4px 0 0` | 副标题在宿主 .mt-tb-big 里，而 .mt-tb-big 已经给了左 20（原型 .hdr-sub 是 .hdr 的直接子元素，那 20 只吃一次）；这里再写 20 会让副标题左缘落到 40——真机实测 40.3dp，原型 17.5–20dp。实现取 0 4px 0 0：左缘由父级给 20，右侧补 4 让右缘同为 370。 |
| `.mt-pcs-panel` | `background` | `var(--glass)` | `linear-gradient(180deg, rgba(6, 10, 16, .58) 0, rgba(6, 10, 16, .74) 100%)` | 浮层的观感规格是原型的 .msheet-panel（深纱渐变、22px 底距、拖柄 + 大标题 + 关闭键），不是 .mt-pcs-panel 那层白玻璃；两者同名不同用途。 |
| `.mt-pcs-panel` | `padding` | `6px 8px 34px` | `0 16px calc(22px + var(--safe-b, 0px))` | 同上：底距按 .msheet-panel 的 22px + 安全区，内容左右 16px。 |
| `.mt-pcs-panel` | `border-radius` | `var(--ct-r-lg) var(--ct-r-lg) 0 0` | `20px 20px 0 0` | 同上：圆角等于 --ct-r-lg（20px），与 .msheet-panel 一致。 |
| `.mt-pcs-row` | `min-height` | `52px` | `54px` | 行高按真机触控 54px（原型 .mt-pcs-row 写 52px，但本应用每行带 30px 图标）。 |
| `.mt-pcs-row` | `padding` | `0 14px` | `11px 14px` | 行内上下 11px 让图标与文字居中，原型竖排 0 是因为它只有纯文字行。 |
| `.mt-pcs-row` | `border-radius` | `var(--ct-r-md)` | `0` | 本应用把九行装进一张 .mt-pcs-list 卡（原型的 .msheet 列表也是一张卡 + 分隔线），所以行本身不圆角。 |

## 1. 值不同（最该先修：看着「差不多」但数值已经漂了）

| 选择器 | 属性 | 原型 | 实现 |
| --- | --- | --- | --- |

## 2. 主题缺的属性（原型规矩没写进主题）

### 2.1 主题真正缺（宿主基础层也没有）：0 条

| 选择器 | 属性 | 原型值 |
| --- | --- | --- |

### 2.2 应用标记里没有这个类/ID：24 条（原型专用选择器，匹配不到节点）

| 选择器 | 属性 | 原型值 |
| --- | --- | --- |
| `.dl-sum` | `display` | `flex` |
| `.dl-sum` | `align-items` | `center` |
| `.dl-sum` | `justify-content` | `space-between` |
| `.dl-sum` | `gap` | `12px` |
| `.me-head` | `justify-content` | `space-between` |
| `.mini-back15` | `border` | `0` |
| `.mini-back15` | `padding` | `0` |
| `.mini-cover .mini-cover-art` | `width` | `100%` |
| `.mini-cover .mini-cover-art` | `height` | `100%` |
| `.mini-step` | `border` | `0` |
| `.mini-step` | `background` | `none` |
| `.mini-track .progress i` | `border-radius` | `2px` |
| `.mp-chost` | `white-space` | `nowrap` |
| `.mp-chost` | `overflow` | `hidden` |
| `.mp-chost` | `text-overflow` | `ellipsis` |
| `.mp-cname` | `white-space` | `nowrap` |
| `.mp-cname` | `overflow` | `hidden` |
| `.mp-cname` | `text-overflow` | `ellipsis` |
| `.mp-crow` | `display` | `flex` |
| `.mp-crow` | `align-items` | `center` |
| `.mp-crow` | `touch-action` | `manipulation` |
| `.mt-tb-big` | `display` | `flex` |
| `.mt-tb-big` | `align-items` | `center` |
| `.mt-tb-big` | `justify-content` | `space-between` |

### 2.3 手机不可见 / 宿主全局继承：55 条（`cursor`、滚动条、点按高亮）

| 选择器 | 属性 | 原型值 |
| --- | --- | --- |
| `.me-row` | `cursor` | `pointer` |
| `.mini-back15` | `cursor` | `pointer` |
| `.mini-play` | `cursor` | `pointer` |
| `.mini-step` | `cursor` | `pointer` |
| `.mobile-bottom button` | `cursor` | `pointer` |
| `.mp-btn` | `cursor` | `pointer` |
| `.mp-chap` | `cursor` | `pointer` |
| `.mp-chap.empty` | `cursor` | `default` |
| `.mp-chart-hit` | `cursor` | `pointer` |
| `.mp-chip` | `cursor` | `pointer` |
| `.mp-chips` | `scrollbar-width` | `none` |
| `.mp-collect-cell` | `cursor` | `pointer` |
| `.mp-crow` | `-webkit-tap-highlight-color` | `transparent` |
| `.mp-epbtn` | `cursor` | `pointer` |
| `.mp-epcard` | `cursor` | `pointer` |
| `.mp-epchips` | `scrollbar-width` | `none` |
| `.mp-epmore` | `cursor` | `pointer` |
| `.mp-hscroll` | `scrollbar-width` | `none` |
| `.mp-live-btn` | `cursor` | `pointer` |
| `.mp-ncard` | `cursor` | `pointer` |
| `.mp-ncard` | `-webkit-tap-highlight-color` | `transparent` |
| `.mp-pcell` | `cursor` | `pointer` |
| `.mp-pcell` | `-webkit-tap-highlight-color` | `transparent` |
| `.mp-podartbox` | `cursor` | `pointer` |
| `.mp-podmore` | `cursor` | `pointer` |
| `.mp-qcard` | `cursor` | `pointer` |
| `.mp-qdrag` | `cursor` | `grab` |
| `.mp-qnow-play` | `cursor` | `pointer` |
| `.mp-qrow` | `-webkit-tap-highlight-color` | `transparent` |
| `.mp-qx` | `cursor` | `pointer` |
| `.mp-row` | `cursor` | `pointer` |
| `.mp-rrow` | `cursor` | `pointer` |
| `.mp-rrow` | `-webkit-tap-highlight-color` | `transparent` |
| `.mp-setrow` | `cursor` | `pointer` |
| `.mp-step` | `cursor` | `pointer` |
| `.ms-back` | `cursor` | `pointer` |
| `.ms-cancel` | `cursor` | `pointer` |
| `.ms-term` | `cursor` | `pointer` |
| `.ms-x` | `cursor` | `pointer` |
| `.mt-back` | `cursor` | `pointer` |
| `.mt-ib` | `cursor` | `pointer` |
| `.mt-pc-artbox` | `cursor` | `pointer` |
| `.mt-pc-btn` | `cursor` | `pointer` |
| `.mt-pc-chips` | `scrollbar-width` | `none` |
| `.mt-pc-close` | `cursor` | `pointer` |
| `.mt-pc-more` | `cursor` | `pointer` |
| `.mt-pc-play` | `cursor` | `pointer` |
| `.mt-pc-seek` | `cursor` | `pointer` |
| `.mt-pcs-panel` | `scrollbar-width` | `none` |
| `.mt-pcs-row` | `cursor` | `pointer` |
| `.mt-pcs-row` | `-webkit-tap-highlight-color` | `transparent` |
| `.mt-rd-ib` | `cursor` | `pointer` |
| `.mt-rd-item` | `cursor` | `pointer` |
| `.mt-rd-tab` | `cursor` | `pointer` |
| `.vid-play` | `cursor` | `pointer` |

### 2.4 宿主基础层已提供且值相同：103 条（不按漂移处理）

| 选择器 | 属性 | 原型值 | 宿主值 |
| --- | --- | --- | --- |
| `.me-head` | `align-items` | `center` | `center` |
| `.me-row` | `display` | `flex` | `flex` |
| `.me-row` | `align-items` | `center` | `center` |
| `.me-row` | `width` | `100%` | `100%` |
| `.me-row` | `text-align` | `left` | `left` |
| `.mini-back15` | `background` | `none` | `none` |
| `.mini-back15` | `display` | `grid` | `grid` |
| `.mini-back15` | `place-items` | `center` | `center` |
| `.mini-info small` | `white-space` | `nowrap` | `nowrap` |
| `.mini-info small` | `overflow` | `hidden` | `hidden` |
| `.mini-info small` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mini-info strong` | `white-space` | `nowrap` | `nowrap` |
| `.mini-info strong` | `overflow` | `hidden` | `hidden` |
| `.mini-info strong` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mini-play` | `display` | `grid` | `grid` |
| `.mini-play` | `place-items` | `center` | `center` |
| `.mini-step` | `display` | `grid` | `grid` |
| `.mini-step` | `place-items` | `center` | `center` |
| `.mini-track .progress` | `overflow` | `hidden` | `hidden` |
| `.mini-track .progress i` | `display` | `block` | `block` |
| `.mini-track .progress i` | `height` | `100%` | `100%` |
| `.mini-track small` | `text-align` | `right` | `right` |
| `.mm-stats` | `display` | `grid` | `grid` |
| `.mobile-bottom` | `display` | `flex` | `flex` |
| `.mp-chart` | `display` | `flex` | `flex` |
| `.mp-chart` | `flex-direction` | `column` | `column` |
| `.mp-chips` | `display` | `flex` | `flex` |
| `.mp-chips` | `overflow-x` | `auto` | `auto` |
| `.mp-collect-b` | `margin-top` | `10px` | `10px` |
| `.mp-collect-s` | `margin-top` | `2px` | `2px` |
| `.mp-hscroll` | `display` | `flex` | `flex` |
| `.mp-hscroll` | `overflow-x` | `auto` | `auto` |
| `.mp-qmeta` | `white-space` | `nowrap` | `nowrap` |
| `.mp-qmeta` | `overflow` | `hidden` | `hidden` |
| `.mp-qmeta` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mp-qnow` | `display` | `flex` | `flex` |
| `.mp-qnow` | `align-items` | `center` | `center` |
| `.mp-qnow-text b` | `white-space` | `nowrap` | `nowrap` |
| `.mp-qnow-text b` | `overflow` | `hidden` | `hidden` |
| `.mp-qnow-text b` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mp-qrow` | `display` | `flex` | `flex` |
| `.mp-qrow` | `align-items` | `center` | `center` |
| `.mp-rec-foot` | `display` | `flex` | `flex` |
| `.mp-rec-foot` | `align-items` | `center` | `center` |
| `.mp-rec-foot` | `justify-content` | `space-between` | `space-between` |
| `.mp-rec-s` | `margin-top` | `2px` | `2px` |
| `.mp-rname` | `white-space` | `nowrap` | `nowrap` |
| `.mp-rname` | `overflow` | `hidden` | `hidden` |
| `.mp-rname` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mp-row` | `display` | `flex` | `flex` |
| `.mp-row` | `align-items` | `center` | `center` |
| `.mp-rprog` | `white-space` | `nowrap` | `nowrap` |
| `.mp-rprog` | `overflow` | `hidden` | `hidden` |
| `.mp-rprog` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mp-rrow` | `display` | `flex` | `flex` |
| `.mp-rrow` | `align-items` | `center` | `center` |
| `.mp-rrow` | `width` | `100%` | `100%` |
| `.mp-rrow` | `border` | `0` | `0` |
| `.mp-rrow` | `text-align` | `left` | `left` |
| `.mp-setrow` | `display` | `flex` | `flex` |
| `.mp-setrow` | `align-items` | `center` | `center` |
| `.mp-setrow` | `width` | `100%` | `100%` |
| `.mp-setrow` | `text-align` | `left` | `left` |
| `.ms-back` | `border` | `0` | `0` |
| `.ms-back` | `display` | `grid` | `grid` |
| `.ms-back` | `place-items` | `center` | `center` |
| `.ms-cancel` | `border` | `0` | `0` |
| `.ms-cancel` | `background` | `none` | `none` |
| `.ms-row` | `display` | `flex` | `flex` |
| `.ms-row` | `align-items` | `center` | `center` |
| `.ms-term` | `border` | `0` | `0` |
| `.ms-term` | `background` | `none` | `none` |
| `.ms-term` | `text-align` | `left` | `left` |
| `.ms-top` | `display` | `flex` | `flex` |
| `.ms-top` | `align-items` | `center` | `center` |
| `.ms-trychips` | `display` | `flex` | `flex` |
| `.ms-trychips` | `flex-wrap` | `wrap` | `wrap` |
| `.ms-trychips` | `gap` | `8px` | `8px` |
| `.ms-x` | `border` | `0` | `0` |
| `.ms-x` | `background` | `none` | `none` |
| `.mt-pc-grab` | `display` | `flex` | `flex` |
| `.mt-pc-grab` | `align-items` | `center` | `center` |
| `.mt-pc-grab` | `justify-content` | `space-between` | `space-between` |
| `.mt-pc-seek` | `touch-action` | `none` | `none` |
| `.mt-pcover` | `inset` | `0` | `0` |
| `.mt-pcover` | `display` | `flex` | `flex` |
| `.mt-pcover` | `flex-direction` | `column` | `column` |
| `.mt-pcs-panel` | `position` | `relative` | `relative` |
| `.mt-pcs-panel` | `width` | `100%` | `100%` |
| `.mt-pcs-panel` | `overflow-y` | `auto` | `auto` |
| `.mt-pcs-scrim` | `position` | `absolute` | `absolute` |
| `.mt-pcs-scrim` | `inset` | `0` | `0` |
| `.mt-rd-item` | `width` | `100%` | `100%` |
| `.mt-rd-item` | `text-align` | `left` | `left` |
| `.mt-rd-tabs` | `display` | `flex` | `flex` |
| `.mt-rd-title` | `white-space` | `nowrap` | `nowrap` |
| `.mt-rd-title` | `overflow` | `hidden` | `hidden` |
| `.mt-rd-title` | `text-overflow` | `ellipsis` | `ellipsis` |
| `.mt-rd-top` | `display` | `flex` | `flex` |
| `.mt-rd-top` | `align-items` | `center` | `center` |
| `.st-show-name` | `white-space` | `nowrap` | `nowrap` |
| `.st-show-name` | `overflow` | `hidden` | `hidden` |
| `.st-show-name` | `text-overflow` | `ellipsis` | `ellipsis` |

### 2.5 宿主有声明但值不同：48 条（需要人眼判定是否可见）

| 选择器 | 属性 | 原型值 | 宿主值 |
| --- | --- | --- | --- |
| `.me-head` | `display` | `flex` | `none` |
| `.mini-back15` | `width` | `34px` | `40px` |
| `.mini-back15` | `height` | `34px` | `40px` |
| `.mini-back15` | `border-radius` | `50%` | `999px` |
| `.mini-play` | `width` | `38px` | `40px` |
| `.mini-play` | `height` | `38px` | `40px` |
| `.mini-play` | `border-radius` | `50%` | `999px` |
| `.mini-player` | `position` | `absolute` | `fixed` |
| `.mini-player` | `z-index` | `45` | `65` |
| `.mini-player` | `left` | `12px` | `calc(var(--nav-rail) + 10px)` |
| `.mini-player` | `right` | `12px` | `10px` |
| `.mini-player` | `bottom` | `22px` | `calc(var(--nav-h) + var(--safe-b) + 8px)` |
| `.mini-step` | `width` | `34px` | `30px` |
| `.mini-step` | `height` | `34px` | `30px` |
| `.mini-step` | `border-radius` | `50%` | `8px` |
| `.mini-step` | `padding` | `0` | `6px` |
| `.mm-bars` | `display` | `grid` | `flex` |
| `.mm-stats` | `grid-template-columns` | `repeat(3, 1fr)` | `repeat(3, minmax(0, 1fr))` |
| `.mm-stats` | `gap` | `8px` | `14px` |
| `.mobile-bottom` | `padding` | `4px` | `6px 6px calc(24px + var(--safe-b))` |
| `.mobile-bottom` | `-webkit-backdrop-filter` | `blur(26px) saturate(180%)` | `none` |
| `.mobile-bottom` | `backdrop-filter` | `blur(26px) saturate(180%)` | `none` |
| `.mp-btn.big` | `flex` | `1` | `1 1 0` |
| `.mp-qrow` | `touch-action` | `manipulation` | `pan-y` |
| `.mp-rchev` | `flex` | `none` | `0 0 auto` |
| `.mp-rchev` | `display` | `flex` | `grid` |
| `.mp-rec-d` | `line-height` | `1.5` | `1.45` |
| `.mp-rrow` | `background` | `none` | `transparent` |
| `.mp-setchev` | `flex` | `none` | `0 0 auto` |
| `.ms-back` | `flex` | `none` | `0 0 auto` |
| `.ms-cancel` | `flex` | `none` | `0 0 auto` |
| `.ms-field` | `flex` | `1` | `1 1 auto` |
| `.ms-row` | `gap` | `10px` | `12px` |
| `.ms-term` | `flex` | `1` | `1 1 auto` |
| `.ms-term` | `padding` | `9px 0` | `6px 0` |
| `.ms-x` | `flex` | `none` | `0 0 auto` |
| `.ms-x` | `width` | `32px` | `40px` |
| `.ms-x` | `height` | `32px` | `40px` |
| `.ms-x` | `font-size` | `var(--fs-7)` | `18px` |
| `.mt-pcover` | `position` | `absolute` | `fixed` |
| `.mt-pcover` | `z-index` | `40` | `90` |
| `.mt-pcover` | `background` | `linear-gradient(180deg, rgba(0, 0, 0, 0.18) 0%, rgba(0, 0, 0, 0.42) 100%)` | `var(--bg)` |
| `.mt-rd-item` | `display` | `flex` | `grid` |
| `.mt-rd-item` | `align-items` | `flex-start` | `start` |
| `.mt-rd-item` | `border` | `0` | `1px solid var(--line)` |
| `.mt-rd-item` | `background` | `none` | `var(--surface-1, #fff)` |
| `.st-detail-row` | `gap` | `10px` | `8px` |
| `.st-detail-s` | `flex` | `none` | `0 1 auto` |

## 3. 原型有、实现没有整条规则

- `#mobileNav button`
- `.bleed`
- `.bleed .cover`
- `.bleed .cover.has-art .cover-img`
- `.bleed .cover::after`
- `.bleed .mp-podart`
- `.bleed .rs-logo`
- `.bleed .rs-logo::after`
- `.bleed.st`
- `.bleed.st .rs-logo`
- `.bleed.st .rs-logo::after`
- `.bleed:not(.st)`
- `.bleed:not(.st)::after`
- `.chart-anchors`
- `.chart-cats`
- `.chart-list`
- `.cover`
- `.cover > b`
- `.cover-img`
- `.cover.has-art::after`
- `.cover::after`
- `.crumb`
- `.ct-glass`
- `.dl-sum .mp-btn`
- `.dm-close`
- `.dm-head`
- `.dm-head span`
- `.dm-row`
- `.dm-row .dm-name`
- `.dm-row .dm-val`
- `.dm-row .mp-ic`
- `.dm-row:hover`
- `.dm-row:nth-child(2)`
- `.dm-row:nth-child(3)`
- `.dm-row:nth-child(4)`
- `.dm-row:nth-child(5)`
- `.dm-row:nth-child(6)`
- `.dm-rows`
- `.dock`
- `.dock .mt-ib`
- `.dock .mt-ib .mp-ic`
- `.dock[data-dock="tabs"]`
- `.eq`
- `.eq > i`
- `.eq > i:nth-child(1)`
- `.eq > i:nth-child(2)`
- `.eq > i:nth-child(3)`
- `.hdr`
- `.hdr .mp-chips`
- `.hdr .mp-chips .mp-chip`
- `.hdr .mp-chips .mp-chip.on`
- `.hdr .mt-ib`
- `.hdr .mt-ib .mp-ic`
- `.hdr > *`
- `.hdr-acts`
- `.hdr-row`
- `.hdr-sub`
- `.hdr::before`
- `.is-press.mp-pcard`
- `.live-dot`
- `.lv`
- `.lv .mp-live-bar`
- `.lv .mt-pc-ctl`
- `.lv .mt-pc-times`
- `.lv > *`
- `.lv > .mt-pc-close`
- `.lv-art`
- `.lv-art .mp-live-logo`
- `.lv-kicker`
- `.lv-next`
- `.lv-pulse`
- `.lv-pulse.d2`
- `.lv-sched`
- `.lv-sched-name`
- `.lv-sched-row`
- `.lv-sched-row .num`
- `.lv-sub`
- `.lv-title`
- `.lyr`
- `.me-grid`
- `.me-qi .mp-ic`
- `.me-row span`
- `.mini-back15 .mp-ic`
- `.mini-controls`
- `.mini-cover`
- `.mini-info`
- `.mini-main`
- `.mini-play .i-pause`
- `.mini-play .mp-ic`
- `.mini-play.playing .i-pause`
- `.mini-play.playing .i-play`
- `.mini-step .mp-ic`
- `.mini-track`
- `.mm-bars i.on`
- `.mm-stats > div`
- `.mobile-bottom button > em`
- `.mobile-bottom button > svg`
- `.mobile-bottom button em`
- `.mobile-bottom button svg`
- `.mobile-bottom button.active`
- `.mp-chart-sub`
- `.mp-chips::-webkit-scrollbar`
- `.mp-cmain`
- `.mp-cmain .cover`
- `.mp-collect-h`
- `.mp-crow:active`
- `.mp-ctext`
- `.mp-epbadges`
- `.mp-epcard > .eq`
- `.mp-epcard:active`
- `.mp-epchips::-webkit-scrollbar`
- `.mp-epmore .mp-ic`
- `.mp-hero:active`
- `.mp-hscroll::-webkit-scrollbar`
- `.mp-ic`
- `.mp-ic.fill`
- `.mp-ic.play`
- `.mp-live-btn .mp-ic`
- `.mp-live-main`
- `.mp-live-text`
- `.mp-lrows`
- `.mp-nc-f .mp-ic`
- `.mp-ncard:active`
- `.mp-pcard:active`
- `.mp-pcell:active`
- `.mp-podhead .mp-podart`
- `.mp-podtext`
- `.mp-qdrag .mp-ic`
- `.mp-ql-now`
- `.mp-qnote-handle`
- `.mp-qnote-handle .mp-ic`
- `.mp-qnow-play .mp-ic`
- `.mp-qnow-text`
- `.mp-qtext`
- `.mp-qx .mp-ic`
- `.mp-radio-list`
- `.mp-rec-top`
- `.mp-rec-txt`
- `.mp-refresh`
- `.mp-row .dl-bar`
- `.mp-row-main`
- `.mp-rows`
- `.mp-rrow-dot`
- `.mp-rrow:active`
- `.mp-rtext`
- `.mp-setanchors`
- `.mp-step-t`
- `.mp-steps`
- `.mp-txline`
- `.mp-txline[data-li]`
- `.mp-week-bars > div`
- `.mp-week-nums`
- `.ms-back .mp-ic`
- `.ms-chip.on.is-press`
- `.ms-chip.on:active`
- `.ms-clock`
- `.ms-clock .mp-ic`
- `.ms-results`
- `.mt-back .mp-ic`
- `.mt-home-head .hdr-title`
- `.mt-home-head .hdr-title .mp-ic`
- `.mt-home-head .mt-home-title`
- `.mt-ib .mp-ic.mint`
- `.mt-pc-btn .mp-ic`
- `.mt-pc-chips::-webkit-scrollbar`
- `.mt-pc-close .mp-ic`
- `.mt-pc-more .mp-ic`
- `.mt-pc-play .i-pause`
- `.mt-pc-play .mp-ic`
- `.mt-pc-play.playing .i-pause`
- `.mt-pc-play.playing .i-play`
- `.mt-pcs`
- `.mt-pcs-panel h3`
- `.mt-pcs-panel::-webkit-scrollbar`
- `.mt-rd`
- `.mt-rd-body`
- `.mt-rd-ib .mp-ic`
- `.mt-rd-ic`
- `.mt-rd-ic .mp-ic`
- `.mt-rd-list`
- `.mt-rd-panel`
- `.mt-rd-panel::-webkit-scrollbar`
- `.pad-x`
- `.pfill`
- `.pillbar`
- `.pillrow`
- `.pilltext`
- `.pilltrack`
- `.playbtn`
- `.playbtn .mp-ic`
- `.plug-badge .mp-ic`
- `.plug-cards`
- `.plug-f`
- `.plug-f .mp-btn`
- `.plug-f .num`
- `.pmeta`
- `.podacts-row`
- `.podacts-row .mp-btn`
- `.ptitle`
- `.show-top`
- `.st-day`
- `.st-day-bar`
- `.st-detail .mp-btn`
- `.st-detail-t`
- `.st-logo`
- `.st-logo .st-mark`
- `.st-logo > b`
- `.st-logo.has-art::after`
- `.st-logo::after`
- `.st-mark`
- `.st-show`
- `.st-shows`
- `.st-tiles`
- `.st-week`
- `.st-ycard.on .st-y-m`
- `.st-year`
- `.st-year::-webkit-scrollbar`
- `.sw`
- `.sw::after`
- `.sw[data-on="1"]`
- `.sw[data-on="1"]::after`
- `.tab-pill`
- `.tl-en`
- `.tl-line`
- `.tl-line.tl-cur`
- `.tl-line.tl-cur .tl-en`
- `.tl-line.tl-next`
- `.tl-line.tl-next.d2`
- `.tl-line.tl-next.d3`
- `.tl-line.tl-next.d4`
- `.tl-line.tl-prev`
- `.tl-line[data-li]`
- `.tl-word`
- `.tl-word.on`
- `.tl-word.past`
- `.tl-word.pending`
- `.tl-zh`
- `.toast`
- `.vid-art`
- `.vid-badge .mp-ic`
- `.vid-play .mp-ic`
- `.vid-stage .cover`
- `:root`
- `[data-act]`
- `[data-act]:active`
- `[data-act]:focus-visible`
- `[data-action]`
- `[data-chart-close]`
- `[data-chart-open]`
- `[data-chart-region]`
- `[data-chart-sub]`
- `[data-chart-tab]`
- `[data-copy-link]`
- `[data-discchip]`
- `[data-discchip]:focus-visible`
- `[data-dl-add]`
- `[data-dl-clear]`
- `[data-dl-remove]`
- `[data-dl-remove]:focus-visible`
- `[data-fav-episode]`
- `[data-inbox-played]`
- `[data-inbox-remove]`
- `[data-libchip]`
- `[data-libchip]:focus-visible`
- `[data-libview]`
- `[data-line-act]`
- `[data-line-close]`
- `[data-local-batch]`
- `[data-local-del]`
- `[data-local-del]:focus-visible`
- `[data-mobile-more]`
- `[data-ms-back]`
- `[data-ms-cancel]`
- `[data-ms-del]`
- `[data-ms-run]`
- `[data-ms-tab]`
- `[data-msheet-close]`
- `[data-mt-onboard]`
- `[data-mtadd]`
- `[data-mtchap]`
- `[data-mtchap]:focus-visible`
- `[data-mtpc-action]`
- `[data-mtpc-action]:active`
- `[data-mtpc-back]`
- `[data-mtpc-close]`
- `[data-mtpc-close]:active`
- `[data-mtpc-forward]`
- `[data-mtpc-more]`
- `[data-mtpc-next]`
- `[data-mtpc-prev]`
- `[data-mtpc-toggle]`
- `[data-mtpc-toggle]:active`
- `[data-offline-episode]`
- `[data-open-episode]`
- `[data-open-episode]:active`
- `[data-open-podcast]`
- `[data-open-podcast]:active`
- `[data-pcs-close]`
- `[data-pcs]`
- `[data-play-episode]`
- `[data-play-episode]:active`
- `[data-pod-filter]`
- `[data-pod-play]`
- `[data-pod-play]:active`
- `[data-queue-episode]`
- `[data-quick]`
- `[data-quick]:focus-visible`
- `[data-radio-fav]`
- `[data-radio-hero]`
- `[data-radio-play]`
- `[data-radio-row]`
- `[data-rd-collapse]`
- `[data-rd-find]`
- `[data-rd-more]`
- `[data-rd-seek]`
- `[data-rd-tab]`
- `[data-rd-tab]:active`
- `[data-rd-type]`
- `[data-read-episode]`
- `[data-remove-queue]`
- `[data-resume]`
- `[data-route]:active:not(.screen)`
- `[data-route]:focus-visible`
- `[data-route]:not(.screen)`
- `[data-setpane]`
- `[data-setpane]:active`
- `[data-setpane]:focus-visible`
- `[data-setrow]`
- `[data-setrow]:active`
- `[data-setrow]:focus-visible`
- `[data-settings-anchor]`
- `[data-sheet-act]`
- `[data-sheet-act]:active`
- `[data-sheet2-close]`
- `[data-sheet2]`
- `[data-sheet2]:active`
- `[data-sheet2]:focus-visible`
- `[data-stday]`
- `[data-sub-toggle]`
- `[data-tog]`
- `[data-tog]:active`
- `[data-wall]`
- `[data-wall]:active`
- `[role="button"]`
- `[role="button"]:active`
- `a[href]`
- `a[href]:active`
- `button`
- `button:active`
- `summary`
- `summary:active`
- `summary:focus-visible`
- `.dm-row  @@media (prefers-reduced-motion: reduce)`
- `.dockmenu  @@media (prefers-reduced-motion: reduce)`
- `.eq > i  @@media (prefers-reduced-motion: reduce)`
- `.is-press.mp-pcard  @@media (prefers-reduced-motion: reduce)`

## 4. 实现多出来的声明（宿主适配层，抽查用）

- `#miniPlayer`
- `#mtCtDock[data-menu-open] #dockPill`
- `#mtCtTabs > button`
- `#mtCtTabs > button .mp-ic svg`
- `#mtCtTabs > button > em`
- `#mtCtTabs > button > svg`
- `#mtCtTabs > button.active`
- `#mtHomeHead #mtWallSeg`
- `#mtHomeHead #mtWallSeg .mp-chip`
- `#mtHomeHead:not([data-ct-wall="1"]) #mtWallSeg`
- `#mtHomeHead[data-ct-wall="1"]`
- `#mtHomeHead[data-ct-wall="1"] .mp-newchip`
- `#mtHomeHead[data-ct-wall="1"] .mt-home-title`
- `#mtHomeHead[data-ct-wall="1"] .mt-tb-big`
- `#mtHomeHead[data-ct-wall="1"] .mt-tb-row`
- `#mtHomeHead[data-ct-wall="1"] > *`
- `#mtHomeHead[data-ct-wall="1"]::before`
- `#mtLocalBody .mp-qnote`
- `#mtLocalBody .mp-row`
- `#mtLocalBody .mp-row .mp-icbox`
- `#mtLocalBody .mp-rows`
- `#mtMeMonth`
- `#mtPlayerCover`
- `#mtPodcastBody`
- `#mtPodcastBody .mp-podhead`
- `#mtVideoBody .video-asr`
- `#mtWallSeg .mp-chip`
- `#mtWallSeg .mp-chip.on`
- `#mtWallSeg[hidden]`
- `#page-discover .mt-home-head`
- `#page-downloads .mp-store`
- `#page-downloads .mp-store-bar`
- `#page-downloads .mp-store-sub`
- `#page-episode .mp-eph`
- `#page-history .mp-lart`
- `#page-history .mp-lm`
- `#page-history .mp-lrow`
- `#page-history .mp-lt`
- `#page-home .mt-home-body > .mp-chips.mp-seg .mp-chip`
- `#page-home .mt-home-body > .mp-chips.mp-seg .mp-chip.on`
- `#page-home .mt-home-body > .mp-chips.mp-seg .mp-chip:not(.on)`
- `#page-home .mt-home-body:has(.mp-wall)`
- `#page-home .mt-home-body:has(.mp-wall) .mp-wall`
- `#page-home .mt-home-body:has(.mp-wall) > .mp-chips.mp-seg`
- `#page-home:has(.mp-wall)`
- `#page-inbox .mp-epbtn`
- `#page-inbox .mp-irow`
- `#page-inbox .mp-irow[data-unread="1"] .mp-row-main::before`
- `#page-inbox .mp-qx`
- `#page-inbox .mp-row-main`
- `#page-library .mt-home-body > .mp-chips.mp-seg`
- `#page-library .mt-home-body > .mp-chips.mp-seg .mp-chip`
- `#page-library .mt-home-body > .mp-chips.mp-seg .mp-chip.on`
- `#page-library .mt-home-body > .mp-chips.mp-seg .mp-chip:not(.on)`
- `#page-library .mt-home-body:has(.mp-wall)`
- `#page-library .mt-home-body:has(.mp-wall) .mp-wall`
- `#page-library .mt-home-body:has(.mp-wall) > .mp-chips.mp-seg`
- `#page-library:has(.mp-wall)`
- `#page-me .me-row > svg`
- `#page-queue .mp-qnote`
- `#page-queue .mp-qrow`
- `#page-radio .mt-home-body > .mp-chips.mp-seg`
- `#page-radio .mt-home-body > .mp-chips.mp-seg .mp-chip`
- `#page-radio .mt-home-body > .mp-chips.mp-seg .mp-chip.on`
- `#page-radio .mt-home-body > .mp-chips.mp-seg .mp-chip:not(.on)`
- `#page-radio .mt-home-body > .mp-chips.mp-seg::-webkit-scrollbar`
- `#page-radio .mt-home-body:has(.mp-wall)`
- `#page-radio .mt-home-body:has(.mp-wall) .mp-wall`
- `#page-radio .mt-home-body:has(.mp-wall) > .mp-chips.mp-seg`
- `#page-radio:has(.mp-wall)`
- `#page-stats .st-day`
- `#page-stats .st-day-bar`
- `#page-stats .st-show`
- `#page-stats .st-shows`
- `#page-stats .st-tiles`
- `#page-stats .st-week`
- `#page-video.mt-native`
- `#page-video.mt-native .mt-home-body`
- `#page-video.mt-native > .card`
- `#page-video.mt-native > .page-head`
- `#page-video.mt-native > .smalltext`
- `#page-video.mt-native > .video-asr`
- `#podcastView`
- `#podcastView > .page-head`
- `.app`
- `.app::before`
- `.ct-listen-acts`
- `.ct-listen-acts .mp-btn`
- `.ct-lv`
- `.ct-lv-art`
- `.ct-lv-bar`
- `.ct-lv-bar span`
- `.ct-lv-bleed`
- `.ct-lv-btn`
- `.ct-lv-btn svg`
- `.ct-lv-close`
- `.ct-lv-close svg`
- `.ct-lv-ctl`
- `.ct-lv-grp`
- `.ct-lv-kicker`
- `.ct-lv-kicker i`
- `.ct-lv-logo`
- `.ct-lv-logo b`
- `.ct-lv-logo img`
- `.ct-lv-play`
- `.ct-lv-play .i-pause`
- `.ct-lv-play svg`
- `.ct-lv-play.playing .i-pause`
- `.ct-lv-play.playing .i-play`
- `.ct-lv-pulse`
- `.ct-lv-pulse.d2`
- `.ct-lv-row`
- `.ct-lv-rowmeta`
- `.ct-lv-rowname`
- `.ct-lv-sched`
- `.ct-lv-sub`
- `.ct-lv-times`
- `.ct-lv-title`
- `.ct-lv.open`
- `.ct-st`
- `.ct-st-acts`
- `.ct-st-acts .mp-btn`
- `.ct-st-bleed`
- `.ct-st-bleed .ct-st-bleedart`
- `.ct-st-bleed .ct-st-bleedart b`
- `.ct-st-bleedart img`
- `.ct-st-body`
- `.ct-st-c`
- `.ct-st-ib`
- `.ct-st-ib svg`
- `.ct-st-info`
- `.ct-st-mark`
- `.ct-st-mark b`
- `.ct-st-meta`
- `.ct-st-more`
- `.ct-st-name`
- `.ct-st-row`
- `.ct-st-row:first-child`
- `.ct-st-text`
- `.ct-st-top`
- `.ct-st-v`
- `.ct-st.open`
- `.dock[data-mtct]`
- `.dock[data-mtct] #mtCtTabs`
- `.dock[data-mtct] .dockpill`
- `.dock[data-mtct] .dockpill .playbtn`
- `.dock[data-mtct] .mt-ct-pillhost`
- `.dock[data-mtct] > *`
- `.dock[data-mtct] > .mobile-bottom`
- `.dock[data-mtct] > .mt-ib`
- `.dock[data-mtct] > .mt-ib .mp-ic`
- `.dock[data-mtct] > .mt-ib .mp-ic.mint`
- `.dock[data-mtct] > .mt-ib svg`
- `.dock[data-mtct][data-dock="tabs"]`
- `.dock[data-mtct][data-dock="tabs"] #mtCtTabs`
- `.dock[data-mtct][data-dock="tabs"] > .mt-ib`
- `.dockmenu .dm-h`
- `.dockmenu .dm-row`
- `.dockmenu .dm-row .mp-ic`
- `.dockmenu .dm-row > span:nth-child(2)`
- `.dockmenu .dm-row i`
- `.dockmenu .dm-x`
- `.dockpill .mt-ct-next`
- `.dockpill .mt-ct-next svg`
- `.dockpill .mt-ct-play`
- `.dockpill .mt-ct-play svg`
- `.dockpill .pfill`
- `.dockpill .pillbar`
- `.dockpill .pillrow`
- `.dockpill .pilltext`
- `.dockpill .pilltrack`
- `.dockpill .playbtn`
- `.dockpill .pmeta`
- `.dockpill .ptitle`
- `.is-press.mp-hero`
- `.is-press.mp-ncard`
- `.main::before`
- `.main:has(.mp-podbleed)`
- `.mm-bcol:not(.on) i`
- `.mobile-bottom > button`
- `.mobile-bottom > button > .nav-badge`
- `.mobile-bottom > button > em`
- `.mobile-bottom > button > span:first-child`
- `.mobile-bottom > button.active`
- `.mobile-bottom > button.active > em`
- `.mobile-bottom > button.active > span:first-child`
- `.mp-bleedimg`
- `.mp-bleedimg img`
- `.mp-bleedimg span`
- `.mp-chap.empty .mp-chap-name`
- `.mp-chart-card`
- `.mp-charts-sec`
- `.mp-dl-foot`
- `.mp-dl-foot .mp-btn`
- `.mp-dlnow`
- `.mp-dlnow svg`
- `.mp-dlnow[disabled]`
- `.mp-ephead`
- `.mp-epmore svg`
- `.mp-epmore svg circle`

