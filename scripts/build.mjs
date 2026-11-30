import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
let html=readFileSync('web/index.html','utf8').replace('/* STYLES */',readFileSync('web/style.css','utf8')).replace('// ENGINE',(readFileSync('web/engine.mjs','utf8')+'\n'+readFileSync('web/lobby.mjs','utf8')).replaceAll('export ','' )).replace('// APP',readFileSync('web/app.js','utf8')+'\n'+readFileSync('web/screenshot.js','utf8'));
const poros=Object.fromEntries(['poro.png','poro-snow.png','poro-snack.png','poro-friends.png'].map(name=>['/'+name,readFileSync('web/assets/'+name).toString('base64')]));
const worker=readFileSync('worker/index.js','utf8').replace(/import \{[^}]+\} from [^;]+;/,'')+'\nconst PORO_ASSETS='+JSON.stringify(poros)+';\nconst HTML='+JSON.stringify(html)+';\n'+readFileSync('lib/opgg.mjs','utf8').replaceAll('export ','');
mkdirSync('dist/server',{recursive:true});writeFileSync('dist/server/index.js',worker);console.log('Built Worker and embedded website.');
