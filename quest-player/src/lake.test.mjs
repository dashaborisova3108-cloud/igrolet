import test from 'node:test';
import assert from 'node:assert/strict';
import { enterLake, plant, stepLake } from '../../shared/walk/lake.ts';
import { startWalk } from '../../shared/walk/walk-game.ts';

for (const fps of [30,60,120]) test('lake crossing at '+fps+' fps',()=>{
  let s=enterLake(startWalk('forest'));
  const step=(dir,jump=false,duck=false)=>{s=stepLake(s,dir,jump,duck,1/fps)};
  for(let i=0;i<fps;i++)step(1);
  assert.equal(plant(s).lake,'search');
  step(0,false,true);
  assert.deepEqual(s.inventory,['firefly']);
  s=plant(s);
  for(let i=0;i<fps;i++)step(1);
  assert.ok(s.splash);
  assert.equal(s.lake,'cross');
  while(s.splash)step(0);
  for(let i=0;i<3;i++){
    step(1,true);
    for(let j=0;j<fps && !s.grounded;j++)step(1);
    assert.ok(!s.splash);
  }
  assert.equal(s.lake,'finish');
});

import { demoWalk } from '../../shared/walk/walk-game.ts';
import { validateWalkGame } from '../../shared/walk/validate-walk-game.ts';
test('the serialized three-scene template includes the lake after the forest', () => {
  const game = JSON.parse(JSON.stringify(demoWalk));
  assert.equal(game.stages[2].kind, 'lake');
  assert.equal(validateWalkGame(game).ok, true);
  game.stages[2].kind = 'unknown';
  assert.equal(validateWalkGame(game).path, 'stages[2].kind');
  game.stages.pop();
  assert.equal(validateWalkGame(game).ok, true);
});
import { afterFire } from '../../shared/walk/lake.ts';
import { applyItem } from '../../shared/walk/walk-game.ts';

test('lighting the fire from either side celebrates and opens the lake without input', () => {
  for (const x of [145, 774, 910]) {
    const forest = { ...startWalk('forest'), x, inventory: ['spark'] };
    let s = applyItem(forest, 'spark', 'campfire');
    assert.equal(s.won, true);
    for (let i=0; i<60; i++) s = afterFire(s, 1/60);
    assert.ok(s.joyRemaining > 0);
    assert.equal(s.lake, undefined);
    for (let i=0; i<60 && !s.lake; i++) s = afterFire(s, 1/60);
    assert.equal(s.lake, 'search');
    assert.equal(s.won, false);
    assert.deepEqual(s.inventory, []);
    assert.ok(stepLake(s, 0, true, false, 1/60).y > 0);
  }
});
