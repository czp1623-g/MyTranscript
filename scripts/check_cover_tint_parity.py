#!/usr/bin/env python3
"""cover-tint 主题「原型 vs 实现」的 CSS 声明级差异报告。

原型（`prototypes/cover-tint-2026/theme.css` + `screens.css`）是这套主题的唯一规格；
`themes/cover-tint.css` 是在宿主加壳/换结构之后的实现。人眼比截图只能发现「哪块看着不对」，
这份脚本把差异变成「选择器 + 属性 + 原型值 + 实现值」的清单：

1. 原型的每个规矩，实现里有没有同名选择器；
2. 同名选择器下，每个属性两边值是否一致（`!important` 也算值的一部分）；
3. 实现里多出来的声明（宿主适配层，正常，但单列出来便于审）。

选择器比较前会剥掉两边的前缀门禁（`html[data-theme=…]`、`html[data-ui="mobile"]` 等），
所以裸选择器能对上。`@keyframes` / `@font-face` 不参与比较；演示板外壳
（`.screen` / `.body` / `.sbar` / `#msheet2` / board 等）按原型注释明确「不搬」，默认忽略。

用法：
    python scripts/check_cover_tint_parity.py            # 打印摘要 + 写 docs/cover-tint-css-diff.md
    python scripts/check_cover_tint_parity.py --strict   # 还有 value 级差异时退出 1（给门禁用前先跑一段）
"""
from __future__ import annotations

import argparse
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROTO = ROOT / 'prototypes' / 'cover-tint-2026'
THEME = ROOT / 'themes' / 'cover-tint.css'
REPORT = ROOT / 'docs' / 'cover-tint-css-diff.md'
# 宿主基础层：主题没写的按钮 reset / 布局属性常常已经在这里，先查它再判定「真缺」
HOST_CSS = [ROOT / 'site' / 'player.css', ROOT / 'site' / 'player-mobile.css']

# 原型注释里明确「不搬」的演示板骨架：选择器只出现在原型，实现里换成了宿主容器。
IGNORE_PREFIXES = (
    '.screen', '.body', '.sbar', '.island', '.gesture', '.wall', '.show-scroll',
    '#msheet2', '.msheet', '.board', '.phone', '.frame', '.sb-', '.nav-',
    '@',
)

# 两边的前缀门禁，比较前剥掉
PREFIX_PATTERNS = [
    r'html\[data-theme-pack="ct-pack-cover-tint"\]\[data-theme\]\[data-ui="mobile"\]',
    r'html\[data-theme="cover-tint"\]',
    r'html\[data-theme\]\[data-ui="mobile"\]',
    r'html\[data-ui="mobile"\]',
    r'html\[data-theme\]',
]


def strip_comments(text: str) -> str:
    return re.sub(r'/\*.*?\*/', '', text, flags=re.S)


def _match_brace(text: str, start: int) -> int:
    depth = 0
    for i in range(start, len(text)):
        ch = text[i]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                return i
    return -1


def parse_rules(text: str, ctx: tuple[str, ...] = ()) -> list[tuple[tuple[str, ...], str, str]]:
    """把 CSS 拆成 (at-rule 上下文, 选择器, 声明块)。@keyframes 整块丢掉。"""
    out: list[tuple[tuple[str, ...], str, str]] = []
    i, buf, n = 0, '', len(text)
    while i < n:
        ch = text[i]
        if ch == '{':
            sel = ' '.join(buf.split())
            end = _match_brace(text, i)
            if end < 0:
                break
            body = text[i + 1:end]
            if sel.startswith('@keyframes') or sel.startswith('@-webkit-keyframes'):
                i = end + 1
                buf = ''
                continue
            if sel.startswith('@') or sel.startswith('@media') or sel.startswith('@supports') or sel.startswith('@layer'):
                out.extend(parse_rules(body, ctx + (sel,)))
            else:
                out.append((ctx, sel, body))
            i = end + 1
            buf = ''
        elif ch == '}':
            buf = ''
            i += 1
        else:
            buf += ch
            i += 1
    return out


def split_selectors(sel: str) -> list[str]:
    """逗号分组（括号里的逗号不算）。"""
    parts, buf, depth = [], '', 0
    for ch in sel:
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if ch == ',' and depth == 0:
            parts.append(buf.strip())
            buf = ''
        else:
            buf += ch
    if buf.strip():
        parts.append(buf.strip())
    return parts


