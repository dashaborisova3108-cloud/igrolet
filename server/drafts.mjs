import { related } from "../shared/intent.ts";
import { isIntent } from "../shared/rules.ts";
import { randomBytes, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { databaseRequest } from "./supabase.mjs";
import { validateWalkGame } from "../shared/walk/validate-walk-game.ts";
import { validateSpaceGame } from "../shared/space/validate-space-game.ts";

export class DraftError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "DraftError";
    this.status = status;
    this.code = code;
  }
}

const themes = JSON.parse(
  await readFile(new URL("../shared/themes.json", import.meta.url), "utf8"),
);
const themeIds = new Set(themes.map((theme) => theme.id));

const rawWalk = JSON.parse(
  (await readFile(
    new URL("../shared/walk/walk-example.json", import.meta.url),
    "utf8",
  )).replace(/^\uFEFF/, ""),
);
const walkTemplate = rawWalk.game ?? rawWalk;

const draftColumns = [
  "id",
  "template_id",
  "idea",
  "theme_id",
  "title",
  "game",
  "revision",
  "updated_at",
].join(",");

function invalid(message) {
  throw new DraftError(400, "INVALID_DRAFT", message);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value, maxLength, label) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > maxLength ||
    /[<>\u0000-\u001f\u007f]/u.test(value)
  ) {
    invalid(`Проверь поле «${label}»: от 1 до ${maxLength} символов, без разметки.`);
  }

  return value.trim();
}

function tokenHash(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function requireToken(token) {
  // randomBytes(32).toString("base64url") даёт 43 символа.
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new DraftError(
      401,
      "EDIT_TOKEN_REQUIRED",
      "Нужен токен доступа к черновику.",
    );
  }
}

function requireId(id) {
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    throw new DraftError(400, "INVALID_DRAFT_ID", "Некорректный ID черновика.");
  }
}

function sameJson(left, right) {
  if (left === right) return true;

  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, index) => sameJson(value, right[index]))
    );
  }

  if (!isRecord(left) || !isRecord(right)) return false;

  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();

  return (
    sameJson(leftKeys, rightKeys) &&
    leftKeys.every((key) => sameJson(left[key], right[key]))
  );
}

// Пока сохраняем лес с механикой текущего серверного шаблона.
// Разрешённые тексты могут отличаться, геометрия и предметные связи — нет.
// Это не позволяет передать произвольную физику в проверку проходимости.
function walkMechanics(game) {
  const copy = structuredClone(game);

  delete copy.cover;
  delete copy.rules; // validated by validateWalkGame
  delete copy.artStyleId;
  delete copy.artBrief;

  if (isRecord(copy.hero)) {
    for (const key of [
      "name",
      "walkSheet",
      "neutralFace",
      "blinkSheet",
      "crouchPose",
      "happyPose",
      "portrait",
      "customSprite",
    ]) {
      delete copy.hero[key];
    }
  }

  if (Array.isArray(copy.stages)) {
    for (const stage of copy.stages) {
      if (!isRecord(stage)) continue;

      delete stage.title;
      delete stage.background;
      delete stage.challenge; // validated separately: only predefined challenge variants

      if (isRecord(stage.platform)) {
        delete stage.platform.image;
        delete stage.platform.inspectLabel;
      }

      if (isRecord(stage.item)) {
        delete stage.item.name;
        delete stage.item.image;
      }

      if (isRecord(stage.target)) {
        for (const key of [
          "closedImage",
          "openImage",
          "closedLabel",
          "openLabel",
          "actionLabel",
        ]) {
          delete stage.target[key];
        }
      }

      // Сообщения не меняют физику.
      delete stage.messages;
    }
  }

  return copy;
}

