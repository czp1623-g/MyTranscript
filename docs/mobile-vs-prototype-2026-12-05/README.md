# 手机端 vs 原型 · 逐页对照（2026-12-05）

MuMu 模拟器（1080×1920，360×640 CSS，dpr3）真机截图与 `prototypes/android-redesign-2026` 原型截图左右拼接，一页一张。

打开 `index.html` 看画廊（点图看原图）。

## 目录

| 路径 | 内容 |
| --- | --- |
| `index.html` | 画廊 + 逐条结论表 |
| `<页面>-cmp.png` | 左右对照图，1108×1104，左原型 390×844，右真机 360×640 |
| `raw/<页面>.png` | 真机原始截图 1080×1920 |
| `proto/<页面>.png` | 原型截图（含 vocab / modes 两张没有实现的页面） |
| `_tools/shots.mjs` | 逐路由截图，等内容稳定后再截（避免截到骨架屏） |
| `_tools/compose.py` | 拼左右图 + 生成 index.html（需要 Pillow） |
| `_tools/cdp.mjs` | 极简 CDP 客户端 |

## 复现

```powershell
$adb='D:\Program Files\Netease\MuMu\nx_main\adb.exe'
$sock=((& $adb -s 127.0.0.1:16384 shell "cat /proc/net/unix | grep devtools_remote") -replace '.*devtools_remote_','').Trim()
& $adb -s 127.0.0.1:16384 forward --remove-all
& $adb -s 127.0.0.1:16384 forward tcp:9333 localabstract:webview_devtools_remote_$sock

cd docs\mobile-vs-prototype-2026-12-05\_tools
node shots.mjs      # 截图（app 需已启动并停在 #/home）
python compose.py   # 拼图 + 索引
```

## 本轮顺手改掉的两处（未提交）

- 浅色主题下 `.topbar` / `.mobile-bottom` 是纯白 `rgb(255,255,255)`，页面是米底 `#FBFAF7`，对照图里上下两条白带。改成 `var(--bg)`。
- 收藏页列表封面被 flex 压成 17×64 竖条，加 `flex: 0 0 64px`。

## 还没改的（见 index.html 结论表）

首页「收件箱 N ›」入口缺失；收听历史/收藏缺筛选条与日期分组；本地文件缺「导入文件夹」；节目页 3038 集一次性全渲染；设置/我的若干文案取值与原型不同；收件箱、我的电台、未读角标因本地数据未跑全而为空。

> 真机 360×640 比原型 390×844 小一圈，同屏内容天然更少，这部分不算差异。
