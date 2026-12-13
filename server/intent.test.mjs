import { test } from "node:test";
import assert from "node:assert/strict";
import { planRules } from "./rules.mjs";
import { mock, intents } from "./lab-fixtures.mjs";
import { solution, step, initial, won } from "../shared/rules.ts";
import { route } from "../shared/intent.ts";
import { validateDraftInput } from "./drafts.mjs";
import { demoWalk } from "../shared/walk/walk-game.ts";

const [idea, build] = Object.entries(intents)[0];
const play = (r, path) => path.reduce((s, i) => step(r, s, i), initial(r));
const draft = (idea, rules) =>
  validateDraftInput({
    idea,
    title: rules.title,
    game: { ...demoWalk, rules },
  });
const respond = (plan) =>
  Response.json({ done: true, message: { content: JSON.stringify(plan) } });
for (const [text, fixture] of Object.entries(intents)) {
  test(
    "planned objective and every prerequisite necessary: " + text,
    async () => {
      const r = await planRules(text, mock);
      assert.deepEqual(r, fixture);
      const path = solution(r);
      assert.ok(path);
      assert.equal(path.at(-1), r.actions.length - 1);
      for (let n = 0; n < path.length; n++)
        assert.equal(won(r, play(r, path.slice(0, n))), false);
      assert.ok(won(r, play(r, path)));
      for (const i of r.actions.keys()) assert.equal(route(r, i), null);
      assert.deepEqual(draft(text, r).game.rules, r);
    },
  );
}

test("v3 reproduction: three bricks no longer win; no fallback to old meter plan", async () => {
  // Reconstruction from reported behaviour, not the original model's response.
  const old = {
    title: build.title,
    goal: "Собрать пирамиду",
    limit: "кирпи",
    ending: build.ending,
    places: ["Площадка"],
    meters: ["Кирпичи", "Воздух", "Солнечные лучи"],
    initial: [0, 0, 0],
    target: [3, -1, -1],
    actions: [
      {
        from: 0,
        to: 0,
        label: "Взять кирпич",
        result: "Кирпич найден.",
        delta: [1, 0, 0],
      },
      {
        from: 0,
        to: 0,
        label: "Собрать пирамиду",
        result: "Готово!",
        delta: [-3, 0, 0],
      },
    ],
  };
  assert.ok(won(old, play(old, [0, 0, 0]))); // existing saves remain playable
  let calls = 0;
  const r = await planRules(idea, {
    ...mock,
    request: async () => respond(++calls === 1 ? old : build),
  });
  assert.equal(calls, 2);
  for (let n = 0; n < 3; n++)
    assert.equal(step(r, play(r, Array(n).fill(0)), 1), null);
  const ready = play(r, [0, 0, 0]);
  assert.equal(won(r, ready), false);
  assert.equal(step(r, ready, 0), null);
  assert.ok(won(r, step(r, ready, 1)));
  assert.equal("meters" in r, false);
  await assert.rejects(
    planRules(idea, { ...mock, request: async () => respond(old) }),
    { code: "RULES_INVALID" },
  );
});

test("repeated transforms spend inputs; reaching is ordered; collecting needs no extra step", () => {
  const [, cook, collect, reach] = Object.values(intents);
  const first = play(cook, [1, 0, 2]);
  assert.deepEqual(first.values, [0, 0, 1]);
  assert.equal(step(cook, first, 2), null);
  assert.ok(won(cook, play(cook, [1, 0, 2, 0, 1, 2])));
  assert.equal(step(reach, initial(reach), 1), null);
  assert.deepEqual(solution(collect), [0, 0, 0]);
});

test("reject goal substitution, filler, fragments, out-of-bounds, missing prerequisites", async () => {
  const [take, finish] = build.actions;
  for (const plan of [
    { ...build, mode: "collect", actions: [take] },
    {
      ...build,
      mode: "collect",
      actions: [{ ...take, label: "Собрать кирпичи для пирамиды" }],
    },
    {
      ...build,
      mode: "collect",
      actions: [{ ...take, label: "Собрать пирамиду" }],
    },
    { ...build, actions: [finish] },
    { ...build, actions: [take, { ...finish, label: "Завершить игру" }] },
    { ...build, actions: [take, { ...finish, label: "Построить башню" }] },
    { ...build, actions: [{ ...take, result: "Найден кирпи" }, finish] },
    { ...build, actions: [{ ...take, count: 0 }, finish] },
    { ...build, actions: [{ ...take, count: 3.5 }, finish] },
    { ...build, actions: [take, { ...finish, count: 5 }] },
    { ...build, ending: "Слишком длинно ".repeat(10) + "!" },
    { ...build, meters: ["Воздух"] },
  ]) {
    await assert.rejects(
      planRules(idea, { ...mock, request: async () => respond(plan) }),
      { code: "RULES_INVALID" },
    );
    assert.throws(() => draft(idea, plan));
  }
});

test("a material quantity must not turn assembly into collection", async () => {
  const text = idea + " из 3 кирпичей";
  const request = async () => respond(build);
  assert.deepEqual(await planRules(text,{...mock,request}),build);
  const wrong={...build,mode:"collect",actions:[{...build.actions[0],label:"Собрать кирпичи"}]};
  await assert.rejects(planRules(text,{...mock,request:async()=>respond(wrong)}),{code:"RULES_INVALID"});
});

test("separate finish becomes a mandatory command before validation", async () => {
  const [take, finish] = build.actions;
  const r = await planRules(idea, {
    ...mock,
    request: async () => respond({ ...build, actions: [take], finish }),
  });
  assert.deepEqual(r, build);
  const ready = play(r, Array(take.count).fill(0));
  assert.equal(won(r, ready), false);
  assert.ok(won(r, step(r, ready, 1)));
});

test("shape diagnostics identify the field without logging generated text", () => {
  const [take, finish] = build.actions;
  for (const [actions, expected] of [
    [[{ ...take, result: "Оборванный тек" }, finish], "actions[0].result"],
    [[take, take, finish], "actions[1].duplicate"],
    [[take, { ...finish, count: 0 }], "actions[1].count"],
  ]) {
    let code;
    assert.equal(solution({ ...build, actions }, reason => {
      code = reason;
      return null;
    }), null);
    assert.equal(code, "intent_shape:" + expected);
  }
});

test("cooking uses the requested dish and only wins after the final action", async () => {
  const idea = "мишка готовит пряники";
  const request = async () => respond({ first: "муку", second: "сахар", third: "мёд" });
  const r = await planRules(idea, { ...mock, request });
  assert.equal(r.actions.at(-1).label, "Приготовить пряники");
  const ready = play(r, [2,0,1]);
  assert.equal(won(r,ready),false);
  assert.equal(step(r,play(r,[0,1]),3),null);
  assert.ok(won(r,step(r,ready,3)));
  await assert.rejects(planRules(idea, { ...mock, request: async () =>
    respond({first:"пряники",second:"сахар",third:"мёд"}) }), {code:"RULES_INVALID"});
});
