import test from 'node:test';
import assert from 'node:assert/strict';
import {lab} from '../lab.mjs';
import {once} from 'node:events';
import {verify} from './probe.mjs';
test('A repeated request designs a new game, polling a job never regenerates it',async t=>{
 let count=0;
 const api=lab({moderate:async()=>{},design:async()=>({version:++count})});
 t.after(()=>api.close());
 api.listen(0,'127.0.0.1');
 await once(api,'listening');
 const url='http://127.0.0.1:'+api.address().port;
 for(let i=1;i<=2;i++){
   const created=await fetch(url+'/api/games/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idea:'Северное сияние',asyncStudio:true})});
   assert.equal(created.status,202);
   const {studioJob}=await created.json();
   for(let j=0;j<2;j++){
     const reply=await fetch(url+'/api/studio/jobs/'+studioJob);
     assert.equal(reply.status,200);
     assert.equal((await reply.json()).arcade.version,i);
   }
 }
 assert.equal(count,2);
});
test('Previously saved campaigns remain compatible with the original budget and controls',async()=>{
 const report=await verify({chapters:Array(12),program:`let i=0;
 function step(dt,u){i+=u.x;return i/1500}
 function bot(){return{x:1,y:0,a:false}}
 function frame(){return{eye:[0,0,-10],look:[0,0,0],objects:Array(8).fill(['box',i,0,0,1,1,1,'#993344',0,0,0])}}`},{legacy:true});
 assert.equal(report.activeSteps,18000);
});
