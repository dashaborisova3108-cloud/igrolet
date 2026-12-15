import assert from 'node:assert/strict';
import test from 'node:test';
import {submitIdea, checkedGame} from './src/generation.ts';
import {demoWalk} from '../shared/walk/walk-game.ts';

const idea = {idea:'Осьминог хочет зажечь маяк на морском дне.', themeId:'sea'};
const jobId = 'cdbb5555-e0f2-4c63-8fee-9cb15e1afdcb';

test('ordinary URL without a key posts the actual idea and waits for the job', async t=>{
  const freeIdea = {idea:'Робот чинит часы на старом вокзале. Сначала ищет пружинку, потом запускает часы.'};
  const request = t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'/api/games/generate');
    assert.equal(options.method,'POST');
    assert.deepEqual(JSON.parse(options.body),freeIdea);
    assert.ok(!options.headers['X-Igrolet-Create']);
    return Response.json({status:'queued',jobId},{status:202});
  });
  assert.deepEqual(await submitIdea(freeIdea),{jobId});
  assert.equal(request.mock.callCount(),1);
});

test('phone passes the invitation only in a header',async t=>{
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'/api/games/generate');
    assert.equal(options.headers['X-Igrolet-Create'],'test-key');
    return Response.json({status:'queued',jobId},{status:202});
  });
  assert.deepEqual(await submitIdea(idea,'','test-key'),{jobId});
});

test('an outage, missing authorization, HTML, and incomplete replies never become a game',async t=>{
  const request = t.mock.method(globalThis,'fetch',async ()=>{throw Error('offline')});
  await assert.rejects(submitIdea(idea),/не отвечает/);
  for (const response of [
    new Response('',{status:401}),new Response('',{status:503}),new Response('<html/>'),
    Response.json({status:'queued'},{status:202}),Response.json({game:{stages:[{},{},{}]}})
  ]) {
    request.mock.mockImplementation(async ()=>response);
    await assert.rejects(submitIdea(idea));
  }
});

test('validate both direct and queued game results before opening the workshop',async t=>{
  t.mock.method(globalThis,'fetch',async ()=>Response.json({game:demoWalk}));
  assert.deepEqual((await submitIdea(idea)).game,demoWalk);
  assert.equal(checkedGame(demoWalk,true),demoWalk);
  assert.throws(()=>checkedGame({...demoWalk,stages:demoWalk.stages.slice(0,2)},true));
});
