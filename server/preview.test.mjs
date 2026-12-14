import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {preview} from './preview.mjs';
import {solution} from '../shared/rules.ts';
import {ApiError} from './hero-errors.mjs';

const origin='https://preview.example';
const endpoint='/api/games/generate';
const labels=['Проверить ввод','Проверить ответ','Проверить соединение'];
const payload={title:'Проверка',mode:'order',steps:labels,count:1,ending:'Проверка завершена!'};
const fakeReply=()=>Response.json({done:true,message:{content:JSON.stringify(payload)}});

async function start(t,options){
  const server=preview({origin,...options});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  return {
    get:path=>fetch(base+path),
    post:(idea,from=origin)=>fetch(base+endpoint,{
      method:'POST',headers:{origin:from,'Content-Type':'application/json'},
      body:JSON.stringify({idea,asyncStudio:true})
    })
  };
}

test('private preview sends one local job per submit, never on polling or static GET',async t=>{
  const checks=[];
  let calls=0, release;
  const gate=new Promise(resolve=>{release=resolve});
  const api=await start(t,{
    request:async(url,opts)=>{
      calls++;
      assert.equal(url,'http://127.0.0.1:11434/api/chat');
      assert.equal(JSON.parse(opts.body).model,'qwen3:4b');
      await gate;
      return fakeReply();
    },
    moderate:async fields=>checks.push(fields.map(f=>f.path))
  });
  assert.equal((await api.get('/api/nonexistent')).status,404);
  assert.equal((await api.get('/api/studio/igrolet-scene-stone.jpg')).status,200);
  assert.equal((await api.post('Соединение','https://invalid.example')).status,403);
  assert.equal((await api.post('')).status,400);
  assert.equal(calls,0);
  const post=await api.post('Соединение');
  assert.equal(post.status,202);
  const path='/api/studio/jobs/'+(await post.json()).studioJob;
  assert.equal((await api.get(path)).status,202);
  assert.equal((await api.post('Соединение')).status,429);
  release();
  for(let i=0;i<2;i++){
    const response=await api.get(path);
    assert.equal(response.status,200);
    assert.deepEqual(solution((await response.json()).game.rules),[0,1,2]);
  }
  assert.equal(calls,1);
  assert.deepEqual(checks[0],['idea']);
  assert.ok(checks.at(-1).includes('game.rules.actions.2.label'));
  const next=await api.post('Соединение');
  assert.equal(next.status,202);
  const second='/api/studio/jobs/'+(await next.json()).studioJob;
  assert.notEqual(path,second);
  assert.equal((await api.get(second)).status,200);
  assert.equal(calls,2);
});
test('failed moderation stops generation and never becomes the index page',async t=>{
  let calls=0;
  const api=await start(t,{moderate:async()=>{throw new ApiError(503,'MODERATION_UNAVAILABLE','Проверка недоступна.')},request:async()=>{calls++}});
  const r=await api.post('Проверка');
  assert.equal(r.status,503);
  assert.equal((await r.json()).error.stage,'idea');
  assert.equal(calls,0);
});
test('failed local model returns a status error, without a substitute',async t=>{
  const api=await start(t,{moderate:async()=>{},request:async()=>new Response(null,{status:503})});
  const r=await api.post('Проверка');
  const status=await api.get('/api/studio/jobs/'+(await r.json()).studioJob);
  assert.equal(status.status,200);
  const body=await status.json();
  assert.equal(body.state,'failed');
  assert.equal(body.error.code,'QWEN_OFFLINE');
});

test('invalid plans survive proxies that replace HTTP 502, repeated reads never retry generation',async t=>{
  let calls=0;
  const api=await start(t,{moderate:async()=>{},request:async()=>{
    calls++;
    return Response.json({done:true,message:{content:'{}'}});
  }});
  const response=await api.post('Проверка соединения');
  const path='/api/studio/jobs/'+(await response.json()).studioJob;
  for(let i=0;i<2;i++){
    const status=await api.get(path);
    assert.equal(status.status,200);
    const data=await status.json();
    assert.equal(data.state,'failed');
    assert.equal(data.error.code,'RULES_INVALID');
    assert.equal(data.error.stage,'model');
    assert.match(data.error.message,/шаги до победы/);
    assert.ok(!data.game);
  }
  assert.equal(calls,2);
});

import {planPreview} from './preview-planner.mjs';
import {initial,step,won} from '../shared/rules.ts';

test('retry separates prerequisites from the final move, retains action and objects, then rechecks visible text',async()=>{
  const diagnostics=[],batches=[],formats=[];
  const request=async(_,opts)=>{
    const {format}=JSON.parse(opts.body);
    formats.push(format.required);
    const raw=formats.length===1 ? {...payload,steps:['Принять пакет','Проверить пакет']} :
      {title:'Проверка',prerequisites:['1. Принять пакет.', '2. Проверить пакет.'],objective:'Передать пакет данных',ending:'Пакет передан.'};
    return Response.json({done:true,message:{content:JSON.stringify(raw)}});
  };
  const rules=await planPreview('Пакет данных передаёт сервер 2D',{request,
    moderate:async fields=>batches.push(fields.map(f=>f.path)),diagnose:(...args)=>diagnostics.push(args)});
  assert.deepEqual(diagnostics,[[1,'idea_mismatch']]);
  assert.ok(formats[1].includes('objective'));
  assert.ok(batches[0].includes('game.rules.actions.2.label'));
  const ready=step(rules,step(rules,initial(rules),0),1);
  assert.equal(won(rules,ready),false);
  assert.equal(step(rules,initial(rules),2),null);
  assert.equal(won(rules,step(rules,ready,2)),true);
});
test('repeating a malformed label gets only one retry and diagnostics contain no prompt or response',async()=>{
  const log=[];
  const request=async(_,opts)=>{
    const raw=JSON.parse(opts.body).format.properties.mode ?
      {...payload,steps:[labels[0],labels[0]]} :
      {title:'Проверка',prerequisites:[labels[0]],objective:labels[0],ending:'Проверено.'};
    return Response.json({done:true,message:{content:JSON.stringify(raw)}});
  };
  await assert.rejects(planPreview('Техническая проверка',{request,diagnose:(...args)=>log.push(args),moderate:async()=>assert.fail()}),{code:'RULES_INVALID'});
  assert.deepEqual(log,[[1,'duplicate_action'],[2,'duplicate_action']]);
});
