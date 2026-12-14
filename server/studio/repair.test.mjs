import {test} from 'node:test';
import assert from 'node:assert/strict';
import {repair} from './repair.mjs';
const flagged=()=>Object.assign(Error('rewrite'),{code:'CONTENT_REWRITE',fields:[{path:'director.1'}]});
const run=(check,fix)=>repair([],AbortSignal.timeout(10000),()=>{},check,fix);

test('text, art, text and play can be fixed independently before a final check',async()=>{
 const errors=[flagged(),Error('Previously used geometry. Redesign profiles: Moon'),flagged(),Object.assign(Error('bot stuck'),{code:'SIMULATION'})];
 let checks=0;
 const result=await run(p=>{
   checks++;
   if(errors.length)throw errors.shift();
   return p;
 },{text:p=>[...p,'text'],art:p=>[...p,'art'],play:p=>[...p,'play']});
 assert.deepEqual(result,['text','art','text','play']);
 assert.equal(checks,5);
});

test('repeated moderation refusal cannot release a draft or report a playtest error',async()=>{
 let edits=0;
 await assert.rejects(run(()=>{throw flagged()},{text:p=>{edits++;return p}}),{code:'STUDIO_TEXT_FAILED',status:422});
 assert.equal(edits,2);
});
test('moderator outage stops the job',async()=>{
 await assert.rejects(run(()=>{throw Object.assign(Error(),{code:'MODERATION_UNAVAILABLE'})},{}),{code:'MODERATION_UNAVAILABLE'});
});
test('game still has to pass simulation after both fixes',async()=>{
 await assert.rejects(run(()=>{throw Object.assign(Error('bot stuck'),{code:'SIMULATION'})},{play:p=>p}),{code:'PLAYTEST_FAILED'});
});
