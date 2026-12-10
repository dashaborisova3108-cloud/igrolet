import assert from 'node:assert/strict';
import { test } from 'node:test';
import mockResponse from '../../shared/mocks/generate-success.json' with { type: 'json' };
import { demoWalk } from '../../shared/walk/walk-game.ts';
import { validateWalkGame } from '../../shared/walk/validate-walk-game.ts';

test('confirms that the demo can be completed', () => {
  assert.equal(validateWalkGame(demoWalk).ok, true);
});

test('confirms the generation API mock game can be completed', () => {
  assert.equal(validateWalkGame(mockResponse.game).ok, true);
});

test('identifies an invalid coordinate before simulating', () => {
  const game = structuredClone(demoWalk);
  game.stages[0].item.y = '100';
  const result = validateWalkGame(game);
  assert.equal(result.code, 'INVALID_WALK_GAME');
  assert.equal(result.path, 'stages[0].item.y');
});

test('rejects a key hidden behind the door it opens', () => {
  const game = structuredClone(demoWalk);
  game.stages[0].item.x = game.stages[0].target.x + 45;
  const result = validateWalkGame(game);
  assert.equal(result.code, 'NO_VERIFIED_ROUTE');
  assert.equal(result.path, 'stages[0].item');
});

test('rejects a second-scene item placed above jump reach', () => {
  const game = structuredClone(demoWalk);
  game.stages[1].item.y = 300;
  const result = validateWalkGame(game);
  assert.equal(result.code, 'NO_VERIFIED_ROUTE');
  assert.equal(result.path, 'stages[1].item');
});