export function validateDraftInput(body) {
  if (!isRecord(body)) invalid("Нужен объект черновика.");

  const allowed = new Set([
    "templateId",
    "idea",
    "themeId",
    "title",
    "game",
  ]);

  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) {
      invalid(`Поле ${key} не принимается при создании черновика.`);
    }
  }

  const idea = text(body.idea, 2000, "Идея");
  const title = text(body.title, 100, "Название");

  const themeId = body.themeId ?? null;

  if (themeId !== null && !themeIds.has(themeId)) {
    invalid("Неизвестная тема.");
  }

  const game = body.game;

  if (!isRecord(game)) invalid("Не передана игра.");

  // Для старых клиентов можно определить шаблон по самой игре.
  const inferredTemplate =
    game.kind === "space"
      ? "space-v1"
      : game.version === 1 && game.kind === undefined
        ? "walk-v1"
        : null;

  const templateId = body.templateId ?? inferredTemplate;

  if (!inferredTemplate || templateId !== inferredTemplate) {
    invalid("Шаблон не соответствует формату игры.");
  }

  // Йода подключается отдельно после переноса рабочей реализации.
  // Наличие проверки route.ts само по себе не означает готовность хранения режима.

  // Сохранение произвольных изображений подключим отдельным шагом:
  // нужны правила путей, лицензий и постоянного хранения.
  if (game.cover !== undefined) {
    invalid("Сохранение cover ещё не подключено. Не удаляй обложку автоматически.");
  }

  let validation;

  if (templateId === "walk-v1") {
    if (
      !Array.isArray(game.stages) ||
      ![2, 3].includes(game.stages.length)
    ) {
      invalid("В лесной игре нужны две или три сцены.");
    }

    const expected = structuredClone(walkTemplate);
    expected.stages = expected.stages.slice(0, game.stages.length);

    if (!sameJson(walkMechanics(game), walkMechanics(expected))) {
      invalid("Изменение механики лесного шаблона пока не поддерживается.");
    }

    validation = validateWalkGame(game);
    if (validation.ok && game.rules && isIntent(game.rules) && !related(idea,game.rules))
      invalid("Целевое действие не совпадает с идеей.");
  } else {
    validation = validateSpaceGame(game);
  }

  if (!validation.ok) {
    invalid(`Игра не прошла проверку: ${validation.path}: ${validation.message}`);
  }

  return {
    templateId,
    idea,
    themeId,
    title,
    game: validation.game,
  };
}

function publicDraft(row) {
  // Явный список: хеш токена не может случайно попасть в ответ.
  return {
    id: row.id,
    templateId: row.template_id,
    idea: row.idea,
    themeId: row.theme_id,
    title: row.title,
    game: row.game,
    revision: row.revision,
    updatedAt: row.updated_at,
  };
}

export async function createDraft(body) {
  const input = validateDraftInput(body);
  const editToken = randomBytes(32).toString("base64url");

  const rows = await databaseRequest("drafts", {
    method: "POST",
    query: { select: draftColumns },
    body: {
      template_id: input.templateId,
      idea: input.idea,
      theme_id: input.themeId,
      title: input.title,
      game: input.game,
      edit_token_hash: tokenHash(editToken),
    },
  });

  if (rows.length !== 1) {
    throw new Error("Неожиданный результат создания черновика");
  }

  return {
    draft: publicDraft(rows[0]),
    editToken,
  };
}

export async function getDraft(id, editToken) {
  requireId(id);
  requireToken(editToken);

  const rows = await databaseRequest("drafts", {
    query: {
      select: draftColumns,
      id: `eq.${id}`,
      edit_token_hash: `eq.${tokenHash(editToken)}`,
      limit: 1,
    },
  });

  // Одинаковый ответ для отсутствующего черновика и неверного токена.
  if (rows.length !== 1) {
    throw new DraftError(
      404,
      "DRAFT_NOT_FOUND",
      "Черновик не найден или недоступен.",
    );
  }

  return { draft: publicDraft(rows[0]) };
}
export async function updateDraft(id, editToken, body) {
  requireId(id);
  requireToken(editToken);

  if (!isRecord(body)) {
    invalid("Нужен объект черновика.");
  }

  const { revision, ...draftInput } = body;

  if (
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    revision >= 2_147_483_647
  ) {
    invalid("Нужна актуальная revision черновика.");
  }

  // Сначала проверяем доступ, затем содержимое новой версии.
  const current = await getDraft(id, editToken);

  if (current.draft.revision !== revision) {
    throw new DraftError(
      409,
      "DRAFT_REVISION_CONFLICT",
      "Черновик уже изменён. Загрузи актуальную версию.",
    );
  }

  const input = validateDraftInput(draftInput);

  const rows = await databaseRequest("drafts", {
    method: "PATCH",
    query: {
      select: draftColumns,
      id: `eq.${id}`,
      edit_token_hash: `eq.${tokenHash(editToken)}`,
      revision: `eq.${revision}`,
    },
    body: {
      template_id: input.templateId,
      idea: input.idea,
      theme_id: input.themeId,
      title: input.title,
      game: input.game,
      revision: revision + 1,
      updated_at: new Date().toISOString(),
    },
  });

  // Условие revision в PATCH защищает и от одновременных запросов.
  if (rows.length === 0) {
    throw new DraftError(
      409,
      "DRAFT_REVISION_CONFLICT",
      "Черновик уже изменён. Загрузи актуальную версию.",
    );
  }

  if (rows.length !== 1) {
    throw new Error("Неожиданный результат изменения черновика");
  }

  return { draft: publicDraft(rows[0]) };
}