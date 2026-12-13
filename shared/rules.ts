import { type Intent, achieved, playIntent, prove } from "./intent.ts";
export const isIntent = (r: Rules): r is Intent =>
  "mode" in r && r.mode !== "order" && r.mode !== "free";
export type State = { at: number; values: number[] };
export type Steps = {
  title: string;
  goal: string;
  limit: string;
  ending: string;
  mode: "order" | "free";
  actions: { label: string; result: string }[];
};
export type Rules = Steps | Balance | Intent;
export type Balance = {
  title: string;
  goal: string;
  limit: string;
  ending: string;
  places: string[];
  meters: string[];
  initial: number[];
  target: number[];
  actions: {
    label: string;
    from: number;
    to: number;
    delta: number[];
    result: string;
  }[];
};
export const initial = (r: Rules): State => ({
  at: 0,
  values: "mode" in r ? r.actions.map(() => 0) : r.initial,
});
export const won = (r: Rules, s: State) =>
  isIntent(r)
    ? achieved(r, s)
    : "mode" in r
      ? s.values.every(Boolean)
      : r.target.every((n, i) => n === -1 || n === s.values[i]);
export function step(r: Rules, s: State, index: number): State | null {
  if (isIntent(r)) return playIntent(r, s, index);
  if ("mode" in r) {
    if (
      !r.actions[index] ||
      s.values[index] ||
      (r.mode === "order" && index !== s.at)
    )
      return null;
    const values = s.values.slice();
    values[index] = 1;
    return { at: s.at + 1, values };
  }
  const a = r.actions[index];
  if (!a || won(r, s) || a.from !== s.at) return null;
  const values = s.values.map((n, i) => n + a.delta[i]);
  return values.every((n) => n >= 0 && n <= 5) ? { at: a.to, values } : null;
}

const exact = (v: unknown, keys: string[]) =>
  v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.hasOwn(v, k));
const words = (v: unknown) =>
  typeof v === "string" &&
  v.trim() &&
  v.length <= 100 &&
  !/[<>\x00-\x1f]|https?:|www\.|@|t\.me\/|\d[\d ()-]{7,}\d/i.test(v);
const names = (a: string[], min: number) =>
  Array.isArray(a) &&
  a.length >= min &&
  a.length <= 3 &&
  a.every(words) &&
  new Set(a.map((x) => x.trim().toLowerCase())).size === a.length;
const vector = (a: number[], min: number) =>
  Array.isArray(a) &&
  a.length === 3 &&
  a.every((n) => Number.isInteger(n) && n >= min && n <= 5);

// Breadth-first search over at most 3 * 6³ states. Undo is always available.
export function solution(
  r: Rules,
  reject: (reason: string) => null = () => null,
): number[] | null {
  if (r && typeof r === "object" && isIntent(r)) return prove(r, reject);
  if (r && typeof r === "object" && "mode" in r) {
    if (
      !exact(r, ["title", "goal", "limit", "ending", "mode", "actions"]) ||
      !["order", "free"].includes(r.mode) ||
      ![r.title, r.goal, r.limit, r.ending].every(words) ||
      !Array.isArray(r.actions) ||
      r.actions.length < 2 ||
      r.actions.length > 14 ||
      !r.actions.every(
        (a) =>
          exact(a, ["label", "result"]) && words(a.label) && words(a.result),
      )
    )
      return reject("steps_shape");
    const count = new Set(r.actions.map((a) => a.label.trim().toLowerCase()))
      .size;
    if (count < 2 || count > 7) return reject("distinct_actions");
    // Each occurrence owns one bit, including repeated commands. Replay the witness.
    const path = r.actions.map((_, i) => i);
    let s = initial(r);
    for (const i of path) {
      const next = step(r, s, i);
      if (!next) return reject("blocked_step");
      s = next;
    }
    return won(r, s) ? path : reject("no_win");
  }
  if (
    !exact(r, [
      "title",
      "goal",
      "limit",
      "ending",
      "places",
      "meters",
      "initial",
      "target",
      "actions",
    ]) ||
    ![r.title, r.goal, r.limit, r.ending].every(words) ||
    !names(r.places, 1) ||
    !names(r.meters, 3) ||
    !vector(r.initial, 0) ||
    !vector(r.target, -1) ||
    !Array.isArray(r.actions) ||
    r.actions.length < 2 ||
    r.actions.length > 7 ||
    r.actions.some(
      (a) =>
        !exact(a, ["label", "from", "to", "delta", "result"]) ||
        !words(a.label) ||
        !words(a.result) ||
        ![a.from, a.to].every(
          (i) => Number.isInteger(i) && i >= 0 && i < r.places.length,
        ) ||
        !vector(a.delta, -5) ||
        (a.from === a.to && !a.delta.some(Boolean)),
    ) ||
    new Set(r.actions.map((a) => a.from + ":" + a.label.trim().toLowerCase()))
      .size !== r.actions.length
  )
    return reject("balance_shape");
  const queue = [{ s: initial(r), path: [] as number[] }];
  const seen = new Set<string>();
  for (const { s, path } of queue) {
    if (won(r, s))
      return path.length >= 2 && new Set(path).size >= 2
        ? path
        : reject("trivial_path");
    if (path.length >= 14) continue;
    r.actions.forEach((_, i) => {
      const next = step(r, s, i);
      if (!next) return;
      const key = [next.at, ...next.values].join();
      if (!seen.has(key)) {
        seen.add(key);
        queue.push({ s: next, path: [...path, i] });
      }
    });
  }
  return reject("unreachable");
}
