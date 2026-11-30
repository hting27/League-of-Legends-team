export function parseOPGGSearch(html,region){
 const decode=s=>s.replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)));
 const candidates=[],seen=new Set();
 for(const m of html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)){
  const href=decode(m[1]);if(!href.startsWith('/lol/summoners/'+region+'/'))continue;
  const alt=m[2].match(/<img\b[^>]*alt="([^"]*#[^"]+)"/);
  const level=m[2].match(/>\s*(\d{1,5})\s*<\/div>/);
  if(!alt||!level)continue;
  const id=decode(alt[1]);if(!/^.{1,40}#[\p{L}\p{N}]{2,8}$/u.test(id)||seen.has(id.toLowerCase()))continue;
  seen.add(id.toLowerCase());const at=id.lastIndexOf('#');
  candidates.push({id,name:id.slice(0,at),tag:id.slice(at+1),level:Number(level[1]),url:'https://op.gg'+href});
 }
 const totalMatch=html.match(/There are a total of\s*<strong>([\d,]+)<\/strong>/);
 if(!totalMatch&&!candidates.length&&!html.includes('No search results'))throw Error('OP.GG 搜尋頁格式已變更，請開啟 OP.GG 核對或輸入完整 Riot ID');
 const total=totalMatch?Number(totalMatch[1].replaceAll(',','')):candidates.length;
 return {candidates,total};
}
export function parseOPGG(html,expectedId){
 const docs=[];for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)){try{const d=JSON.parse(m[1]);docs.push(...(d['@graph']||[d]));}catch{}}
 const person=docs.find(d=>d['@type']==='Person');if(!person||typeof person.name!=='string'||person.name.toLowerCase()!==expectedId.toLowerCase())throw Error('找不到完整 Riot ID 對應的玩家，請確認名稱、標籤及伺服器');
 const profile=docs.find(d=>d['@type']==='ProfilePage');const text=html.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#x20;/g,' ').replace(/\s+/g,' ');
 function queue(label){const re=new RegExp(String.raw`${label}\s+(?:(Unranked)|(Iron|Bronze|Silver|Gold|Platinum|Emerald|Diamond|Master|Grandmaster|Challenger)(?:\s+([1-4]|IV|III|II|I))?\s+([\d,]+)\s+LP)`,'g');let found;for(const m of text.matchAll(re)){if(m[1])found={tier:'UNRANKED',division:4,lp:0};else found={tier:m[2].toUpperCase(),division:({I:1,II:2,III:3,IV:4}[m[3]]||Number(m[3])||1),lp:Number(m[4].replaceAll(',',''))};}return found||null;}
 const solo=queue('Ranked Solo/Duo'),flex=queue('Ranked Flex');if(!solo&&!flex)throw Error('OP.GG 頁面格式已變更或資料尚未載入，請開啟玩家頁面核對後手動填寫');
 const roleSegment=html.slice(html.indexOf('Role share'));const list=roleSegment.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/);let roles={};if(list){const items=[...list[1].matchAll(/<li\b[^>]*>[\s\S]*?<\/li>/g)];const keys=['TOP','JUNGLE','MID','ADC','SUPPORT'],labels=['Top','Jungle','Middle','Bottom','Support'];if(items.length===5&&items.every((m,i)=>m[0].includes('gt;'+labels[i]+'&lt;'))){items.forEach((m,i)=>{const plain=m[0].replace(/<[^>]*>/g,' ');const v=plain.match(/(\d{1,3})%/);if(v)roles[keys[i]]=Number(v[1]);});}}
 return {id:person.name,solo,flex,roles,source:'OP.GG',updatedAt:profile?.dateModified||null,fetchedAt:new Date().toISOString(),warning:Object.keys(roles).length?'':'OP.GG 未提供路線比例，請手動設定常玩路線'};
}
