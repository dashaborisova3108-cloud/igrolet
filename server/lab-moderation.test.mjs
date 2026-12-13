import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { lab } from "./lab.mjs";
import { moderatePublication, visibleFields } from "./moderation.mjs";
import { intents } from "./lab-fixtures.mjs";

const idea = "кот собирает пирамиду";
const expected = intents["Кот собирает пирамиду"];
const result = "game.rules.actions.1.result";
const ending = "game.rules.ending";
const bad = [result, ending];

async function run(
  t,
  {
    input = idea,
    reject = [],
    patch = {},
    rules = expected,
    offline = -1,
  } = {},
) {
  const calls = [],
    checks = [];
  const server = lab({
    request: async (_, options) => {
      const query = JSON.parse(options.body);
      calls.push(query);
      // Force one invalid first plan, then use the new action contract.
      const reply = query.format.properties.mode
        ? calls.length === 1
          ? {}
          : rules
        : patch;
      return Response.json({
        done: true,
        message: { content: JSON.stringify(reply) },
      });
    },
    moderate: (fields) =>
      moderatePublication(fields, async (_, options) => {
        const batch = JSON.parse(options.body).fields;
        const n = checks.push(batch) - 1;
        if (offline === n) return new Response(null, { status: 503 });
        const results = batch.map(({ path }) => ({
          path,
          decision: reject[n]?.includes(path) ? "rewrite" : "allow",
        }));
        return Response.json({
          allowed: results.every((row) => row.decision === "allow"),
          results,
        });
      }),
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const res = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/games/generate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idea: input }),
    },
  );
  const body = await res.json();
  return { status: res.status, calls, checks, ...body };
}

test("idea rejection has a real input path and stops before Qwen", async (t) => {
  for (const opts of [
    { reject: [["idea"]] },
    { input: "https://example.org" },
  ]) {
    const { status, error, calls } = await run(t, opts);
    assert.equal(status, 422);
    assert.equal(error.stage, "idea");
    assert.equal(error.code, "IDEA_REJECTED");
    assert.deepEqual(error.fields, [{ path: "idea" }]);
    assert.equal(calls.length, 0);
  }
});

test("approved idea: repair only two marked strings, replay, recheck entire output", async (t) => {
  const next = structuredClone(expected);
  next.ending = "Готово!";
  next.actions[1].result = "Кирпичи сложены в пирамиду!";
  const { status, game, calls, checks } = await run(t, {
    reject: [[], bad],
    patch: { f0: next.ending, f1: next.actions[1].result },
  });
  assert.equal(status, 200);
  assert.deepEqual(game.rules, next);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2].format.required, ["f0", "f1"]);
  assert.deepEqual(
    JSON.parse(calls[2].messages[1].content).fields,
    checks[1].filter((f) => bad.includes(f.path)),
  );
  assert.deepEqual(checks[0], [{ path: "idea", text: idea }]);
  assert.deepEqual(
    checks[2],
    visibleFields({ game: { rules: next, hero: {}, stages: [] } }),
  );
});

test("second rejection identifies the new path without exposing rejected text", async (t) => {
  const { status, error, calls, game } = await run(t, {
    reject: [[], [result], [ending]],
    patch: { f0: "Новый текст." },
  });
  assert.equal(status, 502);
  assert.equal(game, undefined);
  assert.equal(error.stage, "model");
  assert.equal(error.code, "MODEL_TEXT_REJECTED");
  assert.deepEqual(error.fields, [{ path: ending }]);
  assert.match(error.message, /менять идею не нужно/);
  assert.ok(!JSON.stringify(error).includes(expected.ending));
  assert.equal(calls.length, 3);
});

test("extra keys, invalid replacements and changing mechanics fail closed", async (t) => {
  for (const patch of [
    { f0: "Текст", mode: "free" },
    { f0: "" },
    { f0: 123 },
    { f0: "<html>" },
    {},
  ]) {
    const { error, calls, checks } = await run(t, {
      reject: [[], [result]],
      patch,
    });
    assert.equal(error.code, "MODEL_REPAIR_INVALID");
    assert.equal(calls.length, 3);
    assert.equal(checks.length, 2);
  }
  const { error, calls } = await run(t, { reject: [[], ["game.rules.mode"]] });
  assert.equal(error.code, "MODEL_UNEDITABLE");
  assert.equal(calls.length, 2);
});

test("moderator outage at every stage returns 503, no silent approval", async (t) => {
  for (const offline of [0, 1, 2]) {
    const { status, error, calls } = await run(t, {
      offline,
      reject: [[], [result]],
      patch: { f0: "Готово!" },
    });
    assert.equal(status, 503);
    assert.equal(error.code, "MODERATION_UNAVAILABLE");
    assert.equal(error.stage, offline ? "model" : "idea");
    assert.equal(calls.length, [0, 2, 3][offline]);
  }
});
