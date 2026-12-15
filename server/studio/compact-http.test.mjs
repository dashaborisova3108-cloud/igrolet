import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';

test('Compact authoring completes through the real HTTP queue and saves a reopenable game',{skip:process.platform==='win32'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'igrolet-compact-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const previous=JSON.parse(await readFile(new URL('./test-fixtures/verified-example.json',import.meta.url),'utf8'));
 const plan={...previous,chapters:previous.chapters.slice(0,6),goals:previous.goals.slice(0,6),
  visual:{style:'storybook',texture:'none',surface:'',hero:'wool',priority:['spark'],models:[],movement:'custom'}};
 const cli=join(dir,'fake-cli');
 await writeFile(cli,'#!/usr/bin/env node\n'+[
  {type:'thread.started',thread_id:'synthetic-fixture'},
  {type:'item.completed',item:{type:'agent_message',text:JSON.stringify(plan)}},
  {type:'turn.completed'}
 ].map(event=>'console.log('+JSON.stringify(JSON.stringify(event))+')').join('\n'),{mode:0o700});
 process.env.IGROLET_CODEX=cli;
 process.env.IGROLET_STUDIO_DIR=join(dir,'games');
 const {lab}=await import('../lab.mjs');
 const {check,design,directorOutputSchema,preflightDirector}=await import('./director.mjs');
 assert.equal(directorOutputSchema().properties.chapters.maxItems,6);
 assert.equal(directorOutputSchema().properties.chapters.minItems,3);
 let moderationCalls=0;
 const allow=async()=>{moderationCalls++};
 const api=lab({moderate:allow,design:(idea,progress)=>design(idea,progress,undefined,{
  check:p=>check(p,false,{moderate:allow})
 })});
 t.after(()=>api.close());
 api.listen(0,'127.0.0.1');
 await once(api,'listening');
 const url='http://127.0.0.1:'+api.address().port;
 const posted=await fetch(url+'/api/games/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idea:'Тестовая игра',asyncStudio:true})});
 assert.equal(posted.status,202);
 const {studioJob}=await posted.json();
 let finished;
 for(let i=0;i<150;i++){
   const r=await fetch(url+'/api/studio/jobs/'+studioJob);
   if(r.status!==202){finished=await r.json();break}
   await new Promise(resolve=>setTimeout(resolve,30));
 }
 assert.ok(finished?.campaign,JSON.stringify(finished));
 const {campaign}=finished;
 assert.equal(moderationCalls,2);
 assert.equal(campaign.report.authoringTier,'compact');
 assert.ok(campaign.report.simulatedMs<=900_000);
 assert.ok(campaign.report.activeSteps>=3000&&campaign.report.activeSteps<7200);
 await assert.rejects(preflightDirector({...plan,chapters:plan.chapters.slice(0,3),goals:plan.goals.slice(0,3)}),/active steps .* <3000/);
 const reopen=await fetch(url+'/api/studio/'+campaign.id+'.json');
 assert.equal(reopen.status,200);
 assert.equal((await reopen.json()).design.title,plan.title);
 const imported=await check(plan,true,{moderate:async()=>{}});
 assert.equal(imported.id,campaign.id);
 await assert.rejects(preflightDirector({...plan,program:plan.program.replace(/function step\(/,'function originalStep(')+'\nfunction step(){return 1}'}),/idle victory/);
});
