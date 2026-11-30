import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlayerEntries,chooseCandidate,cleanLobbyName,locateLobby} from '../web/lobby.mjs';
import {parseOPGGSearch} from '../lib/opgg.mjs';

test('lobby input accepts name and level without fabricating a tagline',()=>{
 assert.deepEqual(parsePlayerEntries('412 測試名字\nMixed Name\n完整＃TW2\n412 測試名字'),[
  {name:'測試名字',level:412,id:null},{name:'Mixed Name',level:null,id:null},{name:'完整',level:null,id:'完整#TW2'}
 ]);
 assert.throws(()=>parsePlayerEntries('名字#'));
 assert.equal(cleanLobbyName('羊 角 上 掛 著 35 本 書'),'羊角上掛著35本書');
 assert.equal(cleanLobbyName('Tzu 布 丁'),'Tzu 布丁');
});
test('unique same-name same-level wins; equal-level duplicates require a choice',()=>{
 const candidates=[{id:'同名#AA',name:'同名',level:412},{id:'同名#BB',name:'同名',level:500},{id:'其他#CC',name:'其他',level:412}];
 assert.equal(chooseCandidate(candidates,'同名',412).selected,'同名#AA');
 assert.equal(chooseCandidate([...candidates,{id:'同名#DD',name:'同名',level:412}],'同名',412).selected,null);
 assert.equal(chooseCandidate(candidates,'同名',400).selected,null);
 assert.equal(chooseCandidate([{id:'Same Name#TAG',name:'Same Name',level:610}],'Same Name',599).selected,'Same Name#TAG');
 assert.equal(chooseCandidate(candidates,'其他名字',412).selected,null);
 assert.equal(chooseCandidate(candidates,['辨識錯字','同名'],412).selected,'同名#AA');
 assert.equal(chooseCandidate(candidates,'同名',412,{complete:false}).selected,null);
});
test('search parser reads full identities and levels, decodes names and keeps region boundaries',()=>{
 const card=(region,id,level)=>'<a href="/lol/summoners/'+region+'/some-TAG"><img alt="'+id+'"/><div class="level">'+level+'</div></a>';
 const result=parseOPGGSearch('There are a total of <strong>2</strong> search results.'+card('tw','A&amp;B#TAG',599)+card('tw','A&amp;B#ALT',610)+card('kr','A&amp;B#KR1',599),'tw');
 assert.equal(result.total,2);assert.deepEqual(result.candidates.map(c=>[c.id,c.level]),[['A&B#TAG',599],['A&B#ALT',610]]);
 assert.deepEqual(parseOPGGSearch('There are a total of <strong>0</strong> search results.','tw'),{candidates:[],total:0});
 assert.throws(()=>parseOPGGSearch('<html>blocked</html>','tw'));
});
test('lobby detector recovers missing separators and excludes unrelated screen margins',()=>{
 const width=600,height=260,pixels=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<pixels.length;i+=4){pixels[i]=12;pixels[i+1]=20;pixels[i+2]=14;pixels[i+3]=255;}
 for(const y of [75,115,195,235])for(let x=40;x<560;x++){const i=(y*width+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=55;}
 const layout=locateLobby(pixels,width,height);assert.ok(layout);assert.equal(layout.x,40);assert.equal(layout.step,40);assert.equal(layout.first,55);
 assert.equal(locateLobby(new Uint8ClampedArray(100*100*4),100,100),null);
});

test('room messages extract full IDs and track departures and rejoins',()=>{
 assert.deepEqual(parsePlayerEntries('pudding ww#6027 進入組隊房間'),[{name:'pudding ww',id:'pudding ww#6027',level:null}]);
 assert.deepEqual(parsePlayerEntries('pudding ww#6027離開組隊房間'),[]);
 assert.deepEqual(parsePlayerEntries('pudding ww#6027 進入組隊房間\n其他#TW2 進入組隊房間\npudding ww#6027離開組隊房間'),[{name:'其他',id:'其他#TW2',level:null}]);
 assert.equal(parsePlayerEntries('pudding ww#6027離開組隊房間\npudding ww#6027進入組隊房間。')[0].id,'pudding ww#6027');
 assert.equal(parsePlayerEntries('玩家＃TW2 進入組隊房間\n玩家#tw2離開組隊房間').length,0);
});
