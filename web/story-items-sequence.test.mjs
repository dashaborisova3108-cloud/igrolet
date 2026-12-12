import assert from "node:assert/strict";
import { test } from "node:test";
import { generateStoryItemsInOrder } from "./src/story-items-sequence.ts";

test("automatically requests exactly two collectibles in order without overlapping", async () => {
  const events = [];
  let active = 0;
  const failed = await generateStoryItemsInOrder(async (index) => {
    assert.equal(active, 0);
    active++;
    events.push("start " + index);
    await Promise.resolve();
    active--;
    return "image " + index;
  }, (index, image) => events.push(index + "=" + image), () => true);
  assert.equal(failed, 0);
  assert.deepEqual(events, ["start 0", "0=image 0", "start 1", "1=image 1"]);
});

test("keeps a successful item if the other fails, without an automatic retry", async () => {
  const called = [];
  const visible = [];
  const failed = await generateStoryItemsInOrder(async (index) => {
    called.push(index);
    if (index === 0) throw new Error("unavailable");
    return "PNG";
  }, (index) => visible.push(index), () => true);
  assert.equal(failed, 1);
  assert.deepEqual(called, [0, 1]);
  assert.deepEqual(visible, [1]);
});

test("ignores an old image when a different game starts", async () => {
  let current = true;
  let requests = 0;
  await generateStoryItemsInOrder(async () => {
    requests++;
    current = false;
    return "old";
  }, () => assert.fail("outdated image should not be shown"), () => current);
  assert.equal(requests, 1);
});
