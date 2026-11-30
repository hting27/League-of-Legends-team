const apiBaseUrl=window.RIFT_CONFIG?.apiBaseUrl??'same-origin';
function fetchPlayerAPI(route,options){if(!apiBaseUrl)throw Error('自動查詢尚未啟用，請輸入完整 Riot ID，並手動設定牌位。');const base=apiBaseUrl==='same-origin'?location.origin:apiBaseUrl.replace(/\/$/,'');return fetch(base+route,options);}
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mode='rift',funGame='rift',funPlayers=[],rankedPlayers=[],initialMode='rift',players=[],results=[],option=0,busy=false,epoch=0,editIndex=-1,imageFile=null,previewUrl=null,toastTimer,busyLabel='查詢中…',ocrRunning=false,ocrAliases=new Map(),resolutionState=[],resolutionKey='';
const storageKey='rift-balance-v1';
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,5500);}
function save(){try{localStorage.setItem(storageKey,JSON.stringify({players:mode==='fun'?rankedPlayers:players,funPlayers:mode==='fun'?players:funPlayers,region:$('#region').value,mode,funGame,roleWeight:$('#roleWeight').value}));}catch{}}
function invalidate(){results=[];$('#resultContent').hidden=true;$('#resultEmpty').hidden=false;$('#resultActions').hidden=true;}
function rankHtml(r){if(!r)return '<span class="hint">尚未取得</span>';if(r.tier==='UNRANKED')return '<span class="hint">未定級</span>';const i=TIERS.indexOf(r.tier);return '<span class="rank tier-'+esc(r.tier)+'">'+esc(TIER_NAMES[i]||r.tier)+(i<7?' '+esc(r.division):'')+' <span class="lp">'+esc(r.lp)+' LP</span></span>';}
function topRoles(p){return Object.entries(p.roles||{}).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,2);}
function gameMode(){return mode==='fun'?funGame:mode;}
function gameName(value=gameMode()){return value==='aram'?'隨機單中':'召喚峽谷';}
function render(){
 document.body.dataset.strategy=groupingOptions().strategy;
 document.body.dataset.mode=gameMode();document.body.dataset.section=mode;
 const aram=gameMode()==='aram';
 $('#resultEmptyHint').textContent=mode==='fun'?(aram?'輸入至少 2 位玩家，按「隨機分隊」。':'輸入 10 位玩家，按「隨機分隊」。'):aram?'輸入至少 2 位玩家，按「確認並分隊」。':'輸入 10 位玩家，按「加入玩家並分隊」。';
 $('#importBtn').disabled=busy||ocrRunning;
 $('#importBtn').textContent=busy?busyLabel:mode==='fun'?'隨機分隊':aram?'確認並分隊':'加入玩家並分隊';
 $('#region').disabled=busy;$('#roleWeight').disabled=busy;$('#funGame').disabled=busy||ocrRunning;
 $('#idsLabel').querySelector('span').textContent=mode==='fun'?'每行一位；可貼上名字、Riot ID 或組隊房間訊息':'每行一位；可填名稱、等級＋名稱，或完整 Riot ID';
 if($('#serviceNotice'))$('#serviceNotice').hidden=mode==='fun'||(typeof apiBaseUrl!=='undefined'&&Boolean(apiBaseUrl));
}
async function queryPlayers(indices,{autoGroup=false}={}){if(busy||mode==='fun')return;busy=true;busyLabel='查詢牌位…';const run=++epoch,queryMode=mode;invalidate();render();for(const i of indices){if(run!==epoch)break;const p=players[i];if(!p)break;p.loading=true;render();try{const r=await fetchPlayerAPI('/api/player?id='+encodeURIComponent(p.id)+'&region='+encodeURIComponent(p.region||$('#region').value),{signal:AbortSignal.timeout(25000)});const data=await r.json();if(run!==epoch)break;if(!r.ok){p.error=data.error||'查詢失敗';p.url=data.url||p.url;}else{Object.assign(p,data,{manual:false,error:null});}}catch(e){if(run!==epoch)break;p.error=e.name==='TimeoutError'?'查詢逾時，請重新查詢':e.message||'網路連線失敗，請稍後重試';}p.loading=false;render();save();}if(run===epoch){busy=false;render();save();const errors=players.filter(p=>p.error).length;if(autoGroup&&mode===queryMode&&canGenerate()){generate();if(errors)toast('已分隊；'+errors+' 位玩家資料未更新，可修正名單後再確認。');}else{toast(errors?'查詢完成，'+errors+' 位玩家需要核對。可在分隊結果編輯補齊。':'玩家資料查詢完成');}}}
function renderResolutions(){
 const allMatched=resolutionState.length>0&&resolutionState.every(r=>r.selected);$('#resolutionPanel').hidden=busy||!resolutionState.length;$('#resolutionTitle').hidden=allMatched;$('#resolutionHint').hidden=allMatched;$('#noCandidatesBtn').hidden=busy||!allMatched;$('#noCandidatesBtn').disabled=busy||ocrRunning;$('#importBtn').hidden=!busy&&allMatched;
 $('#resolutionRows').innerHTML=resolutionState.map((r,i)=>r.selected?'':'<div class="resolve-row"><div><b>'+esc(r.name)+'</b><span class="hint">'+(r.level?'截圖 '+r.level+' 級 · ':'')+esc(r.message||'查找中…')+'</span></div><div class="resolve-correction"><label>名稱<input id="resolveName'+i+'" value="'+esc(r.name)+'" '+(busy?'disabled':'')+'></label><label>等級<input id="resolveLevel'+i+'" type="number" min="1" max="99999" value="'+(r.level||'')+'" '+(busy?'disabled':'')+'></label><button type="button" class="secondary" data-retry="'+i+'" '+(busy?'disabled':'')+'>重新查找</button></div>'+(r.candidates?.length?'<label class="sr-only" for="candidate'+i+'">'+esc(r.name)+'的帳號</label><select id="candidate'+i+'" data-candidate="'+i+'" '+(busy?'disabled':'')+'><option value="">請選擇玩家</option>'+r.candidates.map(c=>'<option value="'+esc(c.id)+'" '+(r.selected===c.id?'selected':'')+'>'+esc(c.id)+' · '+c.level+' 級'+(r.level===c.level?'（等級吻合）':'')+'</option>').join('')+'</select>':'')+'<a class="hint source-link" href="'+esc(r.url||'https://op.gg/lol/summoners/search?q='+encodeURIComponent(r.name)+'&region='+$('#region').value)+'" target="_blank" rel="noopener noreferrer">在 OP.GG 核對</a></div>').join('');
}
async function searchEntry(entry,region){
 if(mode==='fun')throw Error('娛樂模式不需要查詢玩家資料。');
 const search=async name=>{const r=await fetchPlayerAPI('/api/search?name='+encodeURIComponent(name)+'&region='+region,{signal:AbortSignal.timeout(25000)});const data=await r.json();if(!r.ok)throw Error(data.error||'搜尋失敗');return data;};
 let data=await search(entry.name);data.matchNames=[entry.name];
 const alternatives=ocrAliases.get(JSON.stringify([entry.name,entry.level]))||[];
 for(const name of alternatives){
  if(data.candidates.some(c=>data.matchNames.some(n=>c.name.replace(/\s/g,'').toLowerCase()===n.replace(/\s/g,'').toLowerCase())))break;
  if(name===entry.name)continue;
  const extra=await search(name);data={...data,candidates:[...new Map([...data.candidates,...extra.candidates].map(c=>[c.id,c])).values()],hasMore:data.hasMore||extra.hasMore,matchNames:[...data.matchNames,name]};
 }

 return data;
}
function useResolvedPlayers(){
 if(busy||ocrRunning||!resolutionState.length||resolutionState.some(r=>!r.selected))return;
 if(resolutionKey!==$('#region').value+':'+$('#ids').value.trim())return;
 const ids=resolutionState.map(r=>r.selected);if(mode==='rift'&&ids.length!==10)return toast('召喚峽谷需要 10 位玩家，請修改名單。');
 if(new Set(ids.map(id=>id.toLowerCase())).size!==ids.length)return toast('有兩列對應到同一位玩家，請修改名單再試。');
 const region=$('#region').value,existing=new Map(players.filter(p=>p.region===region&&p.source!=='DEMO').map(p=>[p.id.toLowerCase(),p]));
 players=ids.map(id=>({...existing.get(id.toLowerCase()),id,region,roles:existing.get(id.toLowerCase())?.roles||{}}));
 $('#ids').value=ids.join('\n');$('#resolutionPanel').hidden=true;resolutionState=[];resolutionKey='';renderResolutions();
 invalidate();save();render();queryPlayers(players.map((_,i)=>i),{autoGroup:true});
}
$('#noCandidatesBtn').onclick=useResolvedPlayers;
$('#ids').oninput=()=>{if(!busy){resolutionState=[];resolutionKey='';renderResolutions();}};
$('#resolutionRows').onclick=e=>{const retry=e.target.closest('[data-retry]');if(!retry||busy||ocrRunning)return;const i=Number(retry.dataset.retry),r=resolutionState[i];r.name=$('#resolveName'+i).value.trim();r.level=Number($('#resolveLevel'+i).value)||null;r.selected=null;r.candidates=[];$('#ids').value=resolutionState.map(p=>p.selected||(p.level?p.level+' ':'')+p.name).join('\n');resolutionKey=$('#region').value+':'+$('#ids').value.trim();$('#importBtn').onclick();};
$('#resolutionRows').onchange=e=>{const el=e.target.closest('[data-candidate]');if(!el||busy)return;resolutionState[Number(el.dataset.candidate)].selected=el.value;useResolvedPlayers();};
$('#importBtn').onclick=async()=>{
 if(busy||ocrRunning)return;let entries;try{entries=parsePlayerEntries($('#ids').value);}catch(e){return toast(e.message);}
 if(!entries.length)return toast('請輸入玩家名稱，或先辨識遊戲大廳截圖。');
 if(gameMode()==='rift'&&entries.length!==10)return toast('召喚峽谷需要 10 位玩家，請檢查完整名單。');
 if(gameMode()==='aram'&&(entries.length<2||entries.length>10))return toast('隨機單中請輸入 2～10 位玩家。');
 if(mode==='fun'){players=entries.map(entry=>({id:entry.id||entry.name}));funPlayers=players;resolutionState=[];resolutionKey='';renderResolutions();invalidate();save();render();generate();return;}
 const region=$('#region').value,key=region+':'+$('#ids').value.trim();
 if(key===resolutionKey&&resolutionState.every(r=>r.selected)){useResolvedPlayers();return;}
 const needsLookup=entries.some(r=>!r.id);const previous=key===resolutionKey?resolutionState:[];
 resolutionKey=key;resolutionState=entries.map((r,i)=>previous[i]?.selected?previous[i]:{...r,selected:r.id,candidates:[],message:r.id?'完整 Riot ID':'查找中…'});
 busy=true;busyLabel='查找玩家…';const run=++epoch,startMode=mode;invalidate();render();renderResolutions();
 for(const entry of resolutionState){
  if(entry.selected)continue;
  try{const data=await searchEntry(entry,region);if(run!==epoch)return;entry.candidates=data.candidates;entry.url=data.url;const choice=chooseCandidate(data.candidates,data.matchNames||[entry.name],entry.level,{complete:!data.hasMore});entry.selected=choice.selected;entry.message=choice.reason==='level'?'同名、同等級吻合':choice.reason==='name'?'唯一同名帳號'+(entry.level?'，目前 '+data.candidates.find(c=>c.id===choice.selected).level+' 級':''):choice.reason==='more'?'候選較多，請到 OP.GG 核對':data.candidates.length?'請選擇正確帳號':'找不到玩家，請修正名稱或填入 #標籤';}catch(e){entry.message=e.message||'搜尋失敗，請重試';}
  renderResolutions();
 }
 if(run!==epoch)return;busy=false;render();renderResolutions();
 if(startMode!==mode)return toast('玩家查找完成，請在目前模式再次確認。');
 if(resolutionState.every(r=>r.selected)){if(needsLookup){renderResolutions();toast('全員已自動配對，可直接分組。');}else useResolvedPlayers();}else toast('有玩家需要核對，選完帳號後會直接分隊。');
};
$('#resultContent').onclick=e=>{const edit=e.target.closest('[data-edit]');if(edit&&!busy)openEdit(Number(edit.dataset.edit));};
$('#roleWeight').onchange=()=>{invalidate();render();save();};$('#region').onchange=()=>{resolutionState=[];resolutionKey='';renderResolutions();save();};
function canGenerate(){return !busy&&(gameMode()==='aram'?players.length>=2&&players.length<=10:players.length===10);}
function groupingOptions(){const value=$('#roleWeight').value;return {mode:gameMode(),strategy:mode==='fun'||(mode==='rift'&&value==='random')?'random':'balanced',roleWeight:value==='random'?300:Number(value)};}
function modeName(){return mode==='fun'?'娛樂模式':gameName();}
function setMode(next){
 const previous=mode,hadResults=results.length>0,target=['rift','aram','fun'].includes(next)?next:'rift';
 if(target==='fun'&&previous!=='fun'){if(busy){++epoch;busy=false;}rankedPlayers=players.map(p=>({...p,loading:false}));players=funPlayers;}
 if(previous==='fun'&&target!=='fun'){funPlayers=players;players=rankedPlayers;}
 mode=target;resolutionState=[];resolutionKey='';renderResolutions();
 for(const m of ['rift','aram','fun']){const active=mode===m;$('#'+m+'Mode').classList.toggle('active',active);$('#'+m+'Mode').setAttribute('aria-pressed',String(active));}
 $('#modeTitle').textContent=mode==='fun'?'娛樂模式分組':gameName()+'分組';
 if(!$('#ids').value.trim())$('#ids').value=players.map(p=>p.id).join('\n');
 invalidate();render();save();
 if(hadResults&&canGenerate()&&mode!=='fun'&&previous!=='fun'){results=balance(players,groupingOptions());option=0;showResult();}
}
$('#riftMode').onclick=()=>setMode('rift');$('#aramMode').onclick=()=>setMode('aram');$('#funMode').onclick=()=>setMode('fun');
$('#funGame').onchange=()=>{funGame=$('#funGame').value==='aram'?'aram':'rift';invalidate();render();save();};
function generate(){try{results=mode==='fun'?[randomTeams(players,{mode:gameMode()})]:balance(players,groupingOptions());option=0;showResult();$('#results').scrollIntoView({behavior:'smooth',block:'start'});}catch(e){toast(e.message);}}


