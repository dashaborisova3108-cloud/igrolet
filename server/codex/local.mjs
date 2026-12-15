import {randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {join} from 'node:path';

const dir=new URL('../.local/',import.meta.url);
await mkdir(dir,{recursive:true});
async function secret(name) {
  const file=new URL(name,dir);
  try {await writeFile(file,randomBytes(24).toString('hex'),{flag:'wx',mode:0o600});}
  catch(e) {if(e.code!=='EEXIST') throw e;}
  return (await readFile(file,'utf8')).trim();
}
const workerKey=await secret('worker.key');
const createKey=await secret('create.key');
const port=process.env.PORT || '3001';
if (port!=='3001') throw Error('Local Vite proxy expects port 3001');
const url=new URL(process.env.IGROLET_WEB || 'http://127.0.0.1:4174/');
url.searchParams.set('v','project-director-20261216');
url.hash='invite='+createKey;
const filename='Игролёт — ссылка для телефона.txt';
const output=join(process.env.IGROLET_LINK_DIR || join(homedir(),'Downloads'),filename);
const run=(file,settings)=>spawn(process.execPath,[fileURLToPath(new URL(file,import.meta.url))],{
  stdio:'inherit',env:{...process.env,...settings,IGROLET_WORKER_KEY:workerKey}
});
const backend=run('../index.mjs',{GENERATION_MODE:'codex',IGROLET_CREATE_KEY:createKey});
let worker;
function stop(){if(worker?.exitCode===null) worker.kill();if(backend.exitCode===null) backend.kill()}
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
backend.once('exit',code=>{stop();process.exitCode=code??1});
try {
  const api='http://127.0.0.1:'+port;
  let online=false;
  for(let i=0;i<30 && !online;i++) {
    await new Promise(resolve=>setTimeout(resolve,200));
    if(backend.exitCode!==null) throw Error('Backend stopped');
    online=await fetch(api+'/api/health').then(r=>r.json()).then(r=>r.mode==='queue').catch(()=>false);
  }
  if(!online) throw Error('No Codex backend');
  worker=run('worker.mjs',{IGROLET_API:api});
  worker.once('exit',code=>{stop();process.exitCode=code??1});
  await writeFile(output,url.href+'\n',{mode:0o600});
  console.log('Личная ссылка для создания игр сохранена в',output);
} catch(e){stop();throw e}
