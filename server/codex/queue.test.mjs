import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { spaceGame } from '../../shared/space/space-game.ts';
import { isSpaceRoute } from '../../shared/space/route.ts';
import { createQueue } from './queue.mjs';
import { assembleRoute, digest } from './space-route.mjs';

const fixture = JSON.parse(readFileSync(new URL('../../shared/space/yoda-route-example.json', import.meta.url), 'utf8')).game;
const plan = {
  destination: fixture.destination,
  goal: fixture.goal,
  terrain: fixture.terrain,
  orbitSubject: 'Enceladus',
  landingSubject: 'Enceladus',
  orbit: ['Enceladus in space', 'Enceladus'],
  landing: ['Enceladus ice surface', 'Enceladus tiger stripes'],
  photos: { orbit: fixture.orbit, landing: fixture.landing },
};

test('stores a licensed Yoda route separately from Mira’s space template', () => {
  const createKey = 'c'.repeat(48);
  const workerKey = 'w'.repeat(48);
  const worker = { authorization: 'Bearer ' + workerKey };
  const queue = createQueue({ file: ':memory:', createKey, workerKey });
  try {
    assert.equal(spaceGame.kind, 'space');
    assert.equal(spaceGame.stages.length, 3);
    assert.throws(() => queue.handle('POST', '/api/yoda-routes', {}, { idea: 'На Энцелад' }),
      { status: 401 });
    const [status, { jobId }] = queue.handle('POST', '/api/yoda-routes',
      { 'x-igrolet-create': createKey }, { idea: 'На Энцелад' });
    assert.equal(status, 202);
    const [, { job }] = queue.handle('POST', '/api/worker/claim', worker);
    assert.equal(job.id, jobId);
    const game = assembleRoute(plan);
    const sha256 = digest(game);
    assert.throws(() => queue.handle('POST', '/api/worker/' + jobId + '/complete', worker,
      { lease: job.lease, plan: { ...plan, photos: { orbit: fixture.orbit, landing: fixture.orbit } }, game, sha256 }),
      { status: 422 });
    assert.equal(queue.handle('POST', '/api/worker/' + jobId + '/complete', worker,
      { lease: job.lease, plan, game, sha256 })[0], 200);
    const [, result] = queue.handle('GET', '/api/jobs/' + jobId, {});
    assert.equal(result.status, 'ready');
    assert.ok(isSpaceRoute(result.game));
    assert.deepEqual(result.game, fixture);
  } finally { queue.close(); }
});
