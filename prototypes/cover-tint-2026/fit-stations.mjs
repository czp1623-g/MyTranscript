import fs from "node:fs";
const hex2rgb = (h) => [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const lin = (c) => c<=0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4;
const lum = (h) => { const [r,g,b]=hex2rgb(h).map(lin); return 0.2126*r+0.7152*g+0.0722*b; };
function rgb2hsl(hex){ let [r,g,b]=hex2rgb(hex); const mx=Math.max(r,g,b),mn=Math.min(r,g,b); let h=0,s=0,l=(mx+mn)/2; const d=mx-mn;
  if(d){ s = l>0.5 ? d/(2-mx-mn) : d/(mx+mn); h = mx===r ? (g-b)/d+(g<b?6:0) : mx===g ? (b-r)/d+2 : (r-g)/d+4; h/=6; } return [h*360,s,l]; }
const hsl2hex=(h,s,l)=>{ const f=(n)=>{ const k=(n+h/30)%12, a=s*Math.min(l,1-l); return l-a*Math.max(-1,Math.min(k-3,9-k,1)); };
  return '#'+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('').toUpperCase(); };
function fit(hex,target){ if (Math.abs(lum(hex)-target)/target < 0.06) return hex; /* 已在容差内就不动，避免 ±1 十六进制位来回跳 */ const [h,s]=rgb2hsl(hex); let lo=0.02,hi=0.9;
  for(let i=0;i<24;i++){ const mid=(lo+hi)/2; if(lum(hsl2hex(h,s,mid))<target) lo=mid; else hi=mid; }
  return hsl2hex(h,s,(lo+hi)/2); }
let src = fs.readFileSync('data.js','utf8');
const start = src.indexOf('const STATIONS = ['); const end = src.indexOf('];', start)+2;
let block = src.slice(start,end); const map={};
block = block.replace(/c1: '(#[0-9A-Fa-f]{6})', c2: '(#[0-9A-Fa-f]{6})'/g, (m,a,b)=>{ const n1=fit(a,0.045), n2=fit(b,0.012); map[a]=n1; map[b]=n2; return `c1: '${n1}', c2: '${n2}'`; });
fs.writeFileSync('data.js', src.slice(0,start)+block+src.slice(end), 'utf8');
console.log(JSON.stringify(map,null,0));

