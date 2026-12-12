import assert from "node:assert/strict";
import { test } from "node:test";
import { createArtQueue } from "./art-queue.mjs";
import { artDirection, gameArtProfile } from "../shared/art-style.ts";

test("the queue serializes a burst instead of dropping the fourth image", async () => {
  const run = createArtQueue();
  const events = [];
  await Promise.all([0, 1, 2, 3].map((i) => run(async () => {
    events.push(i);
    await new Promise((resolve) => setTimeout(resolve, 3));
    events.push(-i - 1);
  })));
  assert.deepEqual(events, [0, -1, 1, -2, 2, -3, 3, -4]);
});

test("expiry removes an abandoned waiting job without calling the generator", async () => {
  const run = createArtQueue({ maxPending: 1, waitMs: 15 });
  const held = Promise.withResolvers();
  const first = run(() => held.promise);
  const old = run(() => assert.fail("expired request started"));
  try {
    await Promise.all([
      assert.rejects(run(() => assert.fail("full request started")), { code: "ART_BUSY" }),
      assert.rejects(old, { code: "ART_BUSY" }),
    ]);
  } finally {
    held.resolve();
    await first;
  }
  assert.equal(await run(() => 4), 4);
});

test("different worlds have distinct stable art directions, including with a manual style", () => {
  for (const id of ["auto", "mira", "cartoon"]) {
    const a = gameArtProfile(id, "Медведь в Сахаре");
    assert.deepEqual(a, gameArtProfile(id, "  Медведь В САХАРЕ "));
    const b = gameArtProfile(id, "Медведь ловит звёздочку на Луне");
    assert.notEqual(artDirection(a), artDirection(b));
    assert.match(artDirection(a), /sand gold, warm terracotta/);
    assert.match(artDirection(b), /indigo, lavender/);
  }
});
