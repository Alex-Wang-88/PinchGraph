import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {extname} from 'node:path';
import './model.mjs';

const root=new URL('./public/',import.meta.url);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.task':'application/octet-stream','.json':'application/json'};
const files=new Map();
for(const name of await readdir(root,{recursive:true})){
  const path=name.replaceAll('\\','/');
  if(types[extname(path)])files.set('/'+path,new URL(path,root));
}
const server=createServer(async(req,res)=>{
  const path=req.url.split('?')[0];
  if(path==='/favicon.ico')return res.writeHead(204).end();
  const file=files.get(path==='/'?'/index.html':path);
  if(!file||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
  try {
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file.pathname)],'Cache-Control':'no-cache',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      'Permissions-Policy':'camera=(self), microphone=()','X-Content-Type-Options':'nosniff'});
    res.end(body);
  } catch {res.writeHead(500).end();}
});
server.listen(Number(process.env.PORT??4173),'127.0.0.1',()=>{
  console.log('PinchGraph → http://127.0.0.1:'+server.address().port);
});
