import {test} from 'node:test';
import assert from 'node:assert/strict';
import {player,advance,verifyTrail,route} from '../../shared/trail.ts';
const make=seed=>({chapters:Array.from({length:10},(_,i)=>({route:['terraces','towers','ravine'][i%3],title:'Глава '+i,goal:'Цель '+seed}))});
test('2D routes use playable jumps and scalable walls',()=>{
 for(let i=0;i<15;i++){
   const r=verifyTrail(make(i));
   assert.equal(r.challenges,30);
   assert.ok(r.travelSeconds>350&&r.travelSeconds<500);
 }
});
test('2D falls return to a checkpoint and held right cannot scale walls',()=>{
 const world=route(make(4).chapters[0],0);
 const p=player();
 p.x=world[0].w+.4;p.ground=-1;
 for(let i=0;i<90;i++)advance(p,world,0,false,false);
 assert.ok(p.falls>0);
 const w=world.findIndex(t=>t.wall);
 Object.assign(p,{checkpoint:w-1,ground:w-1,x:world[w].x-1,y:world[w-1].y,vy:0});
 for(let i=0;i<80;i++)advance(p,world,1,false,false);
 assert.equal(p.checkpoint,w-1);
 for(let i=0;i<144;i++)advance(p,world,1,true,false);
 assert.equal(p.checkpoint,w);
});
test('gate cannot be skipped by holding right',()=>{
 const world=route(make(4).chapters[0],0);
 const i=world.findIndex(t=>t.gate===1);
 const p={...player(),ground:i,checkpoint:i,x:world[i].x+1,y:world[i].y};
 for(let j=0;j<180;j++)advance(p,world,1,false,false);
 assert.equal(p.gate,0);
 assert.ok(p.x<world[i].x+world[i].w);
});
