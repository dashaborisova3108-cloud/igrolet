import test from 'node:test';
import assert from 'node:assert/strict';
import { startSpace, stepSpace, flyingStar, fuel, rocksAt } from '../../shared/space/space-game.ts';

const idle = { x: 0, y: 0, jump: false };
const right = { ...idle, x: 1 };

test('Mira must collect the diamond, power the rocket and walk to it', () => {
  let s = startSpace();
  assert.equal(fuel(s), s);
  for (let i = 0; i < 180; i++) s = stepSpace(s, right, 1/60);
  assert.equal(s.crystal, 'bag');
  assert.equal(s.phase, 'meadow');
  assert.equal(stepSpace(fuel(s), idle, 1/60).phase, 'launch');
});

for (const fps of [30, 60, 120]) test('Mira reaches the constellation at '+fps+' fps', () => {
  let s = startSpace();
  const step = (input = idle) => { s = stepSpace(s, input, 1/fps); };
  for (let i = 0; i < fps; i++) step(right);
  assert.equal(s.crystal, 'bag');
  assert.ok(s.joy > 0);
  s = fuel(s);
  step();
  assert.equal(s.phase, 'meadow');
  assert.equal(s.crystal, 'rocket');
  for (let i = 0; i < fps && s.phase === 'meadow'; i++) step(right);
  assert.equal(s.phase, 'launch');
  for (let i = 0; i < 2*fps && s.phase === 'launch'; i++) step();
  assert.equal(s.phase, 'flight');
  for (let i = 0; i < 12*fps && s.phase === 'flight'; i++) {
    const target = flyingStar(s);
    step({x: Math.sign(target.x-s.x), y: Math.sign(target.y-s.y), jump: false});
  }
  assert.equal(s.stars, 3);
  assert.equal(s.phase, 'landing');
  for (let i = 0; i < 2*fps && s.phase === 'landing'; i++) step();
  assert.equal(s.phase, 'moon');
  for (let i = 0; i < .3*fps; i++) step(right);
  for (let i = 0; i < 3*fps && s.phase === 'moon'; i++) step({...right, jump:s.y === 0});
  assert.equal(s.phase, 'rescue');
  for (let i = 0; i < 4*fps; i++) step();
  assert.equal(s.phase, 'won');
  assert.equal(stepSpace(s, right, 1/fps), s);
  assert.equal(startSpace().crystal, 'field');
  assert.equal(startSpace().stars, 0);
});

test('A collision pushes the ship back without losing stars or repeating the hit', () => {
  const {x,y} = rocksAt(0)[0];
  const hit = stepSpace({...startSpace(),phase:'flight',x,y,stars:1},idle,1/60);
  assert.ok(hit.x < x && hit.hit > 0);
  assert.equal(hit.stars, 1);
  assert.equal(stepSpace(hit, idle, 1/60).x, hit.x);
});

test('Falling into either crater sends Mira to the nearest reached checkpoint', () => {
  for (const [x, checkpoint] of [[130,130],[405,446]]) {
    let s = {...startSpace(),phase:'moon',x,stars:3};
    for (let i = 0; i < 120 && !s.hit; i++) s = stepSpace(s,right,1/60);
    assert.ok(s.hit);
    assert.equal(s.x, checkpoint);
    assert.equal(s.y, 0);
    assert.equal(s.stars, 3);
  }
});
