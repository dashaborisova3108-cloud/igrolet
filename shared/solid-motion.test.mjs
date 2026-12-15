import test from 'node:test';
import assert from 'node:assert/strict';
import { moveAroundSolids, touchesSolid } from './solid-motion.ts';

const wall = {minX: 2, maxX: 2.1, minZ: -3, maxZ: 3};
test('a fast move cannot cross a thin wall', () => {
  const p = moveAroundSolids(0, 0, 6, 0, .32, [wall]);
  assert.ok(p.x < wall.minX);
  assert.equal(touchesSolid(p.x, p.z, .32, wall), false);
});
test('movement slides along a wall and can go around its end', () => {
  const p = moveAroundSolids(1.6, 0, 2, 4, .32, [wall]);
  assert.ok(p.z > 3);
  const around = moveAroundSolids(p.x, p.z, 2, 0, .32, [wall]);
  assert.ok(around.x > 2.1);
  assert.equal(touchesSolid(around.x, around.z, .32, wall), false);
});
