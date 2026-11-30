import test from 'node:test';import assert from 'node:assert/strict';import {balance,rankScore,parseIds,ROLES,playerScore,bestRank} from '../web/engine.mjs';import {parseOPGG} from '../lib/opgg.mjs';

test('ARAM uses every player for 2 through 10 people and finds the best total-rank split',()=>{
  for(let n=2;n<=10;n++){
    const ps=Array.from({length:n},(_,i)=>({id:String(i),solo:{tier:i%2?'EMERALD':'GOLD',division:4,lp:(i*37)%100}}));
    const options=balance(ps,{mode:'aram'}),best=options[0],scores=ps.map(playerScore),total=scores.reduce((a,b)=>a+b,0);
    let optimum=Infinity;
    for(let mask=0;mask<2**n;mask++){
      const members=scores.filter((_,i)=>mask&(1<<i));
      if(members.length===Math.floor(n/2))optimum=Math.min(optimum,Math.abs(total-2*members.reduce((a,b)=>a+b,0)));
    }
    assert.equal(best.diff,optimum);
    for(const r of options){
      assert.equal(r.blue.length,Math.floor(n/2));assert.equal(r.red.length,Math.ceil(n/2));
      assert.equal(new Set([...r.blue,...r.red].map(p=>p.id)).size,n);
      assert.ok([...r.blue,...r.red].every(p=>p.assigned===null));
      assert.equal(r.blueScore,Math.round(r.blue.reduce((s,p)=>s+p.score,0)/r.blue.length));
      assert.equal(r.redScore,Math.round(r.red.reduce((s,p)=>s+p.score,0)/r.red.length));
    }
    assert.equal(new Set(options.map(r=>r.blue.map(p=>p.id).sort().join(','))).size,options.length);
  }
  assert.equal(balance([{id:'a'},{id:'b'}],{mode:'aram'}).length,1);
  for(const n of [0,1,11])assert.throws(()=>balance(Array.from({length:n},(_,i)=>({id:String(i)})),{mode:'aram'}));
});

