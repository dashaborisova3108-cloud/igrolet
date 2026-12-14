// The final entry is always the playable objective. Earlier entries are
// ingredients (transform) or consecutive waypoints (reach). No decorative meters.
export type Intent = {
  mode: "transform" | "collect" | "reach";
  title: string;
  ending: string;
  actions: { label: string; result: string; count: number }[];
};
type State = { at: number; values: number[] };
export const startIntent = (r: Intent): State => ({
  at: 0,
  values: r.actions.map(() => 0),
});
export const achieved = (r: Intent, s: State) =>
  s.values.at(-1) === r.actions.at(-1)!.count;

export function playIntent(r: Intent, s: State, i: number): State | null {
  const last = r.actions.length - 1;
  if (
    !Number.isInteger(i) ||
    !r.actions[i] ||
    achieved(r, s) ||
    s.values[i] >= r.actions[i].count
  )
    return null;
  const ready = (n: number, j: number) => n === r.actions[j].count;
  if ((i === last || r.mode === "reach") && !s.values.slice(0, i).every(ready))
    return null;
  const values = s.values.slice();
  values[i]++;
  if (r.mode === "transform" && i === last) values.fill(0, 0, last);
  return { at: s.at + 1, values };
}

// Independent counterfactuals use the exact same transitions as the player.
export function route(r: Intent, omit = -1): number[] | null {
  const queue = [{ s: startIntent(r), path: [] as number[] }];
  const seen = new Set<string>();
  for (const { s, path } of queue) {
    if (achieved(r, s)) return path;
    for (let i = 0; i < r.actions.length; i++) {
      if (i === omit) continue;
      const next = playIntent(r, s, i);
      if (!next) continue;
      const key = next.values.join();
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ s: next, path: [...path, i] });
    }
  }
  return null;
}

const keys = (o: unknown, names: string[]) =>
  o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).length === names.length &&
  names.every((k) => Object.hasOwn(o, k));
const phrase = (s: unknown) =>
  typeof s === "string" &&
  s === s.trim() &&
  s.length > 1 &&
  s.length <= 80 &&
  !/[<>@\x00-\x1f]|https?:|www\.|t\.me\/|\d[\d ()-]{7,}\d|…|\.\.|[-,:;]$/iu.test(
    s,
  );
const sentence = (s: string) => phrase(s) && /[\p{L}\p{N}][.!?]$/u.test(s);
export const stems = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ё", "е")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
const make =
  /^(собра|собир|стро|постро|созда|сдела|приготов|готов|пожар|испеч|испеки|почин|чин|отремонт|ремонт|смастер|слож|вылож|свар|исправ|сформ|нарис|покрас|сшить|собер|соедин|восстанов|изготов|скле|слеп|выраст|возве|спеч|смеш|замен|смонт|исполн|сыгра)/u;
const pickup =
  /^(собра|собир|собер|подобра|взять|пойма|словить|сорва|срыва|подня|найти|ловить|подбир|добы|получи)/u;
const move =
  /^(дойти|дойди|добра|дости|долет|доех|доплы|перей|пересе|прий|войти|взой|приплы|прилет|достав|отнести|подня|оказат|прибы|проехать|пройти|привез|переправ|причал|шагну|прыгну|перепрыг|приземл|забра|покори)/u;
