// Isolated review instance. Keeps the existing local workshop and its database intact.
import {networkInterfaces,homedir} from 'node:os';
import {join} from 'node:path';
import {existsSync,readdirSync,statSync} from 'node:fs';
import {mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {preview} from '../../web/node_modules/vite/dist/node/index.js';

const root=fileURLToPath(new URL('../../web/',import.meta.url));
const address=process.env.IGROLET_HOST || Object.values(networkInterfaces()).flat()
  .find(a=>a.family==='IPv4' && !a.internal && a.address.startsWith('192.168.') && !a.address.startsWith('192.168.56.'))?.address || '127.0.0.1';
const webPort=Number(process.env.IGROLET_REVIEW_PORT || 4175);
const apiPort=Number(process.env.IGROLET_REVIEW_API_PORT || 3002);
const base='http://'+address+':'+webPort+'/';
const api='http://127.0.0.1:'+apiPort;
await access(join(root,'dist/index.html'));
const dir=new URL('../.local/',import.meta.url);
await mkdir(dir,{recursive:true});
const workerKey=(await readFile(new URL('worker.key',dir),'utf8')).trim();
const createKey=(await readFile(new URL('create.key',dir),'utf8')).trim();
if(!process.env.IGROLET_CODEX && process.platform==='win32' && spawnSync('codex',['--version']).status!==0) {
  const bin=join(process.env.LOCALAPPDATA || join(homedir(),'AppData','Local'),'OpenAI','Codex','bin');
  if(existsSync(bin)) {
    const files=readdirSync(bin).map(d=>join(bin,d,'codex.exe')).filter(p=>existsSync(p));
    files.sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs);
    if(files.length) process.env.IGROLET_CODEX=files[0];
  }
}
if(spawnSync(process.env.IGROLET_CODEX || 'codex',['login','status'],{stdio:'inherit'}).status!==0)
  throw Error('Sign in to Codex first');
if(await fetch(api+'/api/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null))
  throw Error('API port is already occupied');
const publicOrigin=process.env.IGROLET_PUBLIC_ORIGIN;
if(publicOrigin && (!/^https:\/\/[a-z0-9-]+\.ngrok-free\.dev$/.test(publicOrigin)))throw Error('Unexpected public origin');
const proxy={'/api':{target:api,changeOrigin:true,headers:{Origin:'http://localhost:5173'},
  configure(server){server.on('proxyReq',(out,req)=>{
    const ip=req.socket.remoteAddress?.replace(/^::ffff:/,'');
    const publicRequest=publicOrigin && req.headers.origin===publicOrigin &&
      req.headers['x-forwarded-proto']==='https';
    if(ip===address && req.headers.host===new URL(base).host && (req.headers.origin===new URL(base).origin || publicRequest) &&
       req.method==='POST' && req.url==='/api/games/generate') out.setHeader('X-Igrolet-Create',createKey);
  })}
}};
const web=await preview({root,preview:{host:address,port:webPort,strictPort:true,proxy,
  allowedHosts:process.env.IGROLET_PUBLIC_HOST?[process.env.IGROLET_PUBLIC_HOST]:[]}});
const env={...process.env,PORT:String(apiPort),IGROLET_COVERS:process.env.IGROLET_COVERS??'1',GENERATION_MODE:'codex',IGROLET_API:api,
  IGROLET_DB:fileURLToPath(new URL('genre-review-'+webPort+'.sqlite',dir)),
  IGROLET_WORKER_KEY:workerKey,IGROLET_CREATE_KEY:createKey};
const run=file=>spawn(process.execPath,[fileURLToPath(new URL(file,import.meta.url))],{env,stdio:'inherit',windowsHide:true});
const backend=run('../index.mjs');
let worker,stopping=false;
function stop(){if(stopping)return;stopping=true;worker?.kill();backend.kill();void web.close();}
process.once('SIGINT',stop);process.once('SIGTERM',stop);
backend.once('exit',()=>{if(!stopping){stop();process.exitCode=1;}});
try {
  let ready=false;
  for(let i=0;i<50&&!ready;i++){
    await new Promise(r=>setTimeout(r,200));
    if(backend.exitCode!==null) throw Error('Backend stopped');
    ready=await fetch(api+'/api/health').then(r=>r.json()).then(j=>j.mode==='queue').catch(()=>false);
  }
  if(!ready) throw Error('Backend did not start');
  worker=run('worker.mjs');
  worker.once('exit',()=>{if(!stopping){stop();process.exitCode=1;}});
  const link=new URL(publicOrigin||base);link.searchParams.set('v','story-6');
  if(!publicOrigin)link.hash='invite='+createKey;
  const output=join(process.env.IGROLET_LINK_DIR || join(homedir(),'Downloads'),'Игролёт — ссылка для телефона.txt');
  await writeFile(output,link.href+'\n',{mode:0o600});
  console.log('Тестовый Игролёт:',base+'?v=story-6');
  console.log('Личная ссылка для телефона сохранена:',output);
} catch(e){stop();throw e;}
