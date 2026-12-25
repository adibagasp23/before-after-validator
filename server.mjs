import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const types={'.html':'text/html','.js':'text/javascript'};
http.createServer((req,res)=>{let p=req.url==='/'?'src/index.html':req.url.slice(1);
 if(!p.startsWith('src/')&&!p.startsWith('examples/'))p='src/'+p;
 fs.readFile(p,(e,d)=>{if(e){res.writeHead(404);return res.end('404');}
 res.writeHead(200,{'content-type':types[path.extname(p)]||'text/plain'});res.end(d);});}).listen(1420,()=>console.log('http://localhost:1420'));
