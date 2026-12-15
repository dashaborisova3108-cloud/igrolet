import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createQueue} from './queue.mjs';
import {assemble,digest} from './assemble.mjs';
import {sceneryArt,sceneryNames} from './storybook-art.mjs';
import {parseTurn} from './run.mjs';
import {workOnce,client} from './worker.mjs';
import {isSpaceRoute,yodaRouteTheme} from '../../shared/space/route.ts';

const workerKey='w'.repeat(48), createKey='c'.repeat(48);
const artist=[{fill:'#FF9944',points:[3,3,95,5,50,96]},{fill:'#FFF099',points:[20,15,80,15,50,60]}];
const world={title:'Риф',sky:'#192564',horizon:'#FFE0B6',ground:'#5566AB',scenery:'reef'};
const first={world,item:'Ключ',icon:artist,target:'Замок',destination:artist,activated:'Проход',action:'Открыть',
  start:'Найди ключ',carrying:'Ключ у тебя',completed:'Ура!',x:450,height:110};
const plan={title:'Тайна',goal:'Найди свет',hero:{name:'Рыжик',shape:'fox',fur:'#FF9944',accent:'#998877'},
  inspect:'Открыть сундук',found:'Прыгни за ключом',first,
  second:{...first,item:'Искра',world:{...world,title:'Башня'}},
  finale:{world:{...world,title:'Пруд'},bridge:'stars',home:artist,win:'Мы дома!'}};
function setup(t) {
  const temp=mkdtempSync(join(tmpdir(),'jobs-test-'));
  let time=0;
  const open=()=>createQueue({file:join(temp,'test.sqlite'),workerKey,createKey,now:()=>time});
  let q=open();
  t.after(()=>{q.close();rmSync(temp,{recursive:true,force:true})});
  const submit=(idea='Кот на острове',key=createKey,themeId)=>q.handle('POST','/api/games/generate',{'x-igrolet-create':key},{idea,themeId})[1].jobId;
  const post=(path,data={},key=workerKey)=>q.handle('POST','/api/worker/'+path,{authorization:'Bearer '+key},data)[1];
  const get=(id)=>q.handle('GET','/api/jobs/'+id,{})[1];
  return {submit,post,get,storage:pathToFileURL(temp+'/'),tick:ms=>{time+=ms},restart:()=>{q.close();q=open()}};
}

test('A status string, failed turn or partial answer cannot complete a game',()=>{
  const stream=[{type:'thread.started',thread_id:'x'},{type:'item.completed',item:{type:'agent_message',text:JSON.stringify(plan)}}];
  const read=(...events)=>parseTurn(events.map(e=>JSON.stringify(e)).join('\n'));
  assert.throws(()=>read(...stream));
  assert.throws(()=>read(...stream,{type:'turn.failed'}));
  assert.throws(()=>read(...stream,{type:'item.completed',item:{type:'agent_message',text:'готово'}},{type:'turn.completed'}));
  assert.deepEqual(read(...stream,{type:'turn.completed'}).plan,plan);
});

test('Personal creation link and worker key have different permissions',t=>{
  const q=setup(t);
  assert.throws(()=>q.submit('идея',workerKey),{status:401});
  assert.throws(()=>q.post('claim',{},createKey),{status:401});
  assert.throws(()=>q.submit('https://example.com'),{status:400});
  assert.throws(()=>client('http://example.org',workerKey));
});

