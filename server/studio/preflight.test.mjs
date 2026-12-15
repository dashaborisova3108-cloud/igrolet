import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
process.env.IGROLET_STUDIO_LIBRARY=join(tmpdir(), 'igrolet-test-'+randomUUID());
const call=(name,args)=>({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});
test('Director preflight is surfaced to the generator and reports incomplete art immediately',()=>{
 const proc=spawnSync(process.execPath,['server/studio/mcp.mjs'],{input:[
   {jsonrpc:'2.0',id:0,method:'tools/list'},call('check_director',{program:''})
 ].map(JSON.stringify).join('\n')+'\n',encoding:'utf8'});
 assert.equal(proc.status,0,proc.stderr);
 const [list,result]=proc.stdout.trim().split('\n').map(l=>JSON.parse(l));
 assert.ok(list.result.tools.find(t=>t.name==='check_director').inputSchema.properties.visual);
 assert.equal(result.result.isError,true);
 assert.match(result.result.content[0].text,/visual/);
});
test('The same draft with rejected text and invalid art consumes one combined repair, then passes the full gate',async()=>{
 const {check,design}=await import('./director.mjs');
 const valid={...JSON.parse(readFileSync(new URL('./test-fixtures/verified-example.json',import.meta.url),'utf8')),visual:{style:'storybook',texture:'none',surface:'',hero:'wool',priority:['spark'],models:[],movement:'custom'}};
 valid.chapters=valid.chapters.slice(0,5);
 valid.goals=valid.goals.slice(0,5);
 const broken={...valid,title:'Подпись отклонена',visual:{...valid.visual,hero:'missing_mesh'}};
 let calls=0,moderated=0;
 const result=await design('test only',undefined,undefined,{
  author:async(_idea,hint,_signal,previous)=>{
   if(++calls===1)return broken;
   assert.equal(previous,undefined);
   assert.match(hint,/director\.0/);
   assert.match(hint,/visual\.hero/);
   return valid;
  },
  rewriteLabels:()=>assert.fail('content-only repair would waste the only correction'),
  check:p=>check(p,false,{moderate:async fields=>{
    moderated++;
    if(fields[0].text===broken.title)throw Object.assign(Error('Rejected text'),{code:'CONTENT_REWRITE',fields:[{path:'director.0'}]});
  }})
 });
 assert.equal(calls,2);assert.equal(moderated,2);
 assert.ok(result.report.activeSteps>=3000&&result.report.simulatedMs<=900_000);
 assert.equal(result.design.title,valid.title);
});
