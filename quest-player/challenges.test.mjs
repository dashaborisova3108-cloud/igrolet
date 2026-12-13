import { test } from 'node:test';
import assert from 'node:assert/strict';
import { challengeKinds, chooseChallenges, createChallenge, pressChallenge, verifiedChallenge } from '../shared/walk/challenges.ts';
import { applyItem, canInspectPlanter, canOpenChallenge, challengeFor, demoWalk, finishChallenge, levelItems, startWalk, stepWalk, targetFor } from '../shared/walk/walk-game.ts';
import { validateWalkGame } from '../shared/walk/validate-walk-game.ts';

function generated(first = 'pairs', second = 'lights') {
  const game = structuredClone(demoWalk);
  game.stages = game.stages.slice(0, 2);
  game.stages[0].challenge = first;
  game.stages[1].challenge = second;
  return game;
}

test('repeating visible runes requires their actual order and recovers after an error', () => {
  const initial = createChallenge('sequence', 'Песчаные ворота');
  const mistaken = pressChallenge(initial, (initial.order[0] + 1) % 3);
  assert.equal(mistaken.missed, true);
  assert.equal(mistaken.count, 0);
  assert.equal(mistaken.solved, false);
  assert.equal(initial.order.reduce(pressChallenge, mistaken).solved, true);
});

test('memory matching reveals only two cards and completes after two actual pairs', () => {
  const initial = createChallenge('pairs', 'Коралловый риф');
  const other = initial.cards.findIndex((kind) => kind !== initial.cards[0]);
  const wrong = pressChallenge(pressChallenge(initial, 0), other);
  assert.deepEqual(wrong.wrong, [0, other]);
  assert.equal(wrong.matched, 0);
  const same = initial.cards.lastIndexOf(initial.cards[0]);
  const onePair = pressChallenge(pressChallenge(wrong, 0), same);
  assert.equal(onePair.solved, false);
  assert.equal(onePair.matched, (1 << 0) | (1 << same));
  assert.equal(verifiedChallenge(onePair).solved, true);
});

test('lights use linked switches, and every initial mask can be solved', () => {
  const initial = { kind: 'lights', mask: 0, solved: false, missed: false };
  assert.equal(pressChallenge(initial, 0).mask, 3);
  assert.equal(pressChallenge(initial, 1).mask, 6);
  assert.equal(pressChallenge(initial, 2).mask, 4);
  for (let mask = 0; mask < 7; mask++) assert.equal(verifiedChallenge({ ...initial, mask }).mask, 7);
});

test('a scene uses a visible ground item and requires a solved challenge instead of a drag', () => {
  const game = generated();
  let player = startWalk('greenhouse', game);
  assert.equal(canInspectPlanter(player, game), false);
  assert.equal(levelItems(player, game).length, 1);
  assert.equal(levelItems(player, game)[0].y, 0);
  const expected = targetFor(player.level, game);
  for (let i = 0; i < 80 && !player.inventory.includes(expected.item); i++) player = stepWalk(player, 1, false, 1 / 60, game);
  assert.ok(player.inventory.includes(expected.item));
  assert.equal(canOpenChallenge(player, game), false);
  assert.equal(finishChallenge(player, verifiedChallenge(challengeFor(player.level, game)), game), player);
  assert.equal(applyItem(player, expected.item, expected.id, game), player);
  player = { ...player, x: expected.x - 52 };
  const problem = challengeFor(player.level, game);
  assert.equal(canOpenChallenge(player, game), true);
  assert.equal(finishChallenge(player, problem, game), player);
  player = finishChallenge(player, verifiedChallenge(problem), game);
  assert.equal(player.won, true);
  assert.equal(player.inventory.length, 0);
  for (let i = 0; i < 40 && player.level === 'greenhouse'; i++) player = stepWalk(player, 1, false, 1 / 60, game);
  assert.equal(player.level, 'forest');
  assert.equal(challengeFor(player.level, game).kind, 'lights');
});

test('all six ordered pairs have a verified route; repeat and arbitrary variants are invalid', () => {
  for (const first of challengeKinds) for (const second of challengeKinds) {
    if (first === second) {
      assert.equal(validateWalkGame(generated(first, second)).path, 'stages[1].challenge');
    } else {
      assert.deepEqual(validateWalkGame(generated(first, second)).ok, true, first + '/' + second);
    }
  }
  assert.equal(validateWalkGame(generated('free-script', 'pairs')).path, 'stages[0].challenge');
  assert.equal(validateWalkGame(demoWalk).ok, true);
});

test('AI may pick types in order; impossible choices fall back to two different types', () => {
  assert.deepEqual(chooseChallenges('Маяк', 'lights', 'pairs'), ['lights', 'pairs']);
  assert.equal(new Set(chooseChallenges('Кот', 'pairs', 'pairs')).size, 2);
  assert.equal(new Set(chooseChallenges('Новый мир', 'x', 'y')).size, 2);
  const worldSets = new Set(['Риф', 'Сад', 'Горы', 'Лес', 'Зима', 'Ветер', 'Маяк', 'Дождь']
    .map((idea) => chooseChallenges(idea, null, null).sort().join(',')));
  assert.equal(worldSets.size, 3);
});