const LANE_SHAPES={
 TOP:'<path fill="#414141" fill-rule="evenodd" d="M4 4h24v24H4zm5 5v14h14V9z"/><path d="M4 4h24l-5 5H9v14l-5 5z"/><path fill="#414141" d="M13 13h6v6h-6z"/>',
 JUNGLE:'<path d="M15 29C12 20 7 20 5 12L2 4c7 5 9 11 11 16C12 12 13 6 16 1c-1 9 1 11 1 18C20 12 23 7 29 3c-4 7-4 11-9 17l-3 9z"/><path d="M6 17l-4-5c0 10 5 11 9 13zM22 19l8-7c-2 10-5 10-10 14z"/>',
 MID:'<path fill="#414141" fill-rule="evenodd" d="M4 4h24v24H4zm5 5v14h14V9z"/><path d="M4 24L24 4h4v4L8 28H4z"/>',
 ADC:'<path fill="#414141" fill-rule="evenodd" d="M4 4h24v24H4zm5 5v14h14V9z"/><path d="M28 28H4l5-5h14V9l5-5z"/><path fill="#414141" d="M13 13h6v6h-6z"/>',
 SUPPORT:'<path d="M12 2h8l2 4-6 7-6-7zM2 9h10l3 6-5 3-2-4-5-2zM30 9H20l-3 6 5 3 2-4 5-2zM14 14l2 2 2-2 2 13-4 4-4-4z"/>'
};
function laneHtml(role){return '<div class="lane-icon"><svg class="lane-glyph" viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">'+(LANE_SHAPES[role]||'')+'</svg><b>'+esc(role)+'</b></div>';}

