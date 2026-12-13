import { test } from "node:test";
import assert from "node:assert/strict";
import { samples, mock, recovery, intents } from "./lab-fixtures.mjs";
import { solution, initial, step, won } from "../shared/rules.ts";
import { demoWalk } from "../shared/walk/walk-game.ts";
import { validateDraftInput } from "./drafts.mjs";
import { planRules } from "./rules.mjs";
import { createCodexWorkshop } from "./codex/workshop.mjs";

for (const [idea, rules] of Object.entries(samples)) {
  test(idea, async () => {
    const plan = structuredClone(rules);
    assert.deepEqual(plan, rules);
    const route = solution(plan);
    const end = route.reduce((s, i) => step(plan, s, i), initial(plan));
    assert.ok(won(plan, end));
    assert.equal(step(plan, end, 0), null);
    const game = { ...demoWalk, rules };
    assert.deepEqual(
      validateDraftInput({ game, idea, title: plan.title }).game.rules,
      rules,
    );
  });
}

test("reject impossible, malformed, injected, or trivial games in drafts", () => {
  const rules = Object.values(samples)[2];
  assert.equal(step(rules, initial(rules), 1), null);
  for (const change of [
    { target: [0, 0, 0] },
    { target: [-1, -1, 5] },
    { target: [1, 0, 0] },
    { script: "unknown" },
    { meters: ["A", "A", "B"] },
    { initial: [6, 0, 0] },
    { actions: [...rules.actions, { ...rules.actions[0], from: 9 }] },
    { goal: "<html>" },
  ]) {
    const game = { ...demoWalk, rules: { ...rules, ...change } };
    assert.equal(solution(game.rules), null);
    assert.throws(() =>
      validateDraftInput({ game, idea: "abc", title: "abc" }),
    );
  }
});

test("generated text goes through local content checks", async () => {
  const rules = { ...Object.values(intents)[0], ending: "казино!" };
  const request = async () =>
    Response.json({ done: true, message: { content: JSON.stringify(rules) } });
  await assert.rejects(planRules("abc", { ...mock, request }), {
    code: "MODEL_REPAIR_INVALID",
    stage: "model",
    fields: [{ path: "game.rules.ending" }],
  });
});

test("two invalid Qwen replies never reach art", async (t) => {
  const prior = globalThis.fetch;
  const settings = {
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "test-only",
  };
  const before = Object.fromEntries(
    Object.keys(settings).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, settings);
  t.after(() => {
    globalThis.fetch = prior;
    for (const [k, v] of Object.entries(before))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  let calls = 0,
    draws = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/rest/v1/drafts")) return Response.json([]);
    assert.equal(String(url), "http://127.0.0.1:11434/api/chat");
    calls++;
    return Response.json({ done: true, message: { content: "{}" } });
  };
  const api = createCodexWorkshop(undefined, {
    rulesEnabled: true,
    publicCreation: true,
    turn: async () => {
      draws++;
    },
  });
  const { jobId, jobToken } = api.start({ idea: "abc" });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(api.get(jobId, jobToken).status, "failed");
  assert.equal(calls, 2);
  assert.equal(draws, 0);
});

for (const [idea, expected] of Object.entries(recovery)) {
  test("legacy steps: " + idea, async () => {
    const rules = {
      ...expected,
      actions: expected.actions.flatMap(({ repeat, ...a }) =>
        Array(repeat).fill(a),
      ),
    };
    assert.equal(rules.goal, expected.goal);
    const path = solution(rules);
    assert.deepEqual(
      path.map((i) => rules.actions[i].label),
      expected.actions.flatMap((a) => Array(a.repeat).fill(a.label)),
    );
    let s = initial(rules);
    if (rules.mode === "order") assert.equal(step(rules, s, path.at(-1)), null);
    else path.reverse();
    for (const i of path) {
      assert.equal(won(rules, s), false);
      s = step(rules, s, i);
      assert.equal(step(rules, s, i), null);
    }
    assert.ok(won(rules, s));
    assert.deepEqual(
      validateDraftInput({
        idea,
        title: rules.title,
        game: { ...demoWalk, rules },
      }).game.rules,
      rules,
    );
  });
}

test("reject unrelated substitutions, impossible repeats, hidden fields and oversized paths", async () => {
  const [idea, base] = Object.entries(recovery)[0];
  for (const candidate of [
    Object.values(recovery)[1],
    { ...base, actions: [base.actions[0], base.actions[0]] },
    { ...base, mode: "other" },
    { ...base, code: "unexpected" },
    ...[0, 1.5, 6, "2"].map((repeat) => ({
      ...base,
      actions: [{ ...base.actions[0], repeat }, base.actions[1]],
    })),
    { ...base, actions: base.actions.map((a) => ({ ...a, repeat: 5 })) },
  ]) {
    const request = async (_, opts) =>
      Response.json({
        done: true,
        message: {
          content: JSON.stringify(
            JSON.parse(opts.body).format.properties.mode ? candidate : {},
          ),
        },
      });
    await assert.rejects(planRules(idea, { ...mock, request }), {
      code: "RULES_INVALID",
    });
  }
});
