let screenshotSource=null,screenshotCrop=null,screenshotLayout=null,cropStart=null,imageRevision=0;
function createCanvas(width,height){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(width));c.height=Math.max(1,Math.round(height));return c;}
async function prepareScreenshot(file){
 const revision=++imageRevision;$('#ocrBtn').disabled=true;screenshotSource=null;$('#cropTools').hidden=true;
 try{
  const bitmap=await createImageBitmap(file);if(revision!==imageRevision){bitmap.close();return;}
  const scale=Math.min(1,3000/bitmap.width,2200/bitmap.height);
  screenshotSource=createCanvas(bitmap.width*scale,bitmap.height*scale);screenshotSource.getContext('2d').drawImage(bitmap,0,0,screenshotSource.width,screenshotSource.height);bitmap.close();
  screenshotCrop=null;ocrAliases.clear();const pixels=screenshotSource.getContext('2d').getImageData(0,0,screenshotSource.width,screenshotSource.height);
  screenshotLayout=locateLobby(pixels.data,pixels.width,pixels.height);$('#cropTools').hidden=false;drawCropPreview();$('#ocrBtn').disabled=false;
 }catch{toast('圖片無法讀取，請重新貼上或選檔。');}
}
function drawCropPreview(){
 if(!screenshotSource)return;const c=$('#cropCanvas'),scale=Math.min(1,1000/screenshotSource.width);c.width=Math.round(screenshotSource.width*scale);c.height=Math.round(screenshotSource.height*scale);
 const g=c.getContext('2d');g.drawImage(screenshotSource,0,0,c.width,c.height);const r=screenshotCrop||screenshotLayout;
 if(r){g.strokeStyle='#afdae8';g.lineWidth=2;g.strokeRect(r.x*scale,r.y*scale,r.width*scale,r.height*scale);}
}
function cropPoint(e){const c=$('#cropCanvas'),r=c.getBoundingClientRect();return{x:Math.max(0,Math.min(screenshotSource.width,(e.clientX-r.left)/r.width*screenshotSource.width)),y:Math.max(0,Math.min(screenshotSource.height,(e.clientY-r.top)/r.height*screenshotSource.height))};}
$('#cropCanvas').onpointerdown=e=>{if(!screenshotSource||ocrRunning)return;cropStart=cropPoint(e);e.target.setPointerCapture(e.pointerId);};
$('#cropCanvas').onpointermove=e=>{if(!cropStart)return;const p=cropPoint(e);screenshotCrop={x:Math.min(p.x,cropStart.x),y:Math.min(p.y,cropStart.y),width:Math.abs(p.x-cropStart.x),height:Math.abs(p.y-cropStart.y)};drawCropPreview();};
$('#cropCanvas').onpointerup=e=>{if(!cropStart)return;const p=cropPoint(e);screenshotCrop={x:Math.min(p.x,cropStart.x),y:Math.min(p.y,cropStart.y),width:Math.abs(p.x-cropStart.x),height:Math.abs(p.y-cropStart.y)};cropStart=null;if(screenshotCrop.width<50||screenshotCrop.height<30)screenshotCrop=null;drawCropPreview();};
$('#cropCanvas').onpointercancel=()=>{cropStart=null;};
$('#resetCrop').onclick=()=>{if(ocrRunning)return;screenshotCrop=null;drawCropPreview();};
function ocrCell(source,box,{digits=false,size=125}={}){
 const c=createCanvas(box.width,box.height),g=c.getContext('2d');g.drawImage(source,box.x,box.y,box.width,box.height,0,0,c.width,c.height);
 const image=g.getImageData(0,0,c.width,c.height),p=image.data,hist=new Uint32Array(256);let yellowFirst=c.width,yellowCount=0;
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
  const i=(y*c.width+x)*4,v=Math.round((p[i]+p[i+1]+p[i+2])/3);hist[v]++;
  if(!digits&&p[i]>95&&p[i+1]>65&&p[i+2]<p[i+1]*.6&&p[i]>p[i+2]*1.6){yellowFirst=Math.min(yellowFirst,x);yellowCount++;}
 }
 let low=0,high=255,n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>c.width*c.height*.01){low=i;break;}}n=0;for(let i=255;i>=0;i--){n+=hist[i];if(n>c.width*c.height*.01){high=i;break;}}
 for(let i=0;i<p.length;i+=4){const v=(p[i]+p[i+1]+p[i+2])/3;const out=Math.max(0,Math.min(255,255-(v-low)*255/Math.max(30,high-low)));p[i]=p[i+1]=p[i+2]=out;p[i+3]=255;}g.putImageData(image,0,0);
 // The host crown is gray; gold name pixels begin after it.
 const left=!digits&&yellowCount>20?Math.max(0,yellowFirst-2):0,scale=size/c.height;
 const out=createCanvas((c.width-left)*scale+40,size+40),ctx=out.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(c,left,0,c.width-left,c.height,20,20,(c.width-left)*scale,size);return out;
}
async function recognizeScreenshot(){
 if(!screenshotSource||ocrRunning||busy)return;
 ocrRunning=true;renderResolutions();const btn=$('#ocrBtn'),revision=imageRevision;btn.disabled=true;$('#importBtn').disabled=true;$('#ocrLayout').disabled=true;$('#resetCrop').disabled=true;
 let worker,secondary;
 try{
  btn.textContent='正在載入中英文辨識…';const ocr=await loadOCR();worker=await ocr.createWorker('chi_tra+eng',1);
  let source=screenshotSource;
  if(screenshotCrop){const r=screenshotCrop;source=createCanvas(r.width,r.height);source.getContext('2d').drawImage(screenshotSource,r.x,r.y,r.width,r.height,0,0,source.width,source.height);}
  if($('#ocrLayout').value==='text'){
   await worker.setParameters({tessedit_pageseg_mode:'6'});const {data}=await worker.recognize(source);$('#ids').value=data.text.normalize('NFKC').trim();toast('辨識完成，請核對玩家名單後分隊。');return;
  }
  const pixels=source.getContext('2d').getImageData(0,0,source.width,source.height);
  let layout=locateLobby(pixels.data,pixels.width,pixels.height);
  if(!layout&&screenshotCrop)layout={x:0,y:0,width:source.width,height:source.height,first:source.height/10,step:source.height/5};
  if(!layout)throw Error('未找到左右兩隊名單，請在圖片上框選兩隊的五列玩家，再辨識。');
  const cells=lobbyCells(pixels.data,pixels.width,pixels.height,layout),rows=[];
  for(let i=0;i<cells.length;i++){
   const cell=cells[i];btn.textContent='辨識玩家 '+(i+1)+' / '+cells.length;
   await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
   const crop=ocrCell(source,cell.name,{size:100}),first=(await worker.recognize(crop)).data;let name=cleanLobbyName(first.text),variants=[name];const alternate=(await worker.recognize(ocrCell(source,cell.name,{size:125}))).data;variants.push(cleanLobbyName(alternate.text));
   if(first.confidence<72){
    if(!secondary)secondary=await ocr.createWorker('chi_tra',1);
    await secondary.setParameters({tessedit_pageseg_mode:'7'});const second=(await secondary.recognize(crop)).data;
    variants.push(cleanLobbyName(second.text));if(second.confidence>first.confidence)name=cleanLobbyName(second.text);
   }
   await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});
   const levelText=(await worker.recognize(ocrCell(source,cell.level,{digits:true}))).data.text.replace(/\D/g,''),level=Number(levelText);
   const validLevel=level>0&&level<100000?level:null;ocrAliases.set(JSON.stringify([name,validLevel]),[...new Set(variants)].filter(v=>v&&v.length<=40).slice(0,3));rows.push({name,level:validLevel,team:cell.team,row:cell.row});
  }
  if(revision!==imageRevision)return;
  $('#ids').value=rows.map(r=>(r.level?r.level+' ':'')+(r.name||'請填寫隊伍'+r.team+'第'+r.row+'位名字')).join('\n');
  resolutionState=[];resolutionKey='';renderResolutions();
  toast('已逐列辨識 '+rows.length+' 位玩家，核對名字後按分隊；不需要自行補 #標籤。');
 }catch(e){toast(e.message||'截圖辨識失敗，請框選名單或改用文字輸入。');}
 finally{await Promise.allSettled([worker?.terminate(),secondary?.terminate()]);ocrRunning=false;btn.disabled=false;$('#ocrLayout').disabled=false;$('#resetCrop').disabled=false;btn.textContent='重新辨識名字與等級';render();}
}
