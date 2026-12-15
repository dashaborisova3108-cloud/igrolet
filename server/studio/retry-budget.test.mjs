import {test} from 'node:test';
import assert from 'node:assert/strict';
import {design} from './director.mjs';
test('repeated moderation refusal makes one narrowly scoped repair, no replacement of the game', async()=>{
 let calls=0, rewrites=0, checks=0;
 const plan={program:'original'};
 const error=Object.assign(new Error('moderation rejected'),{code:'CONTENT_REWRITE',fields:[{path:'director.0'}]});
 await assert.rejects(design('test idea',undefined,undefined,{
  author:async()=>{calls++;return plan},
  check:async()=>{checks++;throw error},
  rewriteLabels:async(p,fields)=>{rewrites++;assert.equal(p,plan);assert.deepEqual(fields,error.fields);return p}
 }),{code:'CONTENT_REWRITE'});
 assert.deepEqual([calls,rewrites,checks],[1,1,2]);
});
test('simulation repair reuses the plan and verifies the repaired game before returning it',async()=>{
 const plan={program:'original'},fixed={program:'repaired'};
 let calls=0,checks=0;
 const result=await design('test idea',undefined,undefined,{
  author:async(_idea,hint,_signal,previous)=>{if(++calls===1)return plan;assert.equal(previous,plan);assert.match(hint,/только program/);return fixed},
  check:async(p)=>{if(++checks===1)throw Object.assign(Error('Bot stuck'),{code:'SIMULATION'});return p}
 });
 assert.equal(result,fixed);assert.deepEqual([calls,checks],[2,2]);
});
test('timeout stops a repair and moderation outage never triggers one',async()=>{
 for(const error of [Object.assign(Error('timeout'),{code:'ABORT_ERR'}),Object.assign(Error('outage'),{code:'MODERATION_UNAVAILABLE'})]){
   let calls=0;
   await assert.rejects(design('test idea',undefined,undefined,{
    author:async()=>{calls++;if(error.code==='ABORT_ERR')throw error;return {}},
    check:async()=>{throw error}
   }),{code:error.code});
   assert.equal(calls,1);
 }
});
