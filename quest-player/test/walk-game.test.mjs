import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyItem, demoWalk, inspectPlanter, readStick, startWalk, stepWalk, tutorialStep } from '../../shared/walk/walk-game.ts';

const dt = 1 / 60;

function walk(state, direction, frames, game = demoWalk) {
  for (let frame = 0; frame < frames; frame++) state = stepWalk(state, direction, false, dt, game);
  return state;
}

test('the bear needs to jump over the planter, pick up the key and apply it at the exit', () => {
  const atPlanter = walk(startWalk(), 1, 120);
  assert.equal(inspectPlanter(startWalk()).planterInspected, false);
  const inspected = inspectPlanter(atPlanter);
  assert.equal(inspected.planterInspected, true);
  assert.ok(inspected.x < demoWalk.stages[0].platform.left);
  assert.deepEqual(inspected.inventory, []);
  assert.equal(inspected.won, false);

  const jump = stepWalk(inspected, 0, true, dt);
  assert.ok(jump.y > 0);
  const atExit = walk(jump, 1, 180);
  assert.equal(atExit.won, false);
  assert.deepEqual(atExit.inventory, ['key']);
  const fromOtherCorner = { ...atExit, x: 139 };
  assert.equal(applyItem(fromOtherCorner, 'key', 'campfire'), fromOtherCorner);
  const opened = applyItem(fromOtherCorner, 'key', 'door');
  assert.equal(opened.won, true);
  assert.equal(opened.x, 139);
  assert.deepEqual(opened.inventory, []);
  assert.deepEqual(startWalk().inventory, []);
});

test('the locked exit blocks a player who bypasses the key', () => {
  const nearDoor = { ...startWalk(), x: demoWalk.stages[0].target.x - 70 };
  const blocked = walk(nearDoor, 1, 60);
  assert.ok(blocked.x < demoWalk.stages[0].target.x);
  assert.equal(blocked.won, false);
  assert.equal(applyItem(blocked, 'key', 'door').won, false);
});

test('key pickup briefly changes the bear’s emotion, then standing still clears it', () => {
  const atPlanter = inspectPlanter(walk(startWalk(), 1, 120));
  let state = stepWalk(atPlanter, 0, true, dt);
  for (let frame = 0; frame < 60 && !state.inventory.includes('key'); frame++) state = stepWalk(state, 1, false, dt);
  assert.deepEqual(state.inventory, ['key']);
  assert.ok(state.joyRemaining > 0);
  assert.equal(walk(state, 0, 100).joyRemaining, 0);
});

test('opening the door remotely keeps the bear in place until it walks through', () => {
  const first = startWalk();
  const door = applyItem({ ...first, inventory: ['key'] }, 'key', 'door');
  assert.equal(door.x, first.x);
  assert.equal(walk(door, 0, 60).level, 'greenhouse');
  const nearDoor = { ...door, x: demoWalk.stages[0].target.x - 40 };
  assert.equal(walk(nearDoor, 1, 3).level, 'greenhouse');
  const forest = walk(nearDoor, 1, 6);
  assert.equal(forest.level, 'forest');
  assert.deepEqual(forest.inventory, []);
});

test('the forest campfire accepts the collected spark', () => {
  const forest = startWalk('forest');
  const beforeSpark = walk(forest, 1, 38);
  const jump = stepWalk(beforeSpark, 1, true, dt);
  const atCamp = walk(jump, 1, 78);
  assert.deepEqual(atCamp.inventory, ['spark']);
  assert.ok(walk(jump, 1, 36).joyRemaining > 0);
  assert.equal(applyItem(atCamp, 'spark', 'door'), atCamp);
  const lit = applyItem({ ...atCamp, x: 145 }, 'spark', 'campfire');
  assert.equal(lit.won, true);
  assert.deepEqual(lit.inventory, []);
});

test('the first scene teaches controls and the forest only hints at its own objectives', () => {
  const start = startWalk();
  assert.equal(tutorialStep(start), 'move');
  const atPlanter = walk(start, 1, 120);
  assert.equal(tutorialStep(atPlanter), 'inspect');
  const inspected = inspectPlanter(atPlanter);
  assert.equal(tutorialStep(inspected), 'jump');
  const jump = stepWalk(inspected, 0, true, dt);
  const withKey = walk(jump, 1, 80);
  assert.equal(tutorialStep(withKey), 'drag');
  const opened = applyItem(withKey, 'key', 'door');
  assert.equal(tutorialStep(opened), 'next');
  const forest = walk({ ...opened, x: demoWalk.stages[0].target.x - 40 }, 1, 6);
  assert.equal(tutorialStep(forest), 'forest-jump');
  const withSpark = { ...forest, inventory: ['spark'] };
  assert.equal(tutorialStep(withSpark), 'forest-use');
  assert.equal(tutorialStep(applyItem(withSpark, 'spark', 'campfire')), null);
});

test('a different game uses its own spawn, item ID and exit position', () => {
  const game = structuredClone(demoWalk);
  game.stages[0].spawnX = 175;
  game.stages[0].item.id = 'bronze-locket';
  game.stages[0].target.x = 810;
  const start = startWalk('greenhouse', game);
  assert.equal(start.x, 175);
  const atPlatform = inspectPlanter(walk(start, 1, 120, game), game);
  const jump = stepWalk(atPlatform, 1, true, dt, game);
  const hasItem = walk(jump, 1, 35, game);
  assert.deepEqual(hasItem.inventory, ['bronze-locket']);
  assert.equal(applyItem(hasItem, 'key', 'door', game), hasItem);
  const unlocked = applyItem(hasItem, 'bronze-locket', 'door', game);
  assert.equal(walk(unlocked, 1, 120, game).level, 'forest');
});

test('a running jump lands quickly and cannot reverse in midair', () => {
  const start = startWalk();
  let state = stepWalk(start, 1, true, dt);
  let frames = 1;
  while (!state.grounded && frames < 60) {
    const next = stepWalk(state, -1, false, dt);
    assert.ok(next.x >= state.x);
    assert.equal(next.facing, 1);
    state = next;
    frames++;
  }
  assert.equal(state.grounded, true);
  assert.ok(frames * dt >= .6 && frames * dt <= .75);
  assert.equal(stepWalk(state, -1, false, dt).facing, -1);
});

test('the key cannot be picked up until the player inspects the planter', () => {
  const atPlanter = walk(startWalk(), 1, 120);
  const jump = stepWalk(atPlanter, 0, true, dt);
  const afterJump = walk(jump, 1, 180);
  assert.equal(afterJump.inventory.includes('key'), false);
  assert.equal(afterJump.won, false);
});

test('the joystick jumps once per upward gesture and preserves diagonal movement', () => {
  assert.equal(readStick(0, 0, false).jump, false);
  assert.equal(readStick(1, 0, false).jump, false);
  assert.equal(readStick(0, 1, false).jump, false);
  const upRight = readStick(0.7, -0.8, false);
  assert.ok(upRight.direction > 0);
  assert.equal(upRight.jump, true);
  assert.equal(readStick(0, -0.6, upRight.up).jump, false);
  const center = readStick(0, 0, true);
  assert.equal(readStick(0, -0.6, center.up).jump, true);
});
