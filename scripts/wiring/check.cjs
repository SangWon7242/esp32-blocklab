// 배선도 겹침 점검: node scripts/wiring/check.cjs (저장소 뿌리에서). 3D 장면(.3d.json)마다 브레드보드가 그림 밖으로 나가거나
// 보드 · 모듈 · 소품 · 서보 플러그 · 다른 브레드보드와 겹치면 적는다. 문제가 없으면 "problems 0".
const fs=require("fs"),path=require("path");
const root="content/chapters";const out=[];let n=0;
const inter=(a,b,m=1)=>a.x<b.x+b.w-m&&a.x+a.w>b.x+m&&a.y<b.y+b.h-m&&a.y+a.h>b.y+m;
for(const ch of fs.readdirSync(root)){const dir=path.join(root,ch,"images");if(!fs.existsSync(dir))continue;
 for(const f of fs.readdirSync(dir).filter(f=>f.endsWith(".3d.json"))){const s=JSON.parse(fs.readFileSync(path.join(dir,f)));
  const svg=fs.readFileSync(path.join(dir,f.replace(".3d.json",".svg")),"utf8");const vb=/viewBox="0 0 (\d+) (\d+)"/.exec(svg);const W=+vb[1],H=+vb[2];
  s.breadboards.forEach((bb,i)=>{n++;const probs=[];
   if(bb.x<0||bb.x+bb.w>W)probs.push(`x ${bb.x.toFixed(0)}..${(bb.x+bb.w).toFixed(0)} > ${W}`);
   if(bb.y<0)probs.push(`y<0 (${bb.y.toFixed(0)})`);if(bb.y+bb.h>H)probs.push(`bottom ${(bb.y+bb.h).toFixed(0)}>${H}`);
   s.boards.forEach(b=>{if(inter(bb,b))probs.push(`board(${b.kind} y${b.y})`)});
   s.parts.forEach(p=>{if((p.type==="module"||p.type==="prop")&&inter(bb,p))probs.push(`${p.type}:${p.kind}`);if(p.type==="servo"&&p.plugBox&&inter(bb,p.plugBox))probs.push("servoplug")});
   s.breadboards.forEach((o,j)=>{if(j>i&&inter(bb,o))probs.push(`bb#${j}`)});
   if(probs.length)out.push(`${ch}/${f}#${i}${bb.holes.length?"":" strip"}: ${probs.join(", ")}`);});}}
console.log("breadboards",n,"problems",out.length);console.log(out.join("\n"));