def bare_selector(sel: str) -> str:
    s = sel
    for pat in PREFIX_PATTERNS:
        s = re.sub(pat, '', s)
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'^>\s*', '', s)
    # 宿主给同一个节点挂的等价别名（#dockPill.dockpill vs .dockpill）
    return s


def markup_corpus() -> str:
    """应用真正会生成的类名/ID 语料：只看 JS 与 HTML，不看 CSS（否则自己证明自己）。"""
    parts = []
    for p in sorted((ROOT / 'src' / 'player-js').glob('*.js')):
        parts.append(p.read_text(encoding='utf-8', errors='replace'))
    for p in sorted((ROOT / 'site').glob('*.html')):
        parts.append(p.read_text(encoding='utf-8', errors='replace'))
    return '\n'.join(parts)


def first_name_token(sel: str) -> str | None:
    """取选择器里第一个 class/id 名（忽略属性、伪类里的内容）。"""
    m = re.search(r'[.#]([A-Za-z_][A-Za-z0-9_-]*)', sel)
    return m.group(1) if m else None


def parse_decls(body: str) -> dict[str, str]:
    decls: dict[str, str] = {}
    for part in body.split(';'):
        if ':' not in part:
            continue
        prop, value = part.split(':', 1)
        prop = prop.strip().lower()
        value = ' '.join(value.split()).rstrip(';')
        if not prop or not value:
            continue
        decls[prop] = value
    return decls


def collect_tokens(paths: list[Path]) -> dict[str, str]:
    """收集自定义属性（--x: value），用于把 var(--a) 解析成同一个字面值再比较。"""
    tokens: dict[str, str] = {}
    for p in paths:
        text = strip_comments(p.read_text(encoding='utf-8'))
        for _, sel, body in parse_rules(text):
            if '--' not in body:
                continue
            for part in body.split(';'):
                if ':' not in part:
                    continue
                prop, value = part.split(':', 1)
                prop = prop.strip()
                if prop.startswith('--'):
                    tokens[prop] = ' '.join(value.split())
    return tokens


def resolve_value(value: str, tokens: dict[str, str], depth: int = 0) -> str:
    if depth > 6 or 'var(' not in value:
        return value
    def repl(m: re.Match) -> str:
        name = m.group(1).strip()
        if name not in tokens:
            return m.group(0)
        return resolve_value(tokens[name], tokens, depth + 1)
    out = re.sub(r'var\((--[A-Za-z0-9_-]+)(?:\s*,\s*[^)]*)?\)', repl, value)
    if out != value:
        return resolve_value(out, tokens, depth + 1)
    return out


def canon(value: str, tokens: dict[str, str]) -> str:
    v = resolve_value(value, tokens)
    v = v.replace(' ,', ',').replace(', ', ',')
    v = re.sub(r'(?<![\d.])0\.(\d)', r'.\1', v)   # .16 == 0.16
    v = re.sub(r'\s+', ' ', v).strip()
    return v


def ctx_key(ctx: tuple[str, ...]) -> str:
    """媒体/容器上下文归一。原型用 .screen.small 表达窄屏、主题用 @media，
    两边语义相同但写法不同，各自成 key（不做跨上下文比较，避免把窄屏覆盖
    误报成「值漂移」）。"""
    if not ctx:
        return ''
    return ' > '.join(ctx)


