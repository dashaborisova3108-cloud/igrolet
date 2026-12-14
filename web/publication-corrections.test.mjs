import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { applyPublicationCorrections, publicationCorrections } from "./src/publication-corrections.ts";

const raw = JSON.parse(await readFile(new URL("../shared/walk/walk-example.json", import.meta.url), "utf8"));
const create = () => ({
  title: "Игра", idea: "Первоначальная идея", authorNickname: "Лёт", themeId: null,
  game: structuredClone(raw.game ?? raw)
});
const error = (path) => ({ path, message: "Переформулируй" });

test("valid labels and current values are readable without exposing raw field paths", () => {
  const original = create();
  const corrections = publicationCorrections(original, [
    error("game.hero.name"), error("game.stages[0].platform.inspectLabel"), error("game.stages[1].target.closedLabel"),
  ]);
  assert.equal(corrections.unavailable, false);
  assert.deepEqual(corrections.fields.map(({ spec }) => spec.label), [
    "Имя героя", "Сцена 1: название объекта для осмотра", "Сцена 2: название закрытой цели",
  ]);
  assert.equal(corrections.fields[0].value, original.game.hero.name);
});

test("correction modifies only flagged text and keeps art, mechanics and original intact", () => {
  const original = create();
  original.game.hero.customSprite = "/api/hero-art/" + "f".repeat(64) + ".png";
  const path = "game.stages[0].messages.inspectTip";
  const draft = applyPublicationCorrections(original, [error(path), error("authorNickname")], {
    [path]: "  Посмотри   внимательнее.  ", authorNickname: "Лисёнок",
  });
  assert.equal(draft.authorNickname, "Лисёнок");
  assert.equal(draft.game.stages[0].messages.inspectTip, "Посмотри внимательнее.");
  assert.equal(draft.game.hero.customSprite, original.game.hero.customSprite);
  assert.equal(draft.themeId, null);
  const restored = structuredClone(draft);
  restored.authorNickname = original.authorNickname;
  restored.game.stages[0].messages.inspectTip = original.game.stages[0].messages.inspectTip;
  assert.deepEqual(restored, original);
});

test("unknown paths and edits outside moderator flags are refused", () => {
  const original = create();
  const unsafe = "game.stages[0].__proto__.polluted";
  assert.equal(publicationCorrections(original, [error(unsafe)]).unavailable, true);
  assert.throws(() => applyPublicationCorrections(original, [error(unsafe)], { [unsafe]: "x" }));
  assert.throws(() => applyPublicationCorrections(original, [error("title")], { idea: "Not flagged" }));
  assert.throws(() => applyPublicationCorrections(original, [error("authorNickname")], { authorNickname: "a" }));
  assert.equal(Object.prototype.polluted, undefined);
});

test("rule labels can be corrected but numeric effects cannot",()=>{
  const original=create();
  original.game.rules={actions:[{label:"До",delta:[1,0,0]}]};
  const path="game.rules.actions.0.label";
  const changed=applyPublicationCorrections(original,[error(path)],{[path]:"После"});
  assert.equal(changed.game.rules.actions[0].label,"После");
  assert.deepEqual(changed.game.rules.actions[0].delta,[1,0,0]);
  assert.ok(publicationCorrections(original,[error("game.rules.actions.0.delta.0")]).unavailable);
});
