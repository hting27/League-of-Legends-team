export const ROLES = ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT'];
export const ROLE_NAMES = { TOP: '上路', JUNGLE: '打野', MID: '中路', ADC: '下路', SUPPORT: '輔助' };
export const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
export const TIER_NAMES = ['鐵牌', '銅牌', '銀牌', '金牌', '白金', '翡翠', '鑽石', '大師', '宗師', '菁英'];
export function parseIds(text) {
  const out = [], seen = new Set();
  for (const line of text.normalize('NFKC').split(/[\n,，;；]+/)) {
    const m = line.trim().match(/^(.{1,40}?)\s*#\s*([\p{L}\p{N}]{2,8})$/u);
    if (!m) continue;
    const id = m[1].trim() + '#' + m[2], key = id.toLowerCase();
    if (!seen.has(key)) { out.push(id); seen.add(key); }
  }
  return out;
}
export function rankScore(rank) {
  if (!rank || rank.tier === 'UNRANKED') return null;
  const t = TIERS.indexOf(rank.tier);
  if (t < 0) return null;
  return t * 400 + (t < 7 ? (4 - Number(rank.division || 4)) * 100 : 0) + Number(rank.lp || 0);
}
export function bestRank(p) {
  const a = rankScore(p.solo), b = rankScore(p.flex);
  if (a === null && b === null) return null;
  return b !== null && (a === null || b > a) ? { rank: p.flex, queue: '彈性' } : { rank: p.solo, queue: '單雙' };
}
export function playerScore(p) {
  const best = bestRank(p);
  if (best) return rankScore(best.rank);
  // A confirmed unranked player has a fixed score; missing lookup data stays unknown.
  return [p.solo, p.flex].some(rank => rank?.tier === 'UNRANKED') ? 750 : null;
}
export function balance(players, { mode = 'rift', roleWeight = 300, neutral = 1200, strategy = 'balanced', random = Math.random } = {}) {
  const aram = mode === 'aram';
  if (aram ? players.length < 2 || players.length > 10 : players.length !== 10) {
    throw Error(aram ? '隨機單中需要 2～10 位玩家才能分組' : '需要剛好 10 位玩家才能分組');
  }
  const rated = players.map(playerScore).filter(v => v !== null);
  const fallback = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : neutral;
  const scores = players.map(p => playerScore(p) ?? fallback);
  if (aram) {
    const count = players.length, blueCount = Math.floor(count / 2), options = [];
    const team = indices => [...indices].sort((a, b) => scores[b] - scores[a]).map(i => ({ ...players[i], assigned: null, score: Math.round(scores[i]), estimated: playerScore(players[i]) === null }));
    function choose(start, selected) {
      if (selected.length === blueCount) {
        // Equal-size mirrored teams are the same option; odd-size teams have no such duplicate.
        if (count % 2 === 0 && !selected.includes(0)) return;
        const remaining = players.map((_, i) => i).filter(i => !selected.includes(i));
        const a = selected.reduce((sum, i) => sum + scores[i], 0), b = remaining.reduce((sum, i) => sum + scores[i], 0);
        options.push({ mode: 'aram', blue: team(selected), red: team(remaining), diff: Math.round(Math.abs(a - b)), blueScore: Math.round(a / selected.length), redScore: Math.round(b / remaining.length), cost: Math.abs(a - b), roleFit: null });
        return;
      }
      for (let i = start; i <= count - (blueCount - selected.length); i++) choose(i + 1, [...selected, i]);
    }
    choose(0, []);
    return options.sort((a, b) => a.cost - b.cost).slice(0, 10);
  }
  if (!aram && strategy === 'random') {
    const results = [], seen = new Set();
    for (let attempt = 0; attempt < 100 && results.length < 10; attempt++) {
      const indices = players.map((_, i) => i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      const key = indices.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const team = ids => ids.map((i, j) => ({ ...players[i], assigned: ROLES[j], score: Math.round(scores[i]), estimated: playerScore(players[i]) === null }));
      const blue = team(indices.slice(0, 5)), red = team(indices.slice(5));
      const a = indices.slice(0, 5).reduce((sum, i) => sum + scores[i], 0);
      const b = indices.slice(5).reduce((sum, i) => sum + scores[i], 0);
      const suitability = [...blue, ...red].reduce((sum, p) => {
        const values = Object.values(p.roles || {}), max = values.length ? Math.max(...values) : 0;
        return sum + (max ? (p.roles[p.assigned] || 0) / max : 1);
      }, 0);
      results.push({ mode: 'rift', strategy: 'random', blue, red, diff: Math.round(Math.abs(a - b)), blueScore: Math.round(a / 5), redScore: Math.round(b / 5), cost: null, roleFit: Math.round(suitability * 10) });
    }
    return results;
  }
  const assignments = new Map();
  function fit(indices) {
    if (aram) return { cost: 0, indices: [...indices].sort((a, b) => scores[b] - scores[a]) };
    const key = indices.join(',');
    if (assignments.has(key)) return assignments.get(key);
    let best = { cost: Infinity };
    function visit(left, assigned, cost) {
      const role = ROLES[assigned.length];
      if (!role) { if (cost < best.cost) best = { cost, indices: assigned }; return; }
      for (const i of left) {
        const shares = players[i].roles || {}, values = Object.values(shares);
        const max = values.length ? Math.max(...values) : 0;
        const loss = max ? 1 - (shares[role] || 0) / max : 0;
        visit(left.filter(x => x !== i), [...assigned, i], cost + loss);
      }
    }
    visit(indices, [], 0); assignments.set(key, best); return best;
  }
  const makeTeam = indices => indices.map((i, j) => ({ ...players[i], assigned: aram ? null : ROLES[j], score: Math.round(scores[i]), estimated: playerScore(players[i]) === null }));
  const results = [];
  for (let mask = 1; mask < 1024; mask += 2) {
    const a = [], b = [];
    for (let i = 0; i < 10; i++) ((mask >> i) & 1 ? a : b).push(i);
    if (a.length !== 5) continue;
    const fa = fit(a), fb = fit(b);
    const sa = a.reduce((s, i) => s + scores[i], 0), sb = b.reduce((s, i) => s + scores[i], 0), diff = Math.abs(sa - sb);
    results.push({ mode: aram ? 'aram' : 'rift', blue: makeTeam(fa.indices), red: makeTeam(fb.indices), diff: Math.round(diff), blueScore: Math.round(sa / 5), redScore: Math.round(sb / 5), cost: diff + (aram ? 0 : roleWeight * (fa.cost + fb.cost)), roleFit: aram ? null : Math.round((1 - (fa.cost + fb.cost) / 10) * 100) });
  }
  return results.sort((a, b) => a.cost - b.cost).slice(0, 10);
}

export function randomTeams(players,{mode='rift',random=Math.random}={}){
 const aram=mode==='aram';
 if(aram?players.length<2||players.length>10:players.length!==10)throw Error(aram?'隨機單中需要 2～10 位玩家才能分組':'召喚峽谷需要剛好 10 位玩家才能分組');
 const shuffled=players.map(p=>({id:p.id}));
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 const count=aram?Math.floor(shuffled.length/2):5;
 const team=ps=>ps.map((p,i)=>({...p,assigned:aram?null:ROLES[i]}));
 return {mode:aram?'aram':'rift',entertainment:true,strategy:'random',blue:team(shuffled.slice(0,count)),red:team(shuffled.slice(count))};
}
