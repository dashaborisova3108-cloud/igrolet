import {mkdir, writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {runCodex} from './run.mjs';
import {digest} from './assemble.mjs';
import {assembleAny} from './director.mjs';
import {assembleRoute, collectRoute, routeFromIdea, yodaRouteTheme} from './space-route.mjs';

export function client(base,key) {
  const url=new URL(base);
  if(!['https:','http:'].includes(url.protocol) || (url.protocol==='http:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)))
    throw Error('Use HTTPS for remote jobs');
  if(!key || key.length<32) throw Error('Missing IGROLET_WORKER_KEY');
  return async (op,data={})=>{
    const r=await fetch(new URL('/api/worker/'+op,url),{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(data)
    });
    if(!r.ok) throw Object.assign(Error('Worker HTTP '+r.status),{status:r.status});
    return r.json();
  };
}

export async function workOnce(post, generate=runCodex, storage=new URL('../.local/games/',import.meta.url)) {
  const {job}=await post('claim');
  if(!job) return false;
  if(!/^[a-f0-9-]{36}$/.test(job.id) || !/^[a-f0-9-]{36}$/.test(job.lease) ||
     typeof job.idea!=='string' || job.idea.length>2000) throw Error('Malformed job');
  const notify=async(op,data={})=>post(job.id+'/'+op,{lease:job.lease,...data});
  const stop=new AbortController();
  const signal=AbortSignal.any([stop.signal,AbortSignal.timeout(300000)]);
  let lastBeat=Date.now();
  const timer=setInterval(async()=>{
    try {await notify('heartbeat'); lastBeat=Date.now()}
    catch(e){if(e.status===409 || Date.now()-lastBeat>45000) stop.abort()}
  },15000);
  try {
    console.log('Генерация',job.id,'попытка',job.attempt);
    const isRoute = job.themeId === yodaRouteTheme;
    const routeSignal = isRoute ? AbortSignal.any([signal, AbortSignal.timeout(40_000)]) : signal;
    const result = await generate(job,routeSignal).catch(error=>{
      if (!isRoute) throw error;
      signal.throwIfAborted();
      return {plan:routeFromIdea(job.idea),thread:null};
    });
    signal.throwIfAborted();
    const plan = isRoute && !result.plan.illustrated ? await collectRoute(result.plan, signal) : result.plan;
    const game = isRoute ? assembleRoute(plan) : assembleAny(plan);
    const sha256=digest(game);
    const dir=new URL(job.id+'/'+job.lease+'/',storage);
    await mkdir(dir,{recursive:true});
    if(plan.format==='project-v1') {
      const source=new URL('project/',dir);
      await mkdir(source,{recursive:true});
      for(const [name,content] of Object.entries(plan.files))
        await writeFile(new URL(name,source),content,{flag:'wx'});
    }
    const assets={
      model:plan.heroAsset??null,
      texture:plan.textureId??null,
      assetSearchQueries:result.design?.assetQueries??[],
      world:plan.world??result.design?.world??null
    };
    for(const [name,value] of Object.entries({
      'blueprint.json':result.design??null,
      'implementation.json':plan,
      'asset-manifest.json':assets,
      'game.json':game,
      'session.json':{threads:result.threads??[result.thread].filter(Boolean),sha256}
    }))
      await writeFile(new URL(name,dir),JSON.stringify(value),{flag:'wx'});
    for(let i=0;;i++) {
      signal.throwIfAborted();
      try {
        const receipt=await notify('complete',{plan,sha256});
        if(receipt.ok!==true) throw Error('Missing receipt');
        console.log('Сервер подтвердил игру',job.id);
        return true;
      } catch(e) {
        if(i>=3 || e.status<500) throw e;
        await delay(1000*2**i);
      }
    }
  } catch(e) {
    console.error('Задание не принято',job.id,e.name==='SyntaxError'?'Некорректный JSON':e.message.slice(0,120));
    const reason = e.message === 'NO_LICENSED_BACKGROUNDS' ? e.message : undefined;
    await notify('fail', { reason }).catch(()=>{}); // If offline the server will reclaim the lease.
    return false;
  } finally {clearInterval(timer)}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const post=client(process.env.IGROLET_API || 'http://127.0.0.1:3001',process.env.IGROLET_WORKER_KEY);
  console.log('Игролёт: ожидаю задания. Модель',process.env.IGROLET_MODEL || 'gpt-6.2-sol');
  let backoff=2000;
  do {
    try {
      const completed=await workOnce(post);
      backoff=2000;
      if(process.argv.includes('--once')) {if(!completed) process.exitCode=1;break}
      if(!completed) await delay(backoff);
    } catch(e) {
      console.error('Нет связи с очередью:',e.message);
      if(process.argv.includes('--once')) {process.exitCode=1; break}
      await delay(backoff);
      backoff=Math.min(30000,backoff*2);
    }
  } while(true);
}
