import assert from "node:assert/strict";
import { test } from "node:test";
import { artSlots, fillArtSlots } from "./src/workshop-sequence.ts";

const piece = (path) => ({ path, png: new Blob([path]) });

test("one creation automatically assembles all eight assets, in sequence", async () => {
  const requested = [], reported = [];
  const result = await fillArtSlots({}, async (slot) => {
    requested.push(slot);
    return piece(slot);
  }, (count) => reported.push(count), () => true, () => false);
  assert.deepEqual(requested, artSlots.map(([slot]) => slot));
  assert.deepEqual(reported, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(Object.keys(result.artwork).length, 8);
  assert.equal(result.error, "");
});

test("difficulty extracting the character is visible and retry preserves the rest", async () => {
  const partial = await fillArtSlots({}, async (slot) => {
    if (slot === "hero") throw new Error("Unusable matte");
    return piece(slot);
  }, () => {}, () => true, () => false);
  assert.equal(partial.artwork.hero, undefined);
  assert.equal(partial.error, "Unusable matte");
  const restored = await fillArtSlots(partial.artwork, async (slot) => {
    assert.equal(slot, "hero");
    return piece(slot);
  }, () => {}, () => true, () => false);
  assert.equal(restored.artwork.background1, partial.artwork.background1);
  assert.equal(Object.keys(restored.artwork).length, 8);
});

test("a daily quota failure pauses the rest, preserving successful images", async () => {
  const requested = [];
  const limited = new Error("Daily quota");
  const result = await fillArtSlots({}, async (slot) => {
    requested.push(slot);
    if (slot === "background0") throw limited;
    return piece(slot);
  }, () => {}, () => true, (error) => error === limited);
  assert.deepEqual(requested, ["hero", "background0"]);
  assert.deepEqual(Object.keys(result.artwork), ["hero"]);
  assert.equal(result.error, "Daily quota");
});