function showResult(){const r=results[option];if(!r)return;$('#resultContent').hidden=false;$('#resultEmpty').hidden=true;$('#resultActions').hidden=false;$('#alternativeBtn').disabled=mode!=='fun'&&results.length<2;$('#alternativeBtn').textContent=mode==='fun'?'重新隨機':'其他方案';$('#blueTeamTitle').textContent='藍方隊伍（'+r.blue.length+' 人）';$('#redTeamTitle').textContent='紅方隊伍（'+r.red.length+' 人）';
 if(r.entertainment){
  for(const side of ['blue','red'])$('#'+side+'Players').innerHTML=r[side].map((p,i)=>{
   const leading=r.mode==='rift'?laneHtml(p.assigned):'<span class="aram-player-number">'+(i+1)+'</span>';
   return '<div class="team-player">'+leading+'<div class="player-info"><div class="id-name" title="'+esc(p.id)+'">'+esc(p.id)+'</div></div></div>';
  }).join('');
  return;
 }

 $('#gapValue').textContent=Math.abs(r.blueScore-r.redScore)+' 分';$('#fitValue').textContent=r.roleFit===null?'':r.roleFit+'%';$('#optionValue').textContent=(option+1)+' / '+results.length;$('#blueAvg').textContent=r.blueScore;$('#redAvg').textContent=r.redScore;
 for(const side of ['blue','red'])$('#'+side+'Players').innerHTML=r[side].map((p,i)=>{const best=bestRank(p);
 const leading=r.mode==='aram'?'<span class="aram-player-number">'+(i+1)+'</span>':laneHtml(p.assigned);
 return '<div class="team-player ranked-player">'+leading+'<div class="player-info"><div class="id-name" title="'+esc(p.id)+'">'+esc(p.id)+'</div><button class="edit-btn" data-edit="'+players.findIndex(q=>q.id===p.id&&q.region===p.region)+'" '+(busy?'disabled':'')+'>編輯</button></div><div class="result-rank">'+rankHtml(best?.rank||p.solo||p.flex)+'<div class="hint">'+(best?'採用'+best.queue+' · ':'')+p.score+' 分</div></div></div>';}).join('');}
