export const actions = ["build","drive","catch","deliver","stir","tap","navigate"] as const;
export const worlds = ["grove","city","kitchen","sea","space","snow","desert"] as const;
export type Mission = {
  kind: typeof actions[number];
  instruction: string;
  actor: string;
  target: string;
  items: string[];
  count: number;
};
export type Arcade = {
  title: string;
  world: typeof worlds[number];
  hero: string;
  prize: string;
  ending: string;
  stages: Mission[];
};
export const iconCode = (s:string) => Array.from(s.replaceAll("\uFE0F",""), c =>
  c.codePointAt(0)!.toString(16).toUpperCase()).join("-");
const icon = (s:unknown) => typeof s === "string" && /^\p{Extended_Pictographic}\uFE0F?$/u.test(s);
const line = (s:unknown) => typeof s === "string" && s.length >= 3 && s.length <= 88 && !/[<>\n]|\.\.|…/u.test(s);
export function verifyArcade(p:Arcade) {
  if (!p || !line(p.title) || !line(p.ending) || !worlds.includes(p.world) ||
    !icon(p.hero) || !icon(p.prize) || !Array.isArray(p.stages) ||
    p.stages.length < 1 || p.stages.length > 256) throw Error("arcade plan");
  for (const stage of p.stages) {
    if (!stage || !actions.includes(stage.kind) || !line(stage.instruction) ||
      !icon(stage.actor) || !icon(stage.target) || !Array.isArray(stage.items) ||
      !stage.items.length || stage.items.length > 5 || !stage.items.every(icon) ||
      !Number.isInteger(stage.count) || stage.count < 1 || stage.count > 10)
      throw Error("arcade stage");
  }
  return p;
}
