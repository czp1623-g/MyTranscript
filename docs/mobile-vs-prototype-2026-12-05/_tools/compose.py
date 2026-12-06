"""把真机截图与原型截图拼成左右对照图，并生成 index.html 索引。

输入：与本脚本同级的 ../raw/<name>.png（真机）与 ../proto/<name>.png（原型）
输出：上一级目录 <name>-cmp.png + index.html
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
PROTO = ROOT / "proto"

NAMES = ["home", "library", "discover", "radio", "me", "settings", "stats", "search",
         "queue", "history", "notes", "favorites", "bookmarks", "downloads", "local",
         "podcast", "episode", "inbox"]
TITLES = {
    "home": "首页", "library": "播客库", "discover": "发现", "radio": "电台", "me": "我的",
    "settings": "设置", "stats": "统计与回顾", "search": "搜索", "queue": "队列",
    "history": "收听历史", "notes": "笔记", "favorites": "收藏", "bookmarks": "书签",
    "downloads": "下载管理", "local": "本地文件", "podcast": "节目页", "episode": "单集页",
    "inbox": "收件箱",
}

H = 1000          # 每张截图统一高度
GAP = 36          # 两栏间距
MARGIN = 24
HEAD = 64
FOOT = 40
BG = (250, 249, 246)
INK = (23, 23, 26)
SUB = (110, 107, 101)

FONT_PATH = r"C:/Windows/Fonts/msyh.ttc"


def font(size, bold=False):
    try:
        return ImageFont.truetype(FONT_PATH, size, index=1 if bold else 0)
    except Exception:
        return ImageFont.load_default()


def fit(img, h):
    w = max(1, round(img.width * h / img.height))
    return img.resize((w, h), Image.LANCZOS)


def compose(name):
    dev = Image.open(RAW / f"{name}.png").convert("RGB")
    pro = Image.open(PROTO / f"{name}.png").convert("RGB")
    dev, pro = fit(dev, H), fit(pro, H)
    w = MARGIN * 2 + pro.width + GAP + dev.width
    canvas = Image.new("RGB", (w, HEAD + H + FOOT), BG)
    d = ImageDraw.Draw(canvas)

    canvas.paste(pro, (MARGIN, HEAD))
    canvas.paste(dev, (MARGIN + pro.width + GAP, HEAD))

    d.text((MARGIN, 14), "原型 390×844", font=font(20, True), fill=INK)
    d.text((MARGIN, 40), "prototypes/android-redesign-2026", font=font(15), fill=SUB)
    d.text((MARGIN + pro.width + GAP, 14), "真机 360×640 @dpr3", font=font(20, True), fill=INK)
    d.text((MARGIN + pro.width + GAP, 40), "MuMu WebView · 当前构建", font=font(15), fill=SUB)

    label = f"{TITLES[name]}  ·  {name}"
    d.text((MARGIN, HEAD + H + 10), label, font=font(16), fill=SUB)
    out = ROOT / f"{name}-cmp.png"
    canvas.save(out, optimize=True)
    return out, canvas.size


rows = []
for n in NAMES:
    if not (RAW / f"{n}.png").exists():
        print("skip", n, "no device shot")
        continue
    if not (PROTO / f"{n}.png").exists():
        print("skip", n, "no proto")
        continue
    out, size = compose(n)
    rows.append((n, TITLES[n], out.name, size))
    print("cmp", n, size)

# 只有原型、没有对应实现的页面
proto_only = [p for p in ["vocab", "modes"] if (PROTO / f"{p}.png").exists()]

cards = "\n".join(
    f'''    <a class="card" href="{fname}" target="_blank">
      <img src="{fname}" alt="{title} 对照" loading="lazy">
      <div class="cap"><b>{title}</b><span>{fname} · {w}×{h}</span></div>
    </a>''' for n, title, fname, (w, h) in rows)

extra = ""
if proto_only:
    items = "".join(f'<li>{p}</li>' for p in proto_only)
    extra = f'''  <p class="note">原型里有、实现里没有独立路由的页面（打开会回落到首页）：{items}。这两页没有做对照图。</p>'''

FINDINGS = [
    ("全局", "已修", "浅色主题下顶栏、底栏是纯白 rgb(255,255,255)，页面是米底 #FBFAF7，对照图里上下两条白带。已改为 var(--bg)。"),
    ("全局", "已修", "屏幕尺寸差异：真机 360×640，原型 390×844，同屏内容天然更少；这一条不是 bug。"),
    ("收藏", "已修", "列表封面被 flex 压成 17×64 的竖条。已加 flex:0 0 64px。"),
    ("首页", "缺失", "原型「今日新单集」右侧有「收件箱 7 ›」，实现里没有这个入口（DOM 内无相关节点）。"),
    ("收听历史", "结构", "缺 全部/今天/本周 筛选条；列表没有日期分组，行是大卡片（缩略图 100px），原型是 52px 小行 + 日期小标题。"),
    ("收藏", "结构", "缺 全部/节目/单集 筛选条与日期分组。"),
    ("本地文件", "缺失", "只有「选择音频」，没有原型的「导入文件夹」；顶栏也没有「导入」。"),
    ("节目页", "性能", "The Daily 3038 集全部一次性渲染（63,916 个节点，正文 19 万字符），首屏明显卡；应分批/虚拟列表。"),
    ("设置", "文案", "行尾取值与原型不同：外观「原型」vs「跟随系统」、订阅「7 个节目」vs「14 个节目」、存储「2 集已听」vs「已用 1.2 GB」。"),
    ("空态", "结构", "收件箱/书签/下载/笔记：原型没有空态稿；笔记空态直接摊开「快速记录」表单，下载空态同时有搜索框+刷新+空卡三层。"),
    ("数据", "数据", "订阅 7（原型 14）、收件箱 0（原型 7）、我的电台 0（原型 6）、未读角标不出现——本地抓取/转写未跑全，属数据断层。"),
]

findings_html = "\n".join(
    f'    <tr><td class="pg">{p}</td><td class="kd k-{k}">{k}</td><td>{t}</td></tr>'
    for p, k, t in FINDINGS)

html = f'''<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<title>手机端 vs 原型 · 逐页对照</title>
<style>
  body {{ margin: 0; padding: 32px 28px 64px; background: #FBFAF7; color: #17171A;
         font: 15px/1.6 -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }}
  h1 {{ font-size: 26px; margin: 0 0 6px; letter-spacing: -.01em; }}
  p.lead {{ color: #5E5C58; margin: 0 0 22px; max-width: 860px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(520px, 1fr)); gap: 22px; }}
  .card {{ display: block; background: #fff; border: 1px solid #ECE9E2; border-radius: 16px;
          overflow: hidden; text-decoration: none; color: inherit; transition: .15s; }}
  .card:hover {{ transform: translateY(-2px); box-shadow: 0 10px 28px rgba(23,23,26,.08); }}
  .card img {{ display: block; width: 100%; height: auto; }}
  .cap {{ display: flex; justify-content: space-between; gap: 12px; padding: 10px 14px;
         font-size: 13px; color: #6E6B65; border-top: 1px solid #F2EFE8; }}
  .cap b {{ color: #17171A; font-size: 14px; }}
  p.note {{ margin-top: 26px; color: #918E88; font-size: 13px; }}
  h2 {{ font-size: 19px; margin: 34px 0 12px; }}
  table {{ border-collapse: collapse; width: 100%; max-width: 1080px; background: #fff;
           border: 1px solid #ECE9E2; border-radius: 14px; overflow: hidden; font-size: 13.5px; }}
  th, td {{ text-align: left; padding: 9px 14px; border-bottom: 1px solid #F2EFE8; vertical-align: top; }}
  th {{ font-size: 12px; color: #918E88; font-weight: 600; background: #FCFBF8; }}
  tr:last-child td {{ border-bottom: 0; }}
  td.pg {{ white-space: nowrap; font-weight: 600; }}
  td.kd {{ white-space: nowrap; }}
  .k-已修 {{ color: #1F7A46; }}
  .k-缺失, .k-结构 {{ color: #B43A24; }}
  .k-性能 {{ color: #A05A00; }}
  .k-文案, .k-数据 {{ color: #6E6B65; }}
</style>
<h1>手机端 vs 原型 · 逐页对照</h1>
<p class="lead">左边是设计原型（390×844 @2x），右边是 MuMu 真机 WebView 当前构建（360×640 CSS，dpr3，1080×1920）。
每张图点开是原图；文件名与截图目录一一对应，方便逐项标注差异。</p>
<div class="grid">
{cards}
</div>
<h2>逐条结论</h2>
<table>
  <tr><th>页面</th><th>类型</th><th>差异</th></tr>
{findings_html}
</table>
{extra}
</html>
'''
(ROOT / "index.html").write_text(html, encoding="utf-8")
print("index.html written,", len(rows), "pairs")
