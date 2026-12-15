import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cubeGameFor, newCubeSession, readCubeSession, saveCubeSession } from '../src/cubes/session.mjs';
import { riverLayout, mirrorLayout, reefLayout } from '../src/cubes/levels.mjs';

// Add read-only test snapshots to the actual engines without exposing them in the browser.
async function instrument(name, before, view) {
  const url = new URL(`../src/cubes/${name}.mjs`,import.meta.url);
  const source=(await readFile(url,'utf8')).replace('"./levels.mjs"',JSON.stringify(new URL('./levels.mjs',url).href));
  assert.ok(source.includes(before));
  const module=await import('data:text/javascript;base64,'+Buffer.from(source.replace(before,before+`view:()=>({${view}}),`)).toString('base64'));
  return module[name];
}
const fox=await instrument('fox','return {update,draw,','stage,rows,player,logs,returning,seeking,jump,lx,landing,keyX,chestX');
const robot=await instrument('robot','return {\n    draw,','index,mirrors,beam,selected,trace');
const sea=await instrument('sea','return {update,draw,','level,stones,diver,bloom,hold');
function harness(factory,seed){
  const stages=[],lines=[],keys=new Set();
  let victories=0;
  const g=factory({keys,stage:i=>stages.push(i),message:s=>lines.push(s),finish:()=>victories++},seed);
  return {g,keys,stages,lines,done:()=>victories,run(seconds){for(let t=0;t<seconds;t+=.02)g.update(.02);}};
}
const seeds=Array.from({length:48},(_,i)=>Math.imul(i,0x9e3779b1)>>>0).concat(0xffffffff);

test('Only three exact cube selections enter the procedural trial',()=>{
  let found=0;
  for(const hero of ['fox','cat','octopus','robot','dragon'])
    for(const place of ['forest','garden','space','sea'])for(const goal of ['key','star','fire','flower'])
      found+=Number(Boolean(cubeGameFor({hero,place,goal})));
  assert.equal(found,3);
  assert.equal(cubeGameFor({hero:'robot',place:'space',goal:'star'}).id,'robot');
  assert.equal(cubeGameFor({hero:'robot',place:'sea',goal:'key'}),null);
});

test('Stable layout from saved seed; a new roll changes all three types of layouts',()=>{
  const values=new Map();
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const original=newCubeSession('fox',null,()=>0xffffffff);
  assert.ok(saveCubeSession(original,storage));
  assert.deepEqual(readCubeSession(storage),original);
  const next=newCubeSession('fox',original,()=>original.seed);
  assert.notEqual(next.seed,original.seed);
  for(const [layout,data] of [
    [riverLayout,{rows:[150,220],widths:[190,190],rate:.8,band:210}],
    [mirrorLayout,{s:[0,1],goal:[2,0],mirrors:[[2,1,1]]}],
    [reefLayout,{stones:[[275,111,374,235]]}],
  ]){
    assert.deepEqual(layout(original.seed,1,data),layout(readCubeSession(storage).seed,1,data));
    assert.notDeepEqual(layout(original.seed,1,data),layout(next.seed,1,data));
  }
  assert.equal(readCubeSession({getItem:()=>'"bad"'}),null);
});

test('Generated rivers can be crossed in both directions; no jumping over a lane or beyond reach',()=>{
  for(const seed of seeds){
    const h=harness(fox,seed),{g}=h;
    let s=g.view();assert.equal(s.logs.length,s.rows.length-2);
    g.pointer(s.lx(s.logs[0]),s.logs[0].y);assert.equal(g.view().jump,null);
    for(let i=0;i<12;i++)g.key('ArrowLeft');
    g.key('ArrowUp');assert.equal(g.view().jump,null);
    for(let i=0;i<4000&&!h.done();i++){
      s=g.view();const p=s.player;
      assert.equal(new Set(s.logs.map(l=>l.y)).size,s.rows.length-2);
      if(s.seeking || s.returning&&p.y===484){g.pointer(s.seeking?s.keyX:s.chestX,p.y);continue;}
      const y=s.rows[s.rows.indexOf(p.y)+(s.returning?1:-1)];
      const l=s.logs.find(q=>q.y===y);
      const x=l?s.lx(l):(s.returning?s.chestX:s.keyX);
      if(s.landing(y,x)){
        if(i%2||!l)g.pointer(x,y);else g.key(s.returning?'ArrowDown':'ArrowUp');
        h.run(.26);
      }else{
        if(l&&Math.abs(x-p.x)>30)g.pointer(x,p.y);
        h.run(.10);
      }
    }
    assert.deepEqual(h.stages,[1,2,3,4],`seed ${seed}`);
    assert.equal(h.done(),1,`seed ${seed}`);
  }
});

test('Every generated mirror room has a winning orientation and starts unsolved',()=>{
  for(const seed of seeds){
    const h=harness(robot,seed),{g}=h;
    for(let stage=0;stage<5;stage++){
      const s=g.view(), original=s.mirrors.map(m=>m[2]);
      assert.equal(s.index,stage);
      assert.equal(s.beam.success,false);
      let solution;
      for(let bits=0;bits<2**s.mirrors.length;bits++){
        s.mirrors.forEach((m,i)=>{m[2]=(bits>>i)&1;});
        if(s.trace().success){solution=s.mirrors.map(m=>m[2]);break;}
      }
      s.mirrors.forEach((m,i)=>{m[2]=original[i];});
      assert.ok(solution,`seed ${seed}, stage ${stage}`);
      s.mirrors.forEach(([x,y,d],i)=>{
        if(d!==solution[i])g.pointer(174+69*(x+.5),100+69*(y+.5));
      });
      // If a smaller subset was already sufficient, the player locked the room early.
      assert.ok(g.view().beam.success);
      h.run(1.6);
    }
    assert.equal(h.done(),1);
  }
});

test('Generated reefs recover from a wrong turn and finish when all rings connect',()=>{
  for(const seed of seeds){
    const h=harness(sea,seed),{g}=h;
    for(let stage=0;stage<5;stage++){
      const s=g.view();
      assert.equal(s.level,stage);
      if(stage===1){
        const p=s.stones[0];g.pointer(p.x,p.wrong);h.run(7);
        assert.equal(p.selected,p.wrong);
        assert.equal(g.view().bloom,0);
      }
      for(const p of s.stones){g.pointer(p.x,p.dest);h.run(7);assert.equal(p.selected,p.dest);}
      h.run(7);
    }
    assert.equal(h.done(),1);
  }
});
