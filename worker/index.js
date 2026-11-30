import { parseOPGG, parseOPGGSearch } from '../lib/opgg.mjs';
const cache=new Map();
const REGIONS=new Set(['tw','kr','jp','na','euw','eune','oce','vn','sg','ph','th','br','lan','las','tr','ru','me']);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const app = {async fetch(request,env,ctx){const u=new URL(request.url);if(Object.hasOwn(PORO_ASSETS,u.pathname))return new Response(Uint8Array.from(atob(PORO_ASSETS[u.pathname]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=3600'}});if(u.pathname==='/api/search'){
 if(request.method!=='GET')return json({error:'不支援的方法'},405);
 const region=u.searchParams.get('region')||'tw',name=u.searchParams.get('name')?.normalize('NFKC').trim(),page=Number(u.searchParams.get('page')||1);
 if(!REGIONS.has(region)||!name||name.length>40||/[#\u0000-\u001f]/.test(name)||!Number.isInteger(page)||page<1||page>20)return json({error:'請輸入玩家名稱並選擇伺服器'},400);
 const key='search:'+region+':'+name.toLowerCase()+':'+page,old=cache.get(key);if(old&&Date.now()-old.at<300000)return json({...old.data,cached:true});
 const url='https://op.gg/lol/summoners/search?q='+encodeURIComponent(name)+'&region='+region+'&page='+page;
 try{const r=await fetch(url,{headers:{'Accept-Language':'en-US,en;q=0.9','User-Agent':'RiftBalance/1.0'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('OP.GG 搜尋暫時無法讀取（'+r.status+'）');const html=await r.text();if(html.length>4000000)throw Error('搜尋結果過大，請輸入更完整的名稱');const parsed=parseOPGGSearch(html,region);const data={...parsed,page,hasMore:page*100<parsed.total,url};if(cache.size>200)cache.clear();cache.set(key,{at:Date.now(),data});return json(data);}catch(e){return json({error:e.name==='TimeoutError'?'搜尋逾時，請重試或輸入完整 Riot ID':e.message,url},502);}
 }if(u.pathname==='/api/player'){
 if(request.method!=='GET')return json({error:'不支援的方法'},405);
 const region=u.searchParams.get('region')||'tw',id=u.searchParams.get('id')?.normalize('NFKC').trim();if(!REGIONS.has(region)||!id||!/^.{1,40}#[\p{L}\p{N}]{2,8}$/u.test(id))return json({error:'請輸入完整 Riot ID，例如 玩家名稱#TW2'},400);
 const key=region+':'+id.toLowerCase(),old=cache.get(key);if(old&&Date.now()-old.at<300000)return json({...old.data,cached:true});
 const split=id.lastIndexOf('#'),link='https://op.gg/lol/summoners/'+region+'/'+encodeURIComponent(id.slice(0,split))+'-'+encodeURIComponent(id.slice(split+1));
 try{const upstream=await fetch(link,{headers:{'Accept-Language':'en-US,en;q=0.9','User-Agent':'RiftBalance/1.0'},signal:AbortSignal.timeout(20000)});if(!upstream.ok)return json({error:upstream.status===429?'OP.GG 查詢過於頻繁，請稍後重試':'OP.GG 暫時無法讀取（'+upstream.status+'），請開啟來源頁面核對',url:link},502);const html=await upstream.text();if(html.length>4000000)throw Error('OP.GG 回傳資料過大');const data={...parseOPGG(html,id),url:link,region};if(cache.size>200)cache.clear();cache.set(key,{at:Date.now(),data});return json(data);}catch(e){return json({error:e.name==='TimeoutError'?'OP.GG 查詢逾時，請稍後重試':e.message||'查詢失敗',url:link},502);}
 }if(u.pathname!=='/'&&u.pathname!=='/index.html')return new Response('Not found',{status:404});return new Response(HTML,{headers:{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Cache-Control':'no-cache'}});}};

export default {async fetch(request,env={},ctx){
 const origin=request.headers.get('Origin'),allowed=(env.ALLOWED_ORIGINS||'https://hting27.github.io').split(',').map(s=>s.trim());
 const isAPI=new URL(request.url).pathname.startsWith('/api/');
 if(isAPI&&origin&&!allowed.includes(origin))return new Response('Origin not allowed',{status:403});
 const headers=new Headers();if(isAPI&&origin){headers.set('Access-Control-Allow-Origin',origin);headers.set('Vary','Origin');headers.set('Access-Control-Allow-Methods','GET, OPTIONS');headers.set('Access-Control-Allow-Headers','Content-Type');}
 if(isAPI&&request.method==='OPTIONS')return new Response(null,{status:204,headers});
 const response=await app.fetch(request,env,ctx);if(!isAPI||!origin)return response;const finalHeaders=new Headers(response.headers);for(const [k,v]of headers)finalHeaders.set(k,v);return new Response(response.body,{status:response.status,headers:finalHeaders});
}};