export function prove(
  r: Intent,
  reject: (reason: string) => null,
): number[] | null {
  if (
    !keys(r, ["mode", "title", "ending", "actions"]) ||
    !["transform", "collect", "reach"].includes(r.mode) ||
    !Array.isArray(r.actions) ||
    r.actions.length < 1 ||
    r.actions.length > 5
  )
    return reject("intent_shape");
  if (!phrase(r.title)) return reject("intent_shape:title");
  if (!sentence(r.ending)) return reject("intent_shape:ending");
  const labels = new Set<string>();
  for (const [i, a] of r.actions.entries()) {
    const path = "intent_shape:actions[" + i + "]";
    if (!keys(a, ["label", "result", "count"])) return reject(path);
    if (!phrase(a.label) || stems(a.label).length < 2)
      return reject(path + ".label");
    if (!sentence(a.result)) return reject(path + ".result");
    if (!Number.isInteger(a.count) || a.count < 1 || a.count > 10)
      return reject(path + ".count");
    if (i < r.actions.length - 1 &&
        /^(заверш|побед|законч|готово|финиш|проверить победу)/iu.test(a.label))
      return reject(path + ".premature_finish");
    const label = stems(a.label).join(" ");
    if (labels.has(label)) return reject(path + ".duplicate");
    labels.add(label);
  }
  const last = r.actions.at(-1)!;
  const verb = stems(last.label)[0]!;
  if (
    r.mode === "collect"
      ? r.actions.length !== 1 || !pickup.test(verb)
      : r.actions.length < 2 ||
        (r.mode === "reach"
          ? !move.test(verb) || last.count !== 1
          : !make.test(verb))
  )
    return reject("objective_kind");
  const needs = r.actions.slice(0, -1).reduce((sum, a) => sum + a.count, 0);
  const length =
    (r.mode === "transform" ? needs * last.count : needs) + last.count;
  if (length < 2 || length > 14) return reject("intent_length");
  const path = route(r);
  if (
    !path ||
    path.length !== length ||
    path.at(-1) !== r.actions.length - 1 ||
    r.actions.some((_, i) => route(r, i) !== null)
  )
    return reject("bypass");
  return path;
}
// Bind the actual command, not the title or victory prose, to the requested object.
export function related(idea: string, rules: Intent) {
  const all = stems(idea);
  // Counts of ingredients after "из" are not counts of finished products.
  const split = all.findIndex((t, i) => i > 0 && ["из", "чтобы", "ради"].includes(t));
  const tokens = split < 0 ? all : all.slice(0, split);
  const action = stems(rules.actions.at(-1)!.label);
  const verb = action[0]!;
  const has = (regex: RegExp) => tokens.some((t) => regex.test(t));
  const numbers = [
    "ноль",
    "один",
    "два",
    "три",
    "четыре",
    "пять",
    "шесть",
    "семь",
    "восемь",
    "девять",
    "десять",
  ];
  const quantity = tokens
    .map((t) =>
      /^\d+$/.test(t) ? Number(t) : t === "две" ? 2 : numbers.indexOf(t),
    )
    .find((n) => n > 0);
  const target = action.slice(1);
  const ignore =
    /^(для|при|через|перед|после|один|одну|одного|ещё|все|сам|свой|нужно|мне|игру|игра|хочу|помоги|этот|эту)$/u;
  const matches = (t: string) =>
    !numbers.includes(t) &&
    t.length >= 3 &&
    !ignore.test(t) &&
    tokens.some((w) => w.startsWith(t.slice(0, Math.min(4, t.length))));
  // An object mentioned only after "for" is not the direct target.
  const boundary = target.findIndex((t) =>
    ["для", "из", "чтобы", "перед", "ради"].includes(t),
  );
  const direct = boundary < 0 ? target : target.slice(0, boundary);
  if (!direct.some(matches)) return false;
  // Match the requested object after the main verb, not just a hero name.
  const start = tokens.findIndex((w) =>
    /^(собир|собра|собер|стро|постро|ремонт|чинит|почин|готов|приготов|созда|дойти|добра|добир|долет|дости)/u.test(
      w,
    ),
  );
  if (
    start >= 0 &&
    start + 1 < tokens.length &&
    !direct.some(
      (d) =>
        matches(d) &&
        tokens.slice(start + 1).some((w) => w.startsWith(d.slice(0, 4))),
    )
  )
    return false;
  if (
    has(/^(добир|добра|дости|дойти|долет|доплы|доех)/u) &&
    rules.mode !== "reach"
  )
    return false;
  if (
    rules.mode === "collect" &&
    quantity &&
    Number(quantity) !== rules.actions[0].count
  )
    return false;
  if (has(/^(готов|приготов|варит|испеч|печет|жарит)/u))
    return (
      rules.mode === "transform" &&
      /^(приготов|готов|испеч|свар|запеч|пожар|собра)/u.test(verb)
    );
  if (has(/^(ремонт|чинит|почин|чиню|исправ)/u))
    return (
      rules.mode === "transform" &&
      /^(почин|отремонт|исправ|восстанов|замен)/u.test(verb)
    );
  if (has(/^(стро|постро|созда|мастер|смастер|изготов|сдела)/u))
    return (
      rules.mode === "transform" &&
      /^(собра|созда|постро|сдела|слож|возве|изготов|смастер|скле|слеп|смонт)/u.test(
        verb,
      )
    );
  if (has(/^(собир|собра|собер)/u)) {
    const object = tokens.find((t) =>
      direct.some((d) => matches(d) && t.startsWith(d.slice(0, 4))),
    );
    const plural = (quantity && quantity > 1) || /[ыи]$/u.test(object ?? "");
    if (plural) return rules.mode === "collect";
    return (
      rules.mode === "transform" &&
      /^(собра|слож|постро|скле|смонт|возве|сдела)/u.test(verb)
    );
  }
  return true;
}
