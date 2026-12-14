// Read-only Wi-Fi preview for one selected Director project. No generation or dev server.
import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {serveStudio} from '../server/studio/package.mjs';

const port=process.argv[4]==='4175'?4175:4174;
const [host,id]=process.argv.slice(2);
if(!/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)||!/^[a-f0-9]{64}$/.test(id))throw Error('Use node web/preview-studio.mjs <LAN IPv4> <game id>');
const dist=fileURLToPath(new URL('./dist/',import.meta.url));
const types={xml:'application/xml',js:'text/javascript',css:'text/css',html:'text/html',wasm:'application/wasm',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2',webp:'image/webp',jpg:'image/jpeg',webmanifest:'application/manifest+json',mp3:'audio/mpeg',ogg:'audio/ogg'};
createServer((req,res)=>{
 if(req.method!=='GET')return res.writeHead(405).end();
 const path=req.url.split('?')[0];
 if(/^\/api\/studio\/(?:[a-f0-9]{64}\.jpg|[a-zA-Z0-9_]+\.(?:glb|jpg))$/.test(path)||path==='/api/studio/'+id+'.json'||path==='/api/studio/'+id+'.zip')return serveStudio(req,res);
 const file=path==='/'?'index.html':path.slice(1);
 const ext=file.split('.').pop();
 if(!Object.hasOwn(types,ext)||!/^([a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/i.test(file))return res.writeHead(404).end();
 const full=join(dist,file);
 if(!statSync(full,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':types[ext],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
 createReadStream(full).on('error',()=>res.destroy()).pipe(res);
}).listen(port,host,()=>console.log('http://'+host+':'+port+'/?studio='+id));
