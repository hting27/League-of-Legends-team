// Find the five lobby row separators before cropping names and levels.
// This works on image pixels only; no player names or sample coordinates are stored.
export function locateLobby(pixels,width,height,channels=4){
 const lines=[];
 for(let y=1;y<height-1;y++){
  const xs=[];
  for(let x=0;x<width;x++){
   const i=(y*width+x)*channels,p=i-width*channels,n=i+width*channels;
   const v=(pixels[i]+pixels[i+1]+pixels[i+2])/3;
   if(v<28||v>120||Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2])>13)continue;
   if(v-(pixels[p]+pixels[p+1]+pixels[p+2])/3>3&&v-(pixels[n]+pixels[n+1]+pixels[n+2])/3>3)xs.push(x);
  }
  if(xs.length>width*.2)lines.push({y,xs});
 }
 lines.sort((a,b)=>b.xs.length-a.xs.length);lines.splice(80);lines.sort((a,b)=>a.y-b.y);
 let best=null;
 for(const a of lines)for(const b of lines){
  if(b.y<=a.y)continue;
  const step=(b.y-a.y)/4;if(step<12||step>height/4||a.y-step<0)continue;
  const hits=Array.from({length:5},(_,i)=>lines.find(l=>Math.abs(l.y-a.y-i*step)<=Math.max(1,step*.035))).filter(Boolean);
  if(hits.length<4)continue;
  const score=hits.reduce((n,l)=>n+l.xs.length,0);
  if(!best||score>best.score)best={score,hits,step,first:a.y-step/2};
 }
 if(!best)return null;
 const counts=new Uint8Array(width);for(const l of best.hits)for(const x of l.xs)counts[x]++;
 let left=0,right=width-1;while(left<width&&counts[left]<best.hits.length*.6)left++;while(right>left&&counts[right]<best.hits.length*.6)right--;
 if(right-left<width*.4)return null;
 return {x:left,y:Math.max(0,best.first-best.step/2),width:right-left+1,height:best.step*5,first:best.first,step:best.step};
}
export function lobbyCells(pixels,width,height,layout,channels=4){
 const out=[],teamWidth=layout.width/2;
 for(let team=0;team<2;team++){
  const left=layout.x+team*teamWidth,scores=[];
  for(let x=Math.floor(left+teamWidth*.04);x<left+teamWidth*.2;x++){
   let score=0;
   for(let row=0;row<5;row++)for(let dy=-Math.floor(layout.step*.16);dy<=layout.step*.16;dy++){
    const y=Math.round(layout.first+row*layout.step+dy),i=(y*width+x)*channels;
    if(y>=0&&y<height)score+=Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2]);
   }
   scores.push({x,score});
  }
  const peak=scores.reduce((a,b)=>b.score>a.score?b:a,{x:left+teamWidth*.11,score:0});
  const near=scores.filter(s=>s.score>peak.score*.45);
  const icon=near.length?(near[0].x+near[near.length-1].x)/2:peak.x;
  for(let row=0;row<5;row++){
   const cy=layout.first+row*layout.step;
   const box=(x,w)=>({x:Math.max(0,Math.floor(x)),y:Math.max(0,Math.floor(cy-layout.step*.26)),width:Math.max(1,Math.floor(w)),height:Math.max(12,Math.ceil(layout.step*.54))});
   const nameLeft=icon+layout.step*.47,nameRight=left+teamWidth*.56;
   out.push({team:team+1,row:row+1,name:box(nameLeft,nameRight-nameLeft),level:box(left+teamWidth*.008,icon-layout.step*.21-left-teamWidth*.008)});
  }
 }
 return out;
}
export function cleanLobbyName(text){
 return text.normalize('NFKC').replace(/[\r\n]+/g,' ').replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'').replace(/(?<=[\u3400-\u9fff])\s+(?=[\p{L}\p{N}])/gu,'').replace(/(?<=[0-9])\s+(?=[\u3400-\u9fff])/g,'').replace(/\s+/g,' ').trim().replace(/^[|｜]+|[|｜]+$/g,'').trim();
}
export function parsePlayerEntries(text){
 const active=new Map();
 for(const line of text.normalize('NFKC').split(/[\n,，;；]+/)){
  const raw=line.trim();if(!raw)continue;
  const event=raw.match(/^(.*?)\s*(進入|離開)組隊房間[。.!！]?$/u);
  const s=event?event[1].trim():raw;if(!s)continue;
  const full=s.match(/^(.{1,40}?)\s*#\s*([\p{L}\p{N}]{2,8})$/u);
  const pair=s.match(/^(\d{1,5})\s+(.{1,40})$/);
  const name=full?full[1].trim():pair?pair[2].trim():s;
  if(!name||name.length>40||(!full&&s.includes('#')))throw Error('請檢查這一行的名稱或 #標籤：'+raw);
  const id=full?name+'#'+full[2]:null,key=(id||name).toLowerCase()+(!id&&pair?':'+pair[1]:'');
  if(event?.[2]==='離開'){active.delete(key);continue;}
  active.set(key,{name,id,level:pair?Number(pair[1]):null});
 }
 return [...active.values()];
}
export function chooseCandidate(candidates,name,level,{complete=true}={}){
 const normalize=s=>s.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 const names=(Array.isArray(name)?name:[name]).map(normalize);const exact=candidates.filter(c=>names.includes(normalize(c.name)));
 if(!complete)return {selected:null,reason:'more'};
 const sameLevel=level?exact.filter(c=>c.level===Number(level)):[];
 if(sameLevel.length===1)return {selected:sameLevel[0].id,reason:'level'};
 if(sameLevel.length>1)return {selected:null,reason:'ambiguous'};
 if(exact.length===1)return {selected:exact[0].id,reason:'name'};
 return {selected:null,reason:exact.length?'ambiguous':'none'};
}