def collect(paths: list[Path]) -> tuple[dict[tuple[str, str], dict[str, str]], set[str]]:
    rules: dict[tuple[str, str], dict[str, str]] = defaultdict(dict)
    contexts: set[str] = set()
    for p in paths:
        text = strip_comments(p.read_text(encoding='utf-8'))
        for ctx, sel, body in parse_rules(text):
            if ctx:
                contexts.add(' > '.join(ctx))
            for one in split_selectors(sel):
                if any(one.lstrip().startswith(pre) for pre in IGNORE_PREFIXES):
                    continue
                key = bare_selector(one)
                if not key:
                    continue
                rules[(ctx_key(ctx), key)].update(parse_decls(body))
    return rules, contexts


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--strict', action='store_true', help='value 级差异非空时退出 1')
    args = ap.parse_args()

    proto, _ = collect([PROTO / 'theme.css', PROTO / 'screens.css'])
    impl, _ = collect([THEME])
    proto_tokens = collect_tokens([PROTO / 'theme.css', PROTO / 'screens.css'])
    impl_tokens = collect_tokens([THEME])
    host_tokens = collect_tokens([ROOT / 'site' / 'player.css', ROOT / 'site' / 'player-mobile.css'])
    merged_tokens = {**host_tokens, **impl_tokens, **proto_tokens}

    missing = sorted(set(proto) - set(impl))
    extra = sorted(set(impl) - set(proto))
    common = sorted(set(proto) & set(impl))

    prop_missing: list[tuple[str, str, str, tuple[str, str]]] = []
    prop_extra: list[tuple[str, str, str]] = []
    value_diff: list[tuple[str, str, str, str]] = []

    def label(key: tuple[str, str]) -> str:
        ctx, sel = key
        return sel + (f'  @{ctx}' if ctx else '')

    for key in common:
        a, b = proto[key], impl[key]
        sel = label(key)
        for prop, val in a.items():
            if prop not in b:
                prop_missing.append((sel, prop, val, key))
                continue
            bv = b[prop]
            if bv == val:
                continue
            ca, cb = canon(val, merged_tokens), canon(bv, merged_tokens)
            if 'var(' in ca or 'var(' in cb:
                ca, cb = val, bv
            if cb != ca:
                value_diff.append((sel, prop, val, bv))
        for prop, val in b.items():
            if prop not in a:
                prop_extra.append((sel, prop, val))

    # 主题没写、但宿主基础层（player.css / player-mobile.css）已经给了同样的声明：
    # 这类不是可见漂移，单列出来，避免把 290 条 reset 当成 290 个待修 bug。
    host_rules, _ = collect(HOST_CSS)
    host_decls: dict[str, dict[str, str]] = defaultdict(dict)
    for (_ctx, sel), decls in host_rules.items():
        host_decls[sel].update(decls)
    host_ok, host_diff, real_missing, dead_selector, non_visual = [], [], [], [], []
    corpus = markup_corpus()
    # 手机端看不见 / 由宿主全局继承直接给的属性：桌面光标、WebView 滚动条、点按高亮
    NON_VISUAL = {'cursor', 'scrollbar-width', '-webkit-tap-highlight-color'}
    for sel, prop, val, key in prop_missing:
        if prop in NON_VISUAL:
            non_visual.append((sel, prop, val))
            continue
        # 宿主常用祖先作用域（如 `#mtHomeBody .mp-row`），按「最后一段选择器」回退匹配
        hv = host_decls.get(key[1], {}).get(prop)
        if hv is None:
            for hs, decls in host_decls.items():
                if hs == key[1] or hs.endswith(' ' + key[1]) or hs.endswith('>' + key[1]):
                    if prop in decls:
                        hv = decls[prop]
                        break
        if hv is None:
            tok = first_name_token(key[1])
            if tok and tok not in corpus:
                dead_selector.append((sel, prop, val))
            else:
                real_missing.append((sel, prop, val))
            continue
        if canon(hv, merged_tokens) == canon(val, merged_tokens):
            host_ok.append((sel, prop, val, hv))
        else:
            host_diff.append((sel, prop, val, hv))

    lines = ['# cover-tint：原型 CSS vs 实现（声明级差异）', '']
    lines.append('规格来源：`prototypes/cover-tint-2026/theme.css` + `screens.css`（vendored 到 '
                 '`themes/vendor/cover-tint-2026/`，哈希见 `SOURCE.json`）。')
    lines.append('')
    lines.append(f'- 原型选择器（去掉演示板外壳后）：**{len(proto)}**')
    lines.append(f'- 实现选择器：**{len(impl)}**')
    lines.append(f'- 两边都有：**{len(common)}**；实现缺失：**{len(missing)}**；实现多出（宿主适配层）：**{len(extra)}**')
    # 已判定为「结构差异、不是漂移」的少数条目。新增漂移必须让 --strict 红。
    known = {
        ('.me-head', 'padding'):
            '主题把顶栏让给宿主 #mtHomeHead（头像/设置在同一行），页面内从统计卡开始；'
            '原型是整页自带 58px 头部。改它会与宿主顶栏叠成两层。',
        ('.main', 'background'):
            '染色挂在 .main::before（封面取色 + 压暗），底色由 body 与 .main 的 --ct-tint 承担。',
        ('.mobile-bottom', 'background'):
            '宿主的五项底栏在主题里整条隐藏，实际底栏是主题自绘的 #mtCtTabs；这条不参与显示。',
        ('.mt-pcs-panel', 'background'):
            '浮层的观感规格是原型的 .msheet-panel（深纱渐变、22px 底距、拖柄 + 大标题 + 关闭键），'
            '不是 .mt-pcs-panel 那层白玻璃；两者同名不同用途。',
        ('.mt-pcs-panel', 'padding'):
            '同上：底距按 .msheet-panel 的 22px + 安全区，内容左右 16px。',
        ('.mt-pcs-panel', 'border-radius'):
            '同上：圆角等于 --ct-r-lg（20px），与 .msheet-panel 一致。',
        ('.mt-pcs-row', 'min-height'):
            '行高按真机触控 54px（原型 .mt-pcs-row 写 52px，但本应用每行带 30px 图标）。',
        ('.mt-pcs-row', 'padding'):
            '行内上下 11px 让图标与文字居中，原型竖排 0 是因为它只有纯文字行。',
        ('.mt-pcs-row', 'border-radius'):
            '本应用把九行装进一张 .mt-pcs-list 卡（原型的 .msheet 列表也是一张卡 + 分隔线），'
            '所以行本身不圆角。',
        ('.mt-pcs-row.on', 'color'):
            '选中行用主文字色 + 加粗，不用品牌色：品牌色在深纱底上对比只有 2.9:1。',
        ('.ms-top', 'padding'):
            '原型搜索页整页从屏幕顶开始、自带 56px 上留白；本应用该页挂在 '
            'body.mt-search-mode #page-search 里，沉浸式改造后由页面自己让出 '
            'safe-t + 12（≈56.8），顶行再补上边距就成了两遍（字段行/分类条会比原型低 19-21px）。',
        ('.me-month', 'margin'):
            '宿主 #page-me 已经有 padding: 0 20px（桌面遗留的页内留白）；主题再写 20 会叠成 40，'
            '卡片比四宫格窄 40、行图标整体右移 20（真机反馈「有的选项一直没对齐」）。',
        ('.me-sec', 'margin'):
            '同上：#page-me 让出左右 20 之后，分组卡不再自带 20，否则与月卡/四宫格错位。',
        ('.mt-home-kicker', 'padding'):
            '副标题在宿主 .mt-tb-big 里，而 .mt-tb-big 已经给了左 20（原型 .hdr-sub 是 .hdr 的'
            '直接子元素，那 20 只吃一次）；这里再写 20 会让副标题左缘落到 40——真机实测 40.3dp，'
            '原型 17.5–20dp。实现取 0 4px 0 0：左缘由父级给 20，右侧补 4 让右缘同为 370。',
        ('.mp-setpane-title', 'margin'):
            '设置二级页标题挂在本应用已经缩进 14 的面板里，再自带 20 就落到 54（卡片内缘 34）；'
            '横向归零后标题与卡片外缘同为 20。原型的 20 是相对整屏写的，这里相对面板。',
    }
    known_hit, unexpected = [], []
    for sel, prop, a, b in value_diff:
        if (sel.split('  @')[0], prop) in known:
            known_hit.append((sel, prop, a, b))
        else:
            unexpected.append((sel, prop, a, b))

    lines.append(f'- 同名选择器下：属性缺失 **{len(prop_missing)}**（其中宿主基础层已提供 **{len(host_ok)}**，'
                 f'宿主声明值不同 **{len(host_diff)}**，应用标记里没有该类名 **{len(dead_selector)}**，'
                 f'手机不可见/全局继承 **{len(non_visual)}**，主题真正缺 **{len(real_missing)}**）、'
                 f'属性多出 **{len(prop_extra)}**、'
                 f'**值不同 {len(value_diff)}**（其中已知结构差异 {len(known_hit)}，未解释 {len(unexpected)}）')
    lines.append('')
    if known_hit:
        lines.append('### 1.1 已判定为结构差异（不是漂移，改动会与宿主冲突）')
        lines.append('')
        lines.append('| 选择器 | 属性 | 原型 | 实现 | 判定 |')
        lines.append('| --- | --- | --- | --- | --- |')
        for sel, prop, a, b in known_hit:
            lines.append(f'| `{sel}` | `{prop}` | `{a}` | `{b}` | {known[(sel.split("  @")[0], prop)]} |')
        lines.append('')

    lines.append('## 1. 值不同（最该先修：看着「差不多」但数值已经漂了）')
    lines.append('')
    lines.append('| 选择器 | 属性 | 原型 | 实现 |')
    lines.append('| --- | --- | --- | --- |')
    for sel, prop, a, b in unexpected[:400]:
        lines.append(f'| `{sel}` | `{prop}` | `{a}` | `{b}` |')
    lines.append('')

    lines.append('## 2. 主题缺的属性（原型规矩没写进主题）')
    lines.append('')
    lines.append(f'### 2.1 主题真正缺（宿主基础层也没有）：{len(real_missing)} 条')
    lines.append('')
    lines.append('| 选择器 | 属性 | 原型值 |')
    lines.append('| --- | --- | --- |')
    for sel, prop, a in real_missing[:400]:
        lines.append(f'| `{sel}` | `{prop}` | `{a}` |')
    lines.append('')
    lines.append(f'### 2.2 应用标记里没有这个类/ID：{len(dead_selector)} 条（原型专用选择器，匹配不到节点）')
    lines.append('')
    lines.append('| 选择器 | 属性 | 原型值 |')
    lines.append('| --- | --- | --- |')
    for sel, prop, a in dead_selector[:400]:
        lines.append(f'| `{sel}` | `{prop}` | `{a}` |')
    lines.append('')
    lines.append(f'### 2.3 手机不可见 / 宿主全局继承：{len(non_visual)} 条（`cursor`、滚动条、点按高亮）')
    lines.append('')
    lines.append('| 选择器 | 属性 | 原型值 |')
    lines.append('| --- | --- | --- |')
    for sel, prop, a in non_visual[:400]:
        lines.append(f'| `{sel}` | `{prop}` | `{a}` |')
    lines.append('')
    lines.append(f'### 2.4 宿主基础层已提供且值相同：{len(host_ok)} 条（不按漂移处理）')
    lines.append('')
    lines.append('| 选择器 | 属性 | 原型值 | 宿主值 |')
    lines.append('| --- | --- | --- | --- |')
    for sel, prop, a, b in host_ok[:400]:
        lines.append(f'| `{sel}` | `{prop}` | `{a}` | `{b}` |')
    lines.append('')
    if host_diff:
        lines.append(f'### 2.5 宿主有声明但值不同：{len(host_diff)} 条（需要人眼判定是否可见）')
        lines.append('')
        lines.append('| 选择器 | 属性 | 原型值 | 宿主值 |')
        lines.append('| --- | --- | --- | --- |')
        for sel, prop, a, b in host_diff[:200]:
            lines.append(f'| `{sel}` | `{prop}` | `{a}` | `{b}` |')
        lines.append('')

    lines.append('## 3. 原型有、实现没有整条规则')
    lines.append('')
    for key in missing[:400]:
        lines.append(f'- `{label(key)}`')
    lines.append('')

    lines.append('## 4. 实现多出来的声明（宿主适配层，抽查用）')
    lines.append('')
    for key in extra[:200]:
        lines.append(f'- `{label(key)}`')
    lines.append('')

    REPORT.write_text('\n'.join(lines) + '\n', encoding='utf-8')

    print(f'原型选择器 {len(proto)} / 实现 {len(impl)} / 两边都有 {len(common)}')
    print(f'实现缺失选择器 {len(missing)}，实现多出 {len(extra)}')
    print(f'属性缺失 {len(prop_missing)}（宿主已提供 {len(host_ok)} / 宿主值不同 {len(host_diff)} / '
          f'标记里无此类名 {len(dead_selector)} / 手机不可见 {len(non_visual)} / 真缺 {len(real_missing)}），'
          f'属性多出 {len(prop_extra)}，值不同 {len(value_diff)}'
          f'（已知结构差异 {len(known_hit)}，未解释 {len(unexpected)}）')
    print(f'报告：{REPORT.relative_to(ROOT)}')
    if unexpected:
        print('未解释的值差：')
        for sel, prop, a, b in unexpected[:12]:
            print(f'  {sel} · {prop}: 原型 {a} → 实现 {b}')
    if args.strict and unexpected:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
