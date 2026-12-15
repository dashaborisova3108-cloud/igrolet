import { ApiError, checkText } from "./hero-errors.mjs";

const MAX_FIELDS = 24;
const MAX_CHARS = 12_000;
const MAX_BYTES = 60_000;

function unavailable() {
  return new ApiError(503, "MODERATION_UNAVAILABLE", "Проверка текста пока недоступна. Попробуй ещё раз.");
}

function rewrite(paths) {
  const err = new ApiError(422, "CONTENT_REWRITE", "Переформулируй отмеченные поля и попробуй снова.");
  err.fields = paths.map((path) => ({ path, message: "Переформулируй это поле." }));
  return err;
}

export function visibleFields({ title, idea, authorNickname, game }) {
  const fields = [];
  function add(path, text) {
    if (typeof text === "string" && text.trim()) fields.push({ path, text: text.trim() });
  }
  add("title", title);
  add("idea", idea);
  add("authorNickname", authorNickname);
  add("game.hero.name", game.hero.name);
  if (game.rules) {
    const visit = (value,path) => {
      if (typeof value === "string") add(path,value);
      else if (value && typeof value === "object")
        for (const [key,item] of Object.entries(value)) visit(item,path+"."+key);
    };
    visit(game.rules,"game.rules");
  }
  game.stages.forEach((stage, index) => {
    const prefix = "game.stages[" + index + "].";
    add(prefix + "title", stage.title);
    if (stage.kind === "lake") return;
    add(prefix + "platform.inspectLabel", stage.platform?.inspectLabel);
    add(prefix + "item.name", stage.item?.name);
    for (const key of ["closedLabel", "openLabel", "actionLabel"]) add(prefix + "target." + key, stage.target?.[key]);
    for (const key of ["start", "revealed", "carrying", "completed", "inspectTip", "collectTip", "applyTip", "exitTip"]) {
      add(prefix + "messages." + key, stage.messages?.[key]);
    }
  });
  return fields;
}

function pack(fields) {
  const batches = [];
  let batch = [], chars = 0;
  for (const field of fields) {
    if (batch.length >= MAX_FIELDS || chars + field.text.length > MAX_CHARS ||
        Buffer.byteLength(JSON.stringify({ fields: [...batch, field] })) > MAX_BYTES) {
      batches.push(batch);
      batch = [];
      chars = 0;
    }
    batch.push(field);
    chars += field.text.length;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

export async function moderatePublication(fields, fetchModeration = fetch) {
  const port = process.env.IGROLET_MOD_PORT ?? "8787";
  if (!/^[0-9]{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw unavailable();

  const flagged = new Set();
  for (const field of fields) {
    try {
      checkText(field.text, 2000);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      flagged.add(field.path);
    }
  }
  // Explicit local rules (including links and contacts) also fail closed.
  if (flagged.size) throw rewrite([...flagged]);
  for (const batch of pack(fields)) {
    let result;
    try {
      const response = await fetchModeration("http://127.0.0.1:" + port + "/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields: batch }),
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
      });
      if (!response.ok) throw unavailable();
      result = await response.json();
    } catch {
      throw unavailable();
    }
    if (typeof result?.allowed !== "boolean" || !Array.isArray(result.results) || result.results.length !== batch.length) {
      throw unavailable();
    }
    const expected = new Set(batch.map(({ path }) => path));
    let rejected = false;
    for (const row of result.results) {
      if (!expected.delete(row?.path) || (row.decision !== "allow" && row.decision !== "rewrite")) throw unavailable();
      if (row.decision === "rewrite") {
        flagged.add(row.path);
        rejected = true;
      }
    }
    if (expected.size || result.allowed === rejected) throw unavailable();
  }
  if (flagged.size) throw rewrite([...flagged]);
}
