import assert from 'node:assert/strict';
import { test } from 'node:test';
import lighthouse from '../src/lighthouse-game.json' with { type: 'json' };
import greenhouse from '../src/greenhouse-game.json' with { type: 'json' };
import lockedKey from '../src/locked-key-game.json' with { type: 'json' };
import { validateGame } from '../src/validate-game.ts';

test('accepts both playable quests, including return paths and light flags', () => {
  for (const game of [lighthouse, greenhouse]) assert.equal(validateGame(game).ok, true);
});

test('rejects a key hidden behind the only door it opens', () => {
  assert.deepEqual(validateGame(lockedKey), {
    ok: false,
    code: 'NO_REACHABLE_END',
    message: 'Финал недостижим. Действие «Открыть дверь ключом» требует предмет «Латунный ключ», но получить его из доступных сцен невозможно.',
    exploredStates: 1,
  });
});

test('rejects an optional irreversible route while allowing recovery on other routes', () => {
  const game = structuredClone(greenhouse);
  game.scenes.workbench.actions.push({ label: 'Войти в кладовку', nextScene: 'closet' });
  game.scenes.closet = {
    title: 'Кладовка', text: 'Дверь закрылась.',
    actions: [{ label: 'Открыть дверь', nextScene: 'workbench', requiresFlag: 'missing' }],
  };
  const result = validateGame(game);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'DEAD_END');
  assert.match(result.message, /Кладовка/);
});

test('rejects broken references before exploring the game', () => {
  const game = structuredClone(lighthouse);
  game.scenes.dock.actions[0].nextScene = 'missing';
  const result = validateGame(game);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'INVALID_GAME');
  assert.equal(result.exploredStates, 0);
});