test('Server restart, heartbeat, exclusive claim, recovery and stale completion',t=>{
  const q=setup(t);
  const id=q.submit();
  const a=q.post('claim').job;
  assert.equal(q.post('claim').job,null);
  q.restart();
  q.tick(45000);
  q.post(id+'/heartbeat',{lease:a.lease});
  q.tick(40000);
  assert.equal(q.post('claim').job,null);
  q.tick(25000);
  const b=q.post('claim').job;
  assert.equal(b.id,id);
  assert.equal(b.attempt,2);
  assert.throws(()=>q.post(id+'/complete',{lease:a.lease}),{status:409});
  q.tick(61000);
  assert.equal(q.get(id).status,'failed');
  assert.equal(q.post('claim').job,null);
});
test('Reject incomplete scenes, corrupt images, unverified files and injected markup',t=>{
  const q=setup(t);
  const id=q.submit();
  const {lease}=q.post('claim').job;
  const game=assemble(plan);
  for(const bad of [{...plan,finale:null},{...plan,title:'<script>'},{...plan,second:first},
    {...plan,hero:{...plan.hero,fur:'url(remote)'}},{...plan,first:{...first,icon:[]}}])
    assert.throws(()=>q.post(id+'/complete',{lease,plan:bad,game,sha256:digest(game)}),{status:422});
  assert.throws(()=>q.post(id+'/complete',{lease,plan,sha256:'0'.repeat(64)}),{status:422,code:'CHECKSUM'});
  assert.throws(()=>q.post(id+'/complete',{lease,plan,game:{...game,title:'wrong'},sha256:digest(game)}),{status:422});
  assert.equal(q.get(id).status,'running');
  assert.throws(()=>q.get(id+'/game.json'),{status:404});
});
test('Worker retries after failure, publishes complete game and tolerates lost receipt',async t=>{
  const q=setup(t);
  const idea = 'Робот чинит часы на старом вокзале. Сначала ищет пружинку, потом запускает часы.';
  const id=q.submit(idea);
  await workOnce(q.post,async()=>{throw Error('interrupted')},q.storage);
  assert.equal(q.get(id).status,'queued');
  let complete;
  await workOnce((op,data)=>{
    if(op.endsWith('/complete'))complete=data;
    return q.post(op,data);
  },async job=>{
    assert.equal(job.idea, idea);
    assert.equal(job.themeId, null);
    return {plan,thread:'smoke'};
  },q.storage);
  assert.deepEqual(Object.keys(complete).sort(), ['lease','plan','sha256']);
  assert.ok(Buffer.byteLength(JSON.stringify(complete)) < 16_384);
  assert.ok(q.post(id+'/complete',complete).ok);
  q.restart();
  assert.equal(q.get(id).status,'ready');
  assert.equal(q.get(id).game.stages.length,3);
  assert.deepEqual(q.get(id+'/game.json'),assemble(plan));
  assert.deepEqual(q.get(id+'/design.json'),plan);
  assert.equal(q.post('claim').job,null);
});
test('Generated containers and jump supports follow the scenery instead of the model’s generic bridge', () => {
  const reefGame = assemble(plan);
  const orbitWorld = {...world, scenery:'orbit'};
  const stationGame = assemble({
    ...plan,
    first: {...plan.first, world:orbitWorld},
    finale: {...plan.finale, world:{...orbitWorld, title:'Маяк'}},
  });
  assert.equal(reefGame.stages[2].bridge, 'stones');
  assert.equal(stationGame.stages[2].bridge, 'stones');
  assert.notEqual(reefGame.stages[0].platform.image, stationGame.stages[0].platform.image);
  assert.equal(reefGame.stages[1].platform.left, reefGame.stages[1].item.x - 67);
  assert.notEqual(reefGame.stages[2].bridgeArt, stationGame.stages[2].bridgeArt);
  assert.equal(reefGame.stages[2].bridgeArt, '/quest-art/storybook/reef/ledge-near.webp');
  assert.equal(reefGame.stages[2].alternateBridgeArt, '/quest-art/storybook/reef/ledge-far.webp');
  assert.equal(reefGame.hero.portrait, '/quest-art/storybook/hero/fox.webp');
  assert.equal(stationGame.stages[2].cutaway, undefined);
  assert.equal(stationGame.stages[2].background, '/quest-art/storybook/orbit/finale.webp');
  const clockGame = assemble({
    ...plan, goal: 'Почини часы на вокзале.',
    finale: {...plan.finale, world:{...world, scenery:'city', title:'Вокзальные часы'}},
  });
  assert.equal(clockGame.stages[2].background, '/quest-art/storybook/city/railway.webp');
  assert.equal(clockGame.stages[2].goalArt, '/quest-art/storybook/city/clock-tower.webp');
  assert.ok(existsSync(new URL('../..' + '/web/public' + clockGame.stages[2].goalArt, import.meta.url)));
  for (const scenery of sceneryNames) {
    for (let index = 0; index < 3; index++) {
      const {background, platform, bridgeArt, alternateBridgeArt} = sceneryArt(scenery, index);
      for (const path of [background, platform, bridgeArt, alternateBridgeArt].filter(Boolean)) {
        assert.ok(path.startsWith(`/quest-art/storybook/${scenery}/`), path);
        assert.ok(existsSync(new URL(`../../web/public${path}`, import.meta.url)), path);
      }
    }
  }
});

test('Yoda can start an illustrated trip when the generator is unavailable',async t=>{
  const q=setup(t);
  const id=q.submit('Йода летит к ледяной долине',createKey,yodaRouteTheme);
  assert.ok(await workOnce(q.post,async()=>{throw Error('offline')},q.storage));
  const {status,game}=q.get(id);
  assert.equal(status,'ready');
  assert.ok(isSpaceRoute(game));
  assert.equal(game.artMode,'illustrated');
  assert.equal(game.destination,'к ледяной долине');
  assert.equal(game.terrain,'ice');
  assert.equal(game.orbit,undefined);
});

test('Jobs time out if the PC never connects',t=>{
  const q=setup(t);
  const id=q.submit();
  q.tick(16*60000);
  assert.equal(q.get(id).status,'failed');
  assert.equal(q.post('claim').job,null);
});
