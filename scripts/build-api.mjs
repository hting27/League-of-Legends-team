import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
// The public API does not need to bundle the website or decorative images.
const source=readFileSync('worker/index.js','utf8').replace(/import \{[^}]+\} from [^;]+;/,'');
const parser=readFileSync('lib/opgg.mjs','utf8').replaceAll('export ','');
const status='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>自動分組查詢服務</title><p>自動分組查詢服務已啟動。</p></html>';
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',source+'\nconst PORO_ASSETS={};\nconst HTML='+JSON.stringify(status)+';\n'+parser);
console.log('Built API-only Worker.');
