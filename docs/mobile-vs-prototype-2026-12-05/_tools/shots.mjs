import { connect, sleep } from './cdp.mjs';
const OUT = new URL('../raw/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const EP = '35451939-87b4-4c1d-bbc6-693c40725c0b';
const routes = [
  ['home', '#/home'],
  ['library', '#/library'],
  ['discover', '#/discover'],
  ['radio', '#/radio'],
  ['me', '#/me'],
  ['settings', '#/settings'],
  ['stats', '#/stats'],
  ['search', '#/search'],
  ['queue', '#/queue'],
  ['history', '#/history'],
  ['notes', '#/notes'],
  ['favorites', '#/favorites'],
  ['bookmarks', '#/bookmarks'],
  ['downloads', '#/downloads'],
  ['local', '#/local'],
  ['podcast', '#/podcast/the-daily'],
  ['episode', '#/episode/the-daily/' + EP],
  ['inbox', '#/inbox'],
];
const SIG = `(()=>{const p=document.querySelector('section.page.active')||document.body;
  return [p.innerText.length, p.querySelectorAll('img').length, p.querySelectorAll('*').length].join(',');})()`;
const db = await connect(9333);
const ev = async (e, t = 20000) => db.evaluate(e, t);
await ev(`(()=>{ const s=document.querySelector('#shellMain')||document.scrollingElement; if(s) s.scrollTop=0; window.scrollTo(0,0); return 1; })()`);
for (const [name, hash] of routes) {
  await ev(`(()=>{ location.hash=${JSON.stringify(hash)}; window.dispatchEvent(new HashChangeEvent('hashchange')); return 1; })()`);
  // 等到页面内容连续两次采样不变（最多 9s），避免截到骨架屏 / 数据还没回来
  let prev = '', stable = 0;
  for (let i = 0; i < 30; i++) {
    await sleep(300);
    const sig = await ev(SIG);
    if (sig === prev) { stable++; if (stable >= 2) break; } else { stable = 0; prev = sig; }
  }
  await ev(`(()=>{ const s=document.querySelector('#shellMain')||document.scrollingElement; if(s) s.scrollTop=0; window.scrollTo(0,0); const d=document.querySelector('.msheet-scrim,.scrim.show'); if(d) d.style.display='none'; return 1; })()`);
  await sleep(300);
  await ev(`(()=>{ const t=document.querySelector('.toast'); if(t){ t.style.visibility='hidden'; t.style.opacity='0'; } return 1; })()`);
  await db.screenshot(OUT + name + '.png');
  console.log('shot', name, prev);
}
db.close();
