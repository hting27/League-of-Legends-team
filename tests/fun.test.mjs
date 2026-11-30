import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomTeams,ROLES} from '../web/engine.mjs';

test('entertainment uses all players, assigns five lanes only in Rift, and never reads rank data',()=>{
 const players=Array.from({length:10},(_,i)=>({id:'玩家'+i,get solo(){throw Error('Rank must not be read');},get roles(){throw Error('Role share must not be read');}}));
 const r=randomTeams(players,{mode:'rift',random:()=>0});
 assert.deepEqual(r.blue.map(p=>p.assigned),ROLES);assert.deepEqual(r.red.map(p=>p.assigned),ROLES);
 assert.equal(new Set([...r.blue,...r.red].map(p=>p.id)).size,10);
 assert.equal(r.blue.length,5);assert.equal(r.red.length,5);
 assert.ok([...r.blue,...r.red].every(p=>!('score' in p)&&!('solo' in p)));
 for(let n=2;n<=10;n++){
  const result=randomTeams(players.slice(0,n),{mode:'aram',random:()=>.5});
  assert.equal(result.blue.length,Math.floor(n/2));assert.equal(result.red.length,Math.ceil(n/2));
  assert.equal(new Set([...result.blue,...result.red].map(p=>p.id)).size,n);
  assert.ok([...result.blue,...result.red].every(p=>p.assigned===null));
 }
 assert.throws(()=>randomTeams(players.slice(1),{mode:'rift'}));
 assert.throws(()=>randomTeams(players.slice(0,1),{mode:'aram'}));
});

function makeUI(storage=new Map()){
 const elements=new Map(),requests=[],copies=[];
 function get(selector){if(!elements.has(selector)){const span={textContent:''};elements.set(selector,{value:selector==='#region'?'tw':selector==='#roleWeight'?'300':selector==='#funGame'?'rift':'',hidden:false,disabled:false,innerHTML:'',textContent:'',options:[{value:'tw'}],classList:{toggle(){}},setAttribute(){},querySelector(){return span;},scrollIntoView(){},addEventListener(){},firstChild:{textContent:''}});}return elements.get(selector);}
 const context=vm.createContext({document:{querySelector:get,querySelectorAll:()=>[],body:{dataset:{}},addEventListener(){}},window:{RIFT_CONFIG:{apiBaseUrl:''}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},navigator:{clipboard:{writeText:async text=>copies.push(text)}},fetch:async url=>{requests.push(url);throw Error('Entertainment must not fetch');},setTimeout:()=>1,clearTimeout(){},console});
 const source=['engine.mjs','lobby.mjs','app.js'].map(name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8').replaceAll('export ','')).join('\n');
 vm.runInContext(source,context);
 return {get,context,requests,copies,storage,run:s=>vm.runInContext(s,context)};
}

test('entertainment UI accepts bare names and room messages with zero API requests',async()=>{
 const ui=makeUI();ui.run("setMode('fun')");ui.get('#funGame').value='aram';ui.get('#funGame').onchange();
 ui.get('#ids').value='小明\n朋友#TAG 進入組隊房間\n離開的人#TAG進入組隊房間\n離開的人#TAG離開組隊房間\n599 第三個人';
 await ui.get('#importBtn').onclick();
 assert.equal(ui.requests.length,0);assert.equal(ui.get('#resolutionPanel').hidden,true);
 const result=ui.run('results[0]');assert.equal(result.blue.length+result.red.length,3);
 const rendered=ui.get('#bluePlayers').innerHTML+ui.get('#redPlayers').innerHTML;
 assert.ok(rendered.includes('小明')&&rendered.includes('朋友')&&rendered.includes('第三個人'));
 assert.ok(!rendered.includes('離開的人')&&!rendered.includes('undefined')&&!rendered.includes('LP')&&!rendered.includes('分數暫估'));
 assert.equal(ui.get('#serviceNotice').hidden,true);
 await ui.get('#copyBtn').onclick();assert.ok(ui.copies[0].includes('娛樂模式')&&!ui.copies[0].includes('平均')&&!ui.copies[0].includes('取高'));
 ui.get('#alternativeBtn').onclick();assert.equal(ui.requests.length,0);
 const reloaded=makeUI(ui.storage);assert.equal(reloaded.run('mode'),'fun');assert.equal(reloaded.run('funGame'),'aram');assert.equal(reloaded.run('players.length'),3);
});

test('ranked player data survives switching through entertainment mode',async()=>{
 const storage=new Map([['rift-balance-v1',JSON.stringify({mode:'rift',region:'tw',players:[{id:'原玩家#TW2',solo:{tier:'GOLD',division:1,lp:50}}]})]]);
 const ui=makeUI(storage);ui.run("setMode('fun')");ui.get('#funGame').value='aram';ui.get('#funGame').onchange();
 ui.get('#ids').value='甲\n乙';await ui.get('#importBtn').onclick();ui.run("setMode('rift')");
 assert.equal(ui.run('players[0].id'),'原玩家#TW2');assert.equal(ui.run('players[0].solo.lp'),50);assert.equal(ui.requests.length,0);
});
