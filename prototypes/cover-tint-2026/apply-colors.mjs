/* 把 covers/colors.json 里的主色回填进 data.js 的 SHOWS
   ------------------------------------------------------------
   为什么要有这一步：file:// 打开的页面把本地图读进 canvas 会被判污染，getImageData 抛错，
   所以「颜色来自封面」只能在离线算（fetch-covers.ps1），再写死进数据。
   本脚本只改两处：每个节目的 c1 / c2，和新增的 art 字段（封面文件相对路径）。
   幂等：重复跑结果一样。用法：node apply-colors.mjs */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const dir = new URL('.', import.meta.url);
const colorsPath = new URL('covers/colors.json', dir);
const dataPath = new URL('data.js', dir);

if (!existsSync(colorsPath)) {
  console.error('缺 covers/colors.json，先跑：pwsh -File fetch-covers.ps1');
  process.exit(1);
}
const colors = JSON.parse(readFileSync(colorsPath, 'utf8'));
let src = readFileSync(dataPath, 'utf8');
let changed = 0;

for (const [id, c] of Object.entries(colors)) {
  // 只动 `{ id: '<id>', ... }` 这一行（SHOWS 里每个节目一行）
  const lineRe = new RegExp(`(\\{ id: '${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}',[^\\n]*?)( c1: '#[0-9A-Fa-f]{6}', c2: '#[0-9A-Fa-f]{6}')`, 'm');
  if (!lineRe.test(src)) { console.warn('skip', id, '(找不到该行)'); continue; }
  src = src.replace(lineRe, (m, head, tail) => head + ` c1: '${c.c1}', c2: '${c.c2}'`);
  // art 字段：有就替换，没有就插在 mono 前面
  const artVal = `covers/${id}.jpg`;
  const artRe = new RegExp(`(\\{ id: '${id}',[^\\n]*?)( art: '[^']*')?`);
  if (src.match(new RegExp(`\\{ id: '${id}',[^\\n]*? art: '[^']*'`))) {
    src = src.replace(new RegExp(`(\\{ id: '${id}',[^\\n]*?) art: '[^']*'`), `$1 art: '${artVal}'`);
  } else {
    src = src.replace(new RegExp(`(\\{ id: '${id}',[^\\n]*?)( mono: '[^']*')`), (m, head, mono) => `${head} art: '${artVal}',${mono}`);
  }
  changed++;
}

// 头注释跟着改口径：不再是「主色是选出来的」，而是「从封面离线算出来的」
src = src.replace(
  /c1 = 该封面会染到整屏的主色（饱和度要够，白字压得住），c2 = 压深色。/,
  'art = 封面文件（covers/<id>.jpg，400×400，发行方原始封面）；\n   c1 = 从这张封面离线算出的主色（亮度和饱和度都钳过，白字压得住），c2 = 同色相压深。\n   取色脚本 fetch-covers.ps1 + apply-colors.mjs，可重跑。'
);

writeFileSync(dataPath, src);
console.log(`updated ${changed} shows`);
