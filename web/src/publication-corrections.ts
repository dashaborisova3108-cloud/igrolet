import type { PublishedGame } from "./types";
import { workshopText } from "../../shared/workshop-text.ts";

export type CorrectablePublication = Pick<PublishedGame, "title" | "idea" | "authorNickname" | "game">;
type FieldError = { path: string; message: string };
type Spec = { label: string; keys: readonly string[]; limit: number; minimum?: number; multiline?: boolean };
type Correction = { path: string; value: string; message: string; spec: Spec };

const rootSpecs = {
  title: { label: "Название игры", limit: 100 },
  idea: { label: "Идея игры", limit: 2000, multiline: true },
  authorNickname: { label: "Ник автора", limit: 20, minimum: 2 },
  "game.hero.name": { label: "Имя героя", limit: 32, keys: ["game", "hero", "name"] },
} as const;
const stageLabels: Record<string, string> = {
  title: "название",
  "platform.inspectLabel": "название объекта для осмотра",
  "item.name": "название предмета",
  "target.closedLabel": "название закрытой цели",
  "target.openLabel": "название открытой цели",
  "target.actionLabel": "название действия",
  "messages.start": "начало сцены",
  "messages.revealed": "сообщение после осмотра",
  "messages.carrying": "сообщение после подбора предмета",
  "messages.completed": "финал сцены",
  "messages.inspectTip": "подсказка, где осмотреть",
  "messages.collectTip": "подсказка, где взять предмет",
  "messages.applyTip": "подсказка, куда применить предмет",
  "messages.exitTip": "подсказка, где выход",
};

function specFor(path: string): Spec | undefined {
  if (Object.hasOwn(rootSpecs, path)) {
    const field = rootSpecs[path as keyof typeof rootSpecs];
    return { ...field, keys: "keys" in field ? field.keys : [path] };
  }
  const match = /^game\.stages\[([012])\]\.(.+)$/.exec(path);
  if (!match) return;
  const [, index, name] = match;
  if (!Object.hasOwn(stageLabels, name) || (index === "2" && name !== "title")) return;
  return {
    label: `Сцена ${Number(index) + 1}: ${stageLabels[name]}`,
    keys: ["game", "stages", index, ...name.split(".")],
    limit: name === "title" ? 64 : 240,
    multiline: name.startsWith("messages."),
  };
}

function location(value: unknown, keys: readonly string[]) {
  let parent = value;
  for (const key of keys.slice(0, -1)) {
    if (!parent || typeof parent !== "object" || !Object.hasOwn(parent, key)) return;
    parent = (parent as Record<string, unknown>)[key];
  }
  const key = keys.at(-1)!;
  if (!parent || typeof parent !== "object" || !Object.hasOwn(parent, key)) return;
  return { owner: parent as Record<string, unknown>, key };
}

export function publicationCorrections(original: CorrectablePublication, errors: readonly FieldError[]) {
  const fields: Correction[] = [];
  const seen = new Set<string>();
  const workshop = "kind" in original.game ? [] : workshopText(original.game);
  let unavailable = false;
  for (const error of errors) {
    if (!error || typeof error.path !== "string") {
      unavailable = true;
      continue;
    }
    const { path } = error;
    if (seen.has(path)) continue;
    seen.add(path);
    const editable = workshop.find(field => field.path === path);
    const spec = editable
      ? { label: editable.label, limit: editable.limit, keys: path.replace(/\[(\d+)\]/g, ".$1").split(".") }
      : specFor(path);
    const slot = spec && location(original, spec.keys);
    const value = slot?.owner[slot.key];
    if (!spec || typeof value !== "string") {
      unavailable = true;
      continue;
    }
    fields.push({
      path, value, spec,
      message: typeof error.message === "string" ? error.message : "Напиши это другими словами.",
    });
  }
  return { fields, unavailable };
}

export function normalizeCorrection(value: string) {
  return value.trim().replace(/\s+/gu, " ");
}

export function correctionError(raw: string, spec: Spec) {
  const value = normalizeCorrection(raw);
  if (!value) return "Напиши новый текст.";
  if (value.length < (spec.minimum ?? 1) || value.length > spec.limit) {
    return `Длина текста: от ${spec.minimum ?? 1} до ${spec.limit} знаков.`;
  }
  if (/[<>\u0000-\u001f\u007f]/u.test(value)) return "Убери угловые скобки и служебные символы.";
  return null;
}

export function applyPublicationCorrections<T extends CorrectablePublication>(
  original: T,
  errors: readonly FieldError[],
  edits: Readonly<Record<string, string>>,
): T {
  const { fields, unavailable } = publicationCorrections(original, errors);
  if (unavailable || !fields.length) throw new Error("Не все отмеченные поля доступны для правки.");
  const byPath = new Map(fields.map(({ path, spec }) => [path, spec]));
  const candidate = structuredClone(original);
  for (const [path, value] of Object.entries(edits)) {
    const spec = byPath.get(path);
    if (!spec) throw new Error("Можно менять только отмеченный текст.");
    if (correctionError(value, spec)) throw new Error("Проверь исправленный текст.");
    const slot = location(candidate, spec.keys)!;
    slot.owner[slot.key] = normalizeCorrection(value);
  }
  return candidate;
}
