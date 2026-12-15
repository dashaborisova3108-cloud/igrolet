import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,model} from './studio/compiler.mjs';
import {solve} from '../shared/studio.ts';
import {verifyReplay} from './studio/replay.mjs';
const plan=()=>({title:'Игра',ending:'Конец',dimension:'2d',style:'illustrated',hero:'Fox',
  chapters:Array.from({length:16},(_,i)=>({title:'Уровень '+i,goal:'Проверка.',floor:'snow_02',relic:'Lantern',size:9,density:12,rules:['order','lights','choice','relay','pairs','survey']}))});
test('studio enforces model, defaults, shortest routes and valid replay',()=>{
  const game=compile(plan(),'Лисёнок');
  assert.equal(model,'gpt-6.3-astra');
  assert.equal(game.design.style,'realistic');
  assert.equal(game.design.dimension,'3d');
  assert.ok(game.minimumMs>=900000);
  assert.equal(game.status,'needs_playtest');
  const record={id:game.id,trace:game.rooms.map(r=>solve(r).map(d=>[-r.width,-1,r.width,1].indexOf(d)).join(''))};
  assert.equal(verifyReplay(game,record).movementMs,game.minimumMs);
  record.trace.pop();
  assert.throws(()=>verifyReplay(game,record));
});
test('explicit 2D and style are respected',()=>{
 const g=compile(plan(),'мультяшный 2D мир');
 assert.equal(g.design.dimension,'2d');assert.equal(g.design.style,'illustrated');
});
test('rejects short routes, unsafe asset paths and identical chapters',()=>{
 const p=plan();
 p.chapters=p.chapters.slice(0,10).map((c,i)=>({...c,size:5,density:50,rules:i%2?['survey','order']:['choice','pairs']}));
 assert.throws(()=>compile(p),/900/);
 p.chapters[0].floor='../secret';assert.throws(()=>compile(p),/schema/);
 const copy=plan();copy.chapters.fill(copy.chapters[0]);assert.throws(()=>compile(copy),/разнообразия/);
});
