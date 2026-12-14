import test from 'node:test';
import assert from 'node:assert/strict';
import { startSpace, stepSpace, flyingStar, fuel, miraLowPassage, rocksAt, spaceGame } from '../../shared/space/space-game.ts';

const idle = { x: 0, y: 0, jump: false };
const right = { ...idle, x: 1 };

test('Mira must collect the diamond, power the rocket and walk to it', () => {
  const dt = 1 / 60;
  let s = startSpace(true);
  assert.equal(fuel(s), s);
  for (let i = 0; i < 120; i++) s = stepSpace(s, right, dt);
  assert.equal(s.crystal, 'bag');
  assert.equal(s.phase, 'meadow');
  assert.equal(s.x, miraLowPassage.start);
  s = stepSpace(fuel(s), { ...right, jump: true }, dt);
  for (let i = 0; i < 60; i++) s = stepSpace(s, right, dt);
  assert.equal(s.x, miraLowPassage.start);
  assert.equal(s.enteredLowPassage, false);
  assert.equal(s.phase, 'meadow');

  s = stepSpace(s, { ...right, y: 1 }, dt);
  assert.equal(s.enteredLowPassage, true);
  assert.ok(s.x > miraLowPassage.start);
  for (let i = 0; i < 90 && s.phase === 'meadow'; i++) s = stepSpace(s, right, dt);
  assert.equal(s.phase, 'launch');
});

for (const fps of [30, 60, 120]) test('Mira reaches the constellation at '+fps+' fps', () => {
  let s = startSpace(true);
  const step = (input = idle) => { s = stepSpace(s, input, 1/fps); };
  for (let i = 0; i < fps; i++) step(right);
  assert.equal(s.crystal, 'bag');
  assert.ok(s.joy > 0);
  s = fuel(s);
  step();
  assert.equal(s.phase, 'meadow');
  assert.equal(s.crystal, 'rocket');
  for (let i = 0; i < 2*fps && s.phase === 'meadow'; i++) {
    step(s.x >= miraLowPassage.start && s.x < miraLowPassage.end ? { ...right, y: 1 } : right);
  }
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
  for (const [edge, farEdge] of spaceGame.stages[2].gaps) {
    for (let i = 0; i < 2*fps && s.x < edge - 20; i++) step(right);
    step({ ...right, jump: true });
    for (let i = 0; i < fps && s.y > 0; i++) step(right);
    assert.ok(s.x > farEdge && s.y === 0 && !s.hit);
  }
  for (let i = 0; i < 2*fps && s.phase === 'moon'; i++) step(right);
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
    let s = {...startSpace(true),phase:'moon',x,stars:3};
    let dippedBelowRim = false;
    for (let i = 0; i < 120 && !s.hit; i++) {
      s = stepSpace(s,right,1/60);
      dippedBelowRim ||= s.y < -50;
    }
    assert.ok(dippedBelowRim);
    assert.ok(s.hit);
    assert.equal(s.x, checkpoint);
    assert.equal(s.y, 0);
    assert.equal(s.stars, 3);
  }
});

test('Mira has short jumps with limited steering and can move immediately after landing', () => {
  for (const phase of ['meadow', 'moon']) {
    const dt = 1 / 120;
    const start = { ...startSpace(true), phase };
    let s = stepSpace(start, {...right, jump:true}, dt, []);
    let holdingDirection = s;
    let frames = 1;
    while (s.y > 0 && frames < 120) {
      const next = stepSpace(s, { ...idle, x: -1 }, dt, []);
      holdingDirection = stepSpace(holdingDirection, right, dt, []);
      assert.ok(next.x >= s.x && next.x < holdingDirection.x);
      assert.equal(next.facing, 1);
      s = next;
      frames++;
    }
    assert.equal(s.y, 0);
    assert.ok(frames * dt >= .6 && frames * dt <= .75);
    assert.ok(holdingDirection.x - start.x < 160);
    assert.equal(stepSpace(s, { ...idle, x: -1 }, dt, []).facing, -1);
  }
});

test('Mira can walk while celebrating a diamond picked up in a jump', () => {
  const dt = 1 / 60;
  const initial = { ...startSpace(true), x: 477, y: 65, vy: -180 };
  let s = stepSpace(initial, idle, dt);
  assert.equal(s.crystal, 'bag');
  assert.equal(s.joy, .6);
  while (s.y > 0) s = stepSpace(s, right, dt);
  assert.equal(s.joy, .6);
  const landingX = s.x;
  let frames = 0;
  while (s.joy > 0 && frames < 60) {
    const next = stepSpace(s, { ...idle, x: -1 }, dt);
    assert.ok(next.x < s.x);
    s = next;
    frames++;
  }
  assert.ok(frames >= 35 && frames <= 37);
  assert.ok(s.x < landingX);
  assert.ok(stepSpace(s, right, dt).x > s.x);
});
