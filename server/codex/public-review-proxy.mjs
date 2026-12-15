// Public ngrok edge for the active local review backend. The create token stays
// on this PC and is injected server-side only for game-creation POST requests.
import {networkInterfaces,homedir} from 'node:os';
import {join} from 'node:path';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {preview} from '../../web/node_modules/vite/dist/node/index.js';
import {reviewCatalog} from './review-catalog.mjs';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const root=fileURLToPath(new URL('../../web/',import.meta.url));
const address=process.env.IGROLET_HOST||Object.values(networkInterfaces()).flat()
  .find(a=>a.family==='IPv4'&&!a.internal&&a.address.startsWith('192.168.')&&!a.address.startsWith('192.168.56.'))?.address||'127.0.0.1';
const port=Number(process.env.IGROLET_PUBLIC_PROXY_PORT||4177);
const api='http://127.0.0.1:'+Number(process.env.IGROLET_REVIEW_API_PORT||3003);
const publicOrigin=process.env.IGROLET_PUBLIC_ORIGIN;
if(!publicOrigin||!/^https:\/\/[a-z0-9-]+\.ngrok-free\.dev$/.test(publicOrigin))
  throw Error('Set IGROLET_PUBLIC_ORIGIN to the active ngrok HTTPS origin');
const publicHost=new URL(publicOrigin).host;
const keyFile=new URL('../.local/create.key',import.meta.url);
const createKey=readFileSync(keyFile,'utf8').trim();
if(!/^[a-f0-9]{48}$/.test(createKey))throw Error('Invalid local create key');
const health=await fetch(api+'/api/health',{signal:AbortSignal.timeout(2000)}).catch(()=>null);
if(!health?.ok)throw Error('Review API is not reachable at '+api);
const web=await preview({root,plugins:[reviewCatalog({api, publicOrigin, createKey})],
  preview:{host:address,port,strictPort:true,allowedHosts:[publicHost],proxy:{
  '/api':{target:api,changeOrigin:true,headers:{Origin:'http://localhost:5173'}}
}}});
console.log(`Публичный прокси: ${publicOrigin} -> ${address}:${port} -> ${api}`);
console.log('Ctrl+C останавливает только прокси; сервер и обработчик остаются запущены.');
process.once('SIGINT',()=>void web.close());
process.once('SIGTERM',()=>void web.close());
