import { randomUUID } from "node:crypto";
import { validateDraftInput, getDraft, DraftError } from "./drafts.mjs";
import { databaseRequest } from "./supabase.mjs";
import { ApiError } from "./hero-errors.mjs";
import { moderatePublication, visibleFields } from "./moderation.mjs";

const table = "igrolet_publications";
const privateArt = /^\/api\/hero-art\/([a-f0-9]{64})\.png$/;
const staticArt = /^\/quest-art\/[a-z0-9][a-z0-9._-]{0,100}\.(?:png|jpe?g|webp|svg)$/i;
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function invalid(message) {
  return new ApiError(422, "INVALID_GAME", message);
}

function collectArtwork(game) {
  const fields = [];
  function add(owner, names) {
    if (owner) for (const name of names) if (owner[name] !== undefined) fields.push({ owner, name });
  }
  add(game.hero, ["walkSheet", "customSprite", "neutralFace", "blinkSheet", "crouchPose", "happyPose", "portrait"]);
  for (const stage of game.stages) {
    if (stage.kind === "lake") continue;
    add(stage, ["background"]);
    add(stage.item, ["image"]);
    add(stage.platform, ["image"]);
    add(stage.target, ["closedImage", "openImage"]);
  }
  return fields;
}

async function verifyPrivateArtwork(hashes, draftId, token) {
  if (!hashes.length) return;
  await getDraft(draftId, token);
  const rows = await databaseRequest("hero_assets", {
    query: {
      select: "hash",
      draft_id: "eq." + draftId,
      hash: "in.(" + hashes.join(",") + ")",
      limit: hashes.length,
    },
  });
  const found = new Set(rows.map(({ hash }) => hash));
  if (hashes.some((hash) => !found.has(hash))) {
    throw new ApiError(404, "ARTWORK_NOT_FOUND", "Картинка не найдена в этом черновике.");
  }
}

export async function publishGame(body, { draftId, token, makeCover } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => !["title", "idea", "themeId", "authorNickname", "game"].includes(key))) {
    throw invalid("Проверь данные игры.");
  }
  const authorNickname = typeof body.authorNickname === "string" ? body.authorNickname.trim() : "";
  if (authorNickname.length < 2 || authorNickname.length > 20) {
    throw invalid("Ник должен содержать от 2 до 20 символов.");
  }

  let input;
  try {
    input = validateDraftInput({
      title: body.title, idea: body.idea, themeId: body.themeId,
      game: body.game, templateId: "walk-v1",
    });
  } catch (error) {
    if (error instanceof DraftError) throw invalid(error.message);
    throw error;
  }

  const game = structuredClone(input.game);
  delete game.artBrief; // visual generation instructions are private draft metadata
  const artwork = collectArtwork(game);
  const bindings = [];
  for (const { owner, name } of artwork) {
    const value = owner[name];
    const match = typeof value === "string" && privateArt.exec(value);
    if (match && match[0] === value) {
      bindings.push({ owner, name, hash: match[1] });
    } else if (typeof value !== "string" || staticArt.exec(value)?.[0] !== value) {
      throw invalid("Недопустимый путь к картинке. Сначала сохрани её в черновике.");
    }
  }
  const hashes = [...new Set(bindings.map(({ hash }) => hash))];
  await verifyPrivateArtwork(hashes, draftId, token);

  const id = randomUUID();
  const publishedAt = new Date().toISOString();
  const snapshot = {
    id, publishedAt, title: input.title, idea: input.idea, themeId: input.themeId,
    authorNickname, heroName: game.hero.name, game,
  };
  await moderatePublication(visibleFields(snapshot));

  if (makeCover && privateArt.test(game.stages[0].background) && privateArt.test(game.hero.customSprite)) {
    try {
      const path = await makeCover(snapshot);
      const hash = privateArt.exec(path)?.[1];
      if (!hash) throw new Error("Missing cover image");
      if (!hashes.includes(hash)) hashes.push(hash);
      snapshot.coverBackground = "/api/public-art/" + id + "/" + hash + ".png";
    } catch (error) {
      console.warn("Using scene art for the cover:", error.code || error.name);
    }
  }
  for (const { owner, name, hash } of bindings) {
    owner[name] = "/api/public-art/" + id + "/" + hash + ".png";
  }
  const rows = await databaseRequest(table, {
    method: "POST",
    query: { select: "snapshot" },
    body: { id, published_at: publishedAt, snapshot, art_hashes: hashes },
  });
  if (rows.length !== 1 || rows[0]?.snapshot?.id !== id) {
    throw new ApiError(503, "PUBLICATION_STORAGE_UNAVAILABLE", "Не удалось подтвердить публикацию.");
  }
  return { publishedGame: rows[0].snapshot };
}

export async function listPublishedGames() {
  const rows = await databaseRequest(table, {
    query: { select: "snapshot", order: "published_at.desc,id.desc", limit: 40 },
  });
  return { games: rows.map(({ snapshot }) => snapshot) };
}

export async function getPublishedGame(id) {
  if (!idPattern.test(id)) return null;
  const rows = await databaseRequest(table, {
    query: { select: "snapshot", id: "eq." + id, limit: 1 },
  });
  return rows[0]?.snapshot ?? null;
}

export async function isPublishedArtwork(id, hash) {
  if (!idPattern.test(id) || !/^[a-f0-9]{64}$/.test(hash)) return false;
  const rows = await databaseRequest(table, {
    query: { select: "id", id: "eq." + id, art_hashes: "cs.{" + hash + "}", limit: 1 },
  });
  return rows.length === 1;
}