$('#alternativeBtn').onclick=()=>{if(mode==='fun'){generate();return;}option=(option+1)%results.length;showResult();};$('#swapBtn').onclick=()=>{const r=results[option];[r.blue,r.red]=[r.red,r.blue];[r.blueScore,r.redScore]=[r.redScore,r.blueScore];showResult();};
$('#copyBtn').onclick=async()=>{const r=results[option];let text;
 if(r.entertainment){
  text='自動分組 · 娛樂模式 · '+gameName(r.mode)+'\n';
  for(const side of ['blue','red'])text+='\n'+(side==='blue'?'藍方':'紅方')+'（'+r[side].length+' 人）\n'+r[side].map(p=>(r.mode==='rift'?p.assigned+'：':'')+p.id).join('\n')+'\n';
 }else{
  text='自動分組 · '+modeName()+(r.strategy==='random'?' · 全部隨機':'')+'\n單雙、彈性取高\n';
  for(const side of ['blue','red'])text+='\n'+(side==='blue'?'藍方':'紅方')+'（'+r[side].length+' 人） · 平均參考分 '+r[side+'Score']+'\n'+r[side].map(p=>(r.mode==='aram'?'':p.assigned+'：')+p.id).join('\n')+'\n';
  text+='\n平均分差 '+Math.abs(r.blueScore-r.redScore)+(r.mode==='aram'?'':' · 路線適性 '+r.roleFit+'%')+'\n參考分不是 MMR 或預測勝率。';
 }
 try{await navigator.clipboard.writeText(text);toast('已複製，可以貼給朋友了。');}catch{const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='poro-teams.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('無法存取剪貼簿，已下載文字檔。');}
};
function openEdit(i){editIndex=i;const p=players[i];$('#editName').textContent=p.id;$('#rankEditors').innerHTML=['solo','flex'].map(k=>{const r=p[k]||{tier:'UNKNOWN',division:4,lp:0};return '<div class="rank-editor"><h3>'+(k==='solo'?'單雙積分':'彈性積分')+'</h3><div><label>牌位<select id="'+k+'Tier"><option value="UNKNOWN">尚未取得</option><option value="UNRANKED">未定級</option>'+TIERS.map((t,j)=>'<option value="'+t+'">'+TIER_NAMES[j]+'</option>').join('')+'</select></label><label>分區<select id="'+k+'Division">'+[1,2,3,4].map(v=>'<option value="'+v+'">'+v+'</option>').join('')+'</select></label><label>LP<input id="'+k+'LP" type="number" min="0" max="9999" value="'+Number(r.lp||0)+'" required></label></div></div>';}).join('');for(const k of ['solo','flex']){const r=p[k]||{};$('#'+k+'Tier').value=r.tier||'UNKNOWN';$('#'+k+'Division').value=r.division||4;}$('#mainRole').value='';$('#secondRole').value='';$('#editDialog').showModal();}
$('#editForm').onsubmit=e=>{e.preventDefault();const p=players[editIndex];for(const k of ['solo','flex']){const tier=$('#'+k+'Tier').value;p[k]=tier==='UNKNOWN'?null:{tier,division:Number($('#'+k+'Division').value),lp:Number($('#'+k+'LP').value)};}const main=$('#mainRole').value,second=$('#secondRole').value;if(mode==='rift'&&main)p.roles=second&&second!==main?{[main]:75,[second]:25}:{[main]:100};p.manual=true;p.error=null;invalidate();save();render();$('#editDialog').close();if(canGenerate())generate();toast('已儲存玩家資料並更新分隊。');};
$('#guideBtn').onclick=()=>$('#guideDialog').showModal();document.querySelectorAll('.close-dialog').forEach(el=>el.onclick=()=>el.closest('dialog').close());document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
function selectTab(image){$('#imageInput').hidden=!image;$('#textTab').classList.toggle('active',!image);$('#imageTab').classList.toggle('active',image);$('#textTab').setAttribute('aria-selected',String(!image));$('#imageTab').setAttribute('aria-selected',String(image));$('#idsLabel').firstChild.textContent=image?(mode==='aram'?'辨識結果':'辨識結果（請核對後再匯入）'):'玩家名單 ';}$('#textTab').onclick=()=>selectTab(false);$('#imageTab').onclick=()=>selectTab(true);
function setImage(file){if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))return toast('請選擇 PNG、JPG 或 WebP 圖片。');if(file.size>10*1024*1024)return toast('截圖請小於 10 MB。');if(ocrRunning)return toast('截圖正在辨識，請稍候。');imageFile=file;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(file);$('#imagePreview').src=previewUrl;$('#imagePreview').hidden=true;prepareScreenshot(file);$('#pasteArea').textContent='';selectTab(true);}$('#file').onchange=e=>setImage(e.target.files[0]);$('#dropzone').ondragover=e=>{e.preventDefault();};$('#dropzone').ondrop=e=>{e.preventDefault();setImage(e.dataTransfer.files[0]);};document.addEventListener('paste',e=>{const files=[...(e.clipboardData?.files||[])];for(const item of e.clipboardData?.items||[]){if(item.type.startsWith('image/')){const f=item.getAsFile();if(f)files.push(f);}}const f=files.find(f=>f.type.startsWith('image/'));if(f){e.preventDefault();setImage(f);}else if(e.target===$('#pasteArea')){e.preventDefault();toast('剪貼簿裡沒有圖片，請先複製一張截圖。');}});
$('#pasteBtn').onclick=async()=>{selectTab(true);try{if(!navigator.clipboard?.read)throw Error('unsupported');const items=await navigator.clipboard.read();for(const item of items){const type=item.types.find(t=>['image/png','image/jpeg','image/webp'].includes(t));if(type){const blob=await item.getType(type);setImage(new File([blob],'clipboard.'+type.split('/')[1],{type}));return;}}toast('剪貼簿裡沒有圖片，請先複製一張截圖。');}catch{$('#pasteArea').focus();toast('請在貼上框按 Ctrl+V，即可直接貼入圖片。');}};
async function loadOCR(){if(window.Tesseract)return window.Tesseract;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=resolve;s.onerror=()=>reject(Error('OCR 元件下載失敗，請檢查網路後重試'));document.head.append(s);});return window.Tesseract;}
$('#ocrBtn').onclick=()=>recognizeScreenshot();
try{const data=JSON.parse(localStorage.getItem(storageKey)||'null');if(data){
 if(Array.isArray(data.players))players=data.players.filter(p=>p&&typeof p.id==='string'&&parseIds(p.id).length===1).slice(0,10).map(p=>({...p,loading:false}));
 if(Array.isArray(data.funPlayers))funPlayers=data.funPlayers.filter(p=>{try{return p&&typeof p.id==='string'&&parsePlayerEntries(p.id).length===1;}catch{return false;}}).slice(0,10).map(p=>({id:p.id}));
 if([...$('#region').options].some(o=>o.value===data.region))$('#region').value=data.region;
 if(['rift','aram','fun'].includes(data.mode))initialMode=data.mode;
 if(data.funGame==='aram')funGame='aram';
 if(data.roleWeight!==undefined)$('#roleWeight').value=data.roleWeight;
}}catch{}$('#funGame').value=funGame;setMode(initialMode);

// Draw once per page load. Both mode settings share the same visual slot.
function initializePoroArt(){
 const choices=Array.from({length:21},(_,i)=>i);
 for(let i=choices.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
 document.querySelectorAll('.poro-random').forEach(el=>{
  const index=choices[Number(el.dataset.poroSlot)];
  el.dataset.poroIndex=String(index);
  el.style.backgroundPosition=((index%7)*100/6)+'% '+Math.floor(index/7)*50+'%';
 });
}
initializePoroArt();