test('fully random assigns every player exactly once and ignores rank and lane preferences',()=>{
  const ps=Array.from({length:10},(_,i)=>({id:String(i),solo:{tier:'GOLD',division:4,lp:i*9},roles:{TOP:100}}));
  const original=JSON.stringify(ps);
  function seeded(){let seed=12345;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
  const options=balance(ps,{strategy:'random',random:seeded()});
  assert.equal(options.length,10);
  for(const option of options){
    assert.equal(option.strategy,'random');assert.equal(option.cost,null);
    assert.equal(option.blue.length,5);assert.equal(option.red.length,5);
    assert.deepEqual(option.blue.map(p=>p.assigned),ROLES);assert.deepEqual(option.red.map(p=>p.assigned),ROLES);
    assert.equal(new Set([...option.blue,...option.red].map(p=>p.id)).size,10);
  }
  const changed=balance(ps.map(p=>({...p,solo:{tier:'DIAMOND',division:1,lp:99},roles:{SUPPORT:100}})),{strategy:'random',random:seeded()});
  assert.deepEqual(options.map(o=>[...o.blue,...o.red].map(p=>p.id)),changed.map(o=>[...o.blue,...o.red].map(p=>p.id)));
  assert.equal(JSON.stringify(ps),original);
  const constant=balance(ps,{strategy:'random',random:()=>0});
  assert.ok(constant.length>0);assert.equal(constant[0].blue.some(p=>p.id==='0'),false);
  const aram=balance(ps,{mode:'aram',strategy:'random'});
  assert.ok(aram.every(o=>[...o.blue,...o.red].every(p=>p.assigned===null)));
});

test('each player uses their higher solo or flex rank, including LP and unknown queues',()=>{
  const solo={tier:'GOLD',division:1,lp:99}, flex={tier:'EMERALD',division:4,lp:12};
  assert.equal(playerScore({solo,flex}),rankScore(flex));
  assert.equal(bestRank({solo,flex}).queue,'彈性');
  assert.equal(bestRank({solo:flex,flex:solo}).queue,'單雙');
  assert.equal(bestRank({solo:{...solo,lp:1},flex:solo}).rank.lp,99);
  assert.equal(playerScore({solo:{tier:'UNRANKED'},flex}),rankScore(flex));
  assert.equal(playerScore({}),null);
});

test('ARAM finds the minimum rank gap without assigning or considering any roles',()=>{
  const ps=Array.from({length:10},(_,i)=>({id:String(i),solo:{tier:'GOLD',division:4,lp:[3,9,17,31,42,56,68,71,83,98][i]},roles:{[ROLES[i%5]]:100}}));
  const result=balance(ps,{mode:'aram',roleWeight:999999})[0];
  const numbers=ps.map(playerScore),total=numbers.reduce((a,b)=>a+b,0);
  let minimum=Infinity;
  function select(start,n,sum){if(!n){minimum=Math.min(minimum,Math.abs(total-2*sum));return;}for(let i=start;i<=10-n;i++)select(i+1,n-1,sum+numbers[i]);}
  select(0,5,0);
  assert.equal(result.diff,minimum);assert.equal(result.roleFit,null);
  assert.equal(result.blue.length,5);assert.equal(result.red.length,5);
  assert.ok([...result.blue,...result.red].every(p=>p.assigned===null));
  const changed=balance(ps.map(p=>({...p,roles:{TOP:100}})),{mode:'aram'})[0];
  assert.deepEqual(result.blue.map(p=>p.id),changed.blue.map(p=>p.id));
  assert.equal(new Set([...result.blue,...result.red].map(p=>p.id)).size,10);
});
test('IDs preserve spaces, normalize fullwidth, deduplicate and reject missing tags',()=>assert.deepEqual(parseIds('Hide on bush#KR1\n測試＃TW2\nHide on bush#KR1\n錯誤'),['Hide on bush#KR1','測試#TW2']));
test('rank conversion respects tiers, divisions and master LP',()=>{assert.equal(rankScore({tier:'GOLD',division:1,lp:50}),1550);assert.equal(rankScore({tier:'MASTER',lp:381}),3181);assert.equal(rankScore({tier:'UNRANKED'}),null);});
test('exhaustive split keeps ten unique players, five distinct roles and zero gap when possible',()=>{const ps=Array.from({length:10},(_,i)=>({id:String(i),solo:{tier:'GOLD',division:4,lp:0},roles:{[ROLES[i%5]]:100}}));const r=balance(ps)[0];assert.equal(r.diff,0);assert.equal(r.roleFit,100);assert.equal(new Set([...r.blue,...r.red].map(p=>p.id)).size,10);assert.deepEqual(r.blue.map(p=>p.assigned),ROLES);assert.throws(()=>balance(ps.slice(1)));});
test('unknown ranks are neutral estimates, never fabricated ranks',()=>{const r=balance(Array.from({length:10},(_,i)=>({id:String(i)})))[0];assert.ok(r.blue.every(p=>p.estimated));assert.equal(r.diff,0);});
test('parser separates current rank from peak and historical tiers',()=>{const html='<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Person',name:'Demo#TW2'}]})+'</script><div>Ranked Solo/Duo Master 381 LP Challenger 2,259 LP Top tier Ranked Solo/Duo Season Tier LP S2025 Master 285 Ranked Flex Emerald 2 49 LP Ranked 5s Unranked</div>';const r=parseOPGG(html,'Demo#TW2');assert.equal(r.solo.tier,'MASTER');assert.equal(r.solo.lp,381);assert.equal(r.flex.tier,'EMERALD');assert.equal(r.flex.division,2);assert.throws(()=>parseOPGG(html,'wrong#TW2'));assert.equal(r.warning.length>0,true);});


test('confirmed unranked players use 750 in every ranked grouping mode while valid ranks still take precedence',()=>{
 const unranked={tier:'UNRANKED',division:4,lp:0};
 assert.equal(playerScore({solo:unranked,flex:unranked}),750);
 assert.equal(playerScore({solo:unranked}),750);
 assert.equal(playerScore({flex:unranked}),750);
 assert.equal(playerScore({solo:unranked,flex:{tier:'IRON',division:4,lp:0}}),0);
 assert.equal(playerScore({solo:{tier:'GOLD',division:4,lp:0},flex:unranked}),1200);
 assert.equal(playerScore({solo:null,flex:null}),null);
 const mixed=[{id:'Unranked',solo:unranked,flex:unranked},{id:'Gold',solo:{tier:'GOLD',division:4,lp:0}}];
 const aram=balance(mixed,{mode:'aram'})[0];
 assert.equal(aram.diff,450);
 assert.equal(aram.blueScore+aram.redScore,1950);
 const ten=Array.from({length:10},(_,i)=>i<2?{id:String(i),solo:unranked,flex:unranked}:{id:String(i),solo:{tier:'GOLD',division:4,lp:0}});
 for(const options of [{},{mode:'aram'},{strategy:'random',random:()=>0}]){
  for(const result of balance(ten,options)){
   const players=[...result.blue,...result.red];
   assert.equal(players.reduce((sum,p)=>sum+p.score,0),11100);
   for(const player of players.filter(p=>Number(p.id)<2)){
    assert.equal(player.score,750);assert.equal(player.estimated,false);assert.equal(player.solo.tier,'UNRANKED');
   }
  }
 }
});
