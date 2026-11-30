import {createServer} from 'node:http';
import worker from '../dist/server/index.js';
const server=createServer(async(req,res)=>{try{const r=await worker.fetch(new Request('http://localhost:4318'+req.url,{method:req.method}),{},{});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end('Preview error');}});server.listen(4318,'127.0.0.1',()=>console.log('Local: http://localhost:4318'));

