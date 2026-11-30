import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
let html=readFileSync('web/index.html','utf8')
 .replace('/* STYLES */',readFileSync('web/style.css','utf8'))
 .replace('// ENGINE',(readFileSync('web/engine.mjs','utf8')+'\n'+readFileSync('web/lobby.mjs','utf8')).replaceAll('export ',''))
 .replace('// APP',readFileSync('web/app.js','utf8')+'\n'+readFileSync('web/screenshot.js','utf8'))
 .replaceAll('"/poro','"./assets/poro').replaceAll("'/poro","'./assets/poro")
 .replace('href="/"','href="./"')
 .replace('<script type="module">','<script src="./config.js"></script><script type="module">');
writeFileSync('index.html',html);
mkdirSync('assets',{recursive:true});
for(const name of ['poro.png','poro-snow.png','poro-snack.png','SOURCES.md'])copyFileSync('web/assets/'+name,'assets/'+name);
console.log('Generated root index.html and relative assets for GitHub Pages.');
