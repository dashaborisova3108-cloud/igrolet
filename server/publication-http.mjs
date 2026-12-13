import { publishGame, listPublishedGames, getPublishedGame, isPublishedArtwork } from "./publications.mjs";
import { makeCoverBackground } from "./codex/workshop-art.mjs";
import { readHeroPng } from "./hero-storage.mjs";
import { DraftError } from "./drafts.mjs";
import { StorageError } from "./supabase.mjs";
import { ApiError } from "./hero-errors.mjs";

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function error(res, status, code, message, fields) {
  send(res, status, {
    error: { code, message, retryable: status >= 500, ...(fields ? { fields } : {}) },
  });
}

async function bodyOf(req) {
  if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Нужен application/json.");
  }
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 131_072) throw new ApiError(413, "REQUEST_TOO_LARGE", "Игра слишком большая.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Некорректный JSON.");
  }
}

export async function publicationHttp(req, res, pathname) {
  const publish = req.method === "POST" && pathname === "/api/games/publish";
  const list = req.method === "GET" && pathname === "/api/games";
  const game = req.method === "GET" && /^\/api\/games\/([^/]+)$/.exec(pathname);
  const art = req.method === "GET" && /^\/api\/public-art\/([a-f0-9-]{36})\/([a-f0-9]{64})\.png$/.exec(pathname);
  if (!publish && !list && !game && !art) return false;

  res.setHeader("Cache-Control", "no-store");
  try {
    if (publish) {
      const result = await publishGame(await bodyOf(req), {
        makeCover: process.env.GENERATION_MODE === "codex" ? makeCoverBackground : undefined,
        draftId: req.headers["x-draft-id"],
        token: req.headers["x-edit-token"],
      });
      send(res, 201, result);
    } else if (list) {
      send(res, 200, await listPublishedGames());
    } else if (game) {
      const publishedGame = await getPublishedGame(game[1]);
      if (publishedGame) send(res, 200, { publishedGame });
      else error(res, 404, "GAME_NOT_FOUND", "Игра не найдена.");
    } else if (art) {
      const [, id, hash] = art;
      if (!(await isPublishedArtwork(id, hash))) {
        error(res, 404, "ARTWORK_NOT_FOUND", "Картинка не найдена.");
      } else {
        const png = await readHeroPng("/api/hero-art/" + hash + ".png");
        res.writeHead(200, {
          "Content-Type": "image/png",
          "Content-Length": png.length,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=3600",
        });
        res.end(png);
      }
    }
  } catch (err) {
    if (err instanceof DraftError || err instanceof ApiError) {
      error(res, err.status, err.code, err.message, err.fields);
    } else if (err instanceof StorageError) {
      error(res, 503, "PUBLICATION_STORAGE_UNAVAILABLE", "Хранилище публикаций недоступно. Попробуй позже.");
    } else {
      error(res, 500, "PUBLICATION_FAILED", "Не удалось выполнить операцию с публикацией.");
    }
  }
  return true;
}
