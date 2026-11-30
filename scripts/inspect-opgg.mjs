const r = await fetch('https://op.gg/lol/summoners/kr/Hide%20on%20bush-KR1');
const t = await r.text();
const scripts = [...t.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
console.log('JSONLD', scripts.filter(x=>x.startsWith('{')).join('\n').slice(0,12000));
const text=t.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
console.log('TEXT',text.slice(-14000));
console.log('DATA',scripts.slice(-12).join('\n').slice(-16000));
