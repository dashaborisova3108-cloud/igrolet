// One foreground process for a local, trusted Wi-Fi demo. No autorun or firewall changes.
import {networkInterfaces,homedir} from 'node:os';
import {join} from 'node:path';
import {readdirSync,statSync,existsSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {preview} from '../../web/node_modules/vite/dist/node/index.js';

const root=fileURLToPath(new URL('../../web/',import.meta.url));
const lan=Object.values(networkInterfaces()).flat().filter(a=>a.family==='IPv4' && !a.internal);
const address=process.env.IGROLET_HOST || lan.find(a=>a.address.startsWith('192.168.') && !a.address.startsWith('192.168.56.'))?.address || '127.0.0.1';
if(!existsSync(join(root,'dist/index.html'))) throw Error('Run npm --prefix web run build first');
if(!process.env.IGROLET_CODEX && process.platform==='win32' && spawnSync('codex',['--version']).status!==0) {
  const bin=join(process.env.LOCALAPPDATA || join(homedir(),'AppData','Local'),'OpenAI','Codex','bin');
  if(existsSync(bin)) {
    const paths=readdirSync(bin).map(d=>join(bin,d,'codex.exe')).filter(p=>existsSync(p));
    paths.sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs);
    if(paths.length) process.env.IGROLET_CODEX=paths[0];
  }
}
if(spawnSync(process.env.IGROLET_CODEX || 'codex',['login','status'],{stdio:'inherit'}).status!==0)
  throw Error('Sign in to Codex first');
const webPort = Number(process.env.IGROLET_WEB_PORT || 4174);
const apiPort = Number(process.env.PORT || 3001);
const base = 'http://' + address + ':' + webPort + '/';
process.env.IGROLET_WEB=base;
const check=async url=>fetch(url,{signal:AbortSignal.timeout(2000)}).catch(()=>null);
const existing=await check(base);
let web;
if(!existing) {
  const proxy = {
    '/api': {
      target:'http://127.0.0.1:'+apiPort,
      changeOrigin:true,
      headers:{Origin:'http://localhost:5173'},
      configure(proxyServer) {
        proxyServer.on('proxyReq',(out,req)=>{
          // Only the browser running on the host PC can create without a phone invite.
          const ip=req.socket.remoteAddress?.replace(/^::ffff:/,'');
          if(ip!==address || req.headers.host!==new URL(base).host ||
             req.headers.origin!==new URL(base).origin || req.method!=='POST' ||
             req.url!=='/api/yoda-routes') return;
          const file=new URL('../.local/create.key',import.meta.url);
          if(existsSync(file)) out.setHeader('X-Igrolet-Create',readFileSync(file,'utf8').trim());
        });
      }
    }
  };
  web=await preview({root,preview:{host:address,port:webPort,strictPort:true,proxy}});
} else if(!(await existing.text()).includes('Игролёт — мастерская игр')) {
  throw Error('Web port is already occupied: '+webPort);
}
const api=await check('http://127.0.0.1:'+apiPort+'/api/health');
if(api) {
  const yodaRoutes=(await api.json()).yodaRoutes;
  if(yodaRoutes!==true) {await web?.close();throw Error('API port is already occupied: '+apiPort);}
  console.log('Сервер уже работает. Используй личную ссылку из Загрузок.');
} else {
  try {await import('./local.mjs');}
  catch (error) {await web?.close();throw error}
}
