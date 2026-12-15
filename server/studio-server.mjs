import http from "node:http";
import { fileURLToPath } from "node:url";
import { isArtStyleId } from "../shared/art-style.ts";
import { isArtBrief, productionArtDirection } from "../shared/art-brief.ts";
import { createDraft, getDraft, updateDraft, DraftError } from "./drafts.mjs";
import { StorageError } from "./supabase.mjs";

import { ApiError, checkText } from "./hero-errors.mjs";
import { heroHandler } from "./hero.mjs";
import { readHeroPng, saveHeroPng } from "./hero-storage.mjs";
import {
  requireWalkDraft,
  requireDraftHeroImage,
  registerDraftHeroImage,
} from "./hero-access.mjs";
import {projectHttp} from "./studio/project-http.mjs";
import { publicationHttp } from "./publication-http.mjs";
import { createArtQueue } from "./art-queue.mjs";

import { createCodexWorkshop } from "./codex/workshop.mjs";
import { qwenWorkshopPlan } from "./codex/qwen-plan.mjs";
import { codexHero } from "./codex/hero-draw.mjs";
import { moderatePublication } from "./moderation.mjs";

const hybrid = process.env.GENERATION_MODE === "qwen-codex";
const workshop = hybrid ? createCodexWorkshop(process.env.IGROLET_CREATE_KEY, {
  planStory:qwenWorkshopPlan, rulesEnabled:process.env.IGROLET_RULES === "1", publicCreation:false, manualArtReview:true, economicalArt:true,
}) : null;
const creationPaths = new Set(["/api/games/generate","/api/heroes/generate","/api/backgrounds/generate","/api/items/generate"]);
const drawHero = codexHero();
const queueArt = createArtQueue({ maxStarts: 8 });
const drawViaQueue = (...args) => queueArt(() => drawHero(...args));


const generateHero = heroHandler(
  { sprite: readHeroPng, saveSprite: saveHeroPng },
  drawViaQueue,
  { keepBackground: false, ownThrottle: false },
);

const PORT = Number(process.env.PORT ?? 3001);
const yodaQueue = process.env.IGROLET_YODA_ROUTES === "1"
  ? (await import("./codex/queue.mjs")).createQueue({
      file: process.env.IGROLET_DB ?? fileURLToPath(new URL("./.local/yoda.sqlite", import.meta.url)),
      createKey: process.env.IGROLET_CREATE_KEY,
      workerKey: process.env.IGROLET_WORKER_KEY,
    })
  : null;

const allowedOrigins = new Set([
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
]);
const externalOrigin = process.env.IGROLET_ALLOWED_ORIGIN;
if (externalOrigin) {
  const valid = new URL(externalOrigin);
  if (valid.protocol !== "https:" || valid.origin !== externalOrigin || valid.username || valid.password) {
    throw new Error("IGROLET_ALLOWED_ORIGIN должен быть точным HTTPS origin без пути.");
  }
  allowedOrigins.add(externalOrigin);
}

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(data));
}

function error(res, status, code, message, retryable = false) {
  send(res, status, {
    error: { code, message, retryable },
  });
}

const directorCatalog = projectHttp();
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;

  if (origin && !allowedOrigins.has(origin)) {
    return error(
      res,
      403,
      "ORIGIN_NOT_ALLOWED",
      "Этот адрес интерфейса пока не разрешён.",
    );
  }

  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Edit-Token, X-Draft-Id, X-Igrolet-Create");
  res.setHeader("Access-Control-Expose-Headers", "X-Game-Art-Path");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(req.url, "http://localhost").pathname;
  if (await directorCatalog(req,res)) return;
  if (await publicationHttp(req, res, pathname)) return;

  if (req.method === "GET" && pathname === "/api/health") {
    return send(res, 200, { ok: true, mode: hybrid ? "qwen-codex" : "catalog", creationEnabled:hybrid, yodaRoutes: !!yodaQueue });
  }

  const jobMatch = /^\/api\/workshop\/jobs\/([0-9a-f-]{36})$/.exec(pathname);
  if (req.method === "GET" && jobMatch && workshop) {
    res.setHeader("Cache-Control", "no-store");
    try {
      return send(res, 200, workshop.get(jobMatch[1], req.headers["x-igrolet-create"]));
    } catch (problem) {
      if (problem instanceof ApiError) return error(res, problem.status, problem.code, problem.message);
      return error(res, 500, "WORKSHOP_JOB_ERROR", "Не удалось проверить статус игры.", true);
    }
  }

  if (req.method === "POST" && creationPaths.has(pathname)) {
    if (!workshop) return error(res, 503, "CREATION_UNAVAILABLE", "Создание новых игр пока недоступно. Готовые игры есть в каталоге.");
    try {
      workshop.authorize(req.headers["x-igrolet-create"]);
    } catch (problem) {
      return error(res, problem.status, problem.code, problem.message);
    }
    if (pathname === "/api/backgrounds/generate" || pathname === "/api/items/generate") {
      return error(res, 503, "ART_DISABLED", "Фоны и предметы рисуются вместе с новой игрой.");
    }
  }

  const isYodaRequest = pathname === "/api/yoda-routes" ||
    pathname.startsWith("/api/jobs/") || pathname.startsWith("/api/worker/");
  if (isYodaRequest && !yodaQueue) {
    return error(res, 503, "YODA_DISABLED", "Мастерская маршрутов Йоды ещё не запущена.");
  }

  if (req.method === "GET" && pathname.startsWith("/api/hero-art/")) {
    res.setHeader("Cache-Control", "private, no-store");

    try {
      const url = new URL(req.url, "http://localhost");
      await requireDraftHeroImage(
        url.searchParams.get("draftId"),
        req.headers["x-edit-token"],
        pathname,
      );

      const png = await readHeroPng(pathname);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": png.length,
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(png);
    } catch (err) {
      if (err instanceof DraftError || err instanceof ApiError) {
        return error(res, err.status, err.code, err.message);
      }
      if (err instanceof StorageError) {
        return error(
          res,
          503,
          "STORAGE_UNAVAILABLE",
          "Хранилище недоступно.",
          true,
        );
      }
      return error(
        res,
        500,
        "HERO_PREVIEW_FAILED",
        "Не удалось показать героя.",
      );
    }
  }

  const draftMatch = /^\/api\/drafts\/([^/]+)$/.exec(pathname);
  const isDraftCreate = req.method === "POST" && pathname === "/api/drafts";
  const isDraftRead = req.method === "GET" && draftMatch !== null;
  const isDraftUpdate = req.method === "PUT" && draftMatch !== null;

  if (isDraftCreate || isDraftRead || isDraftUpdate) {
    // Черновики и токены не должны кэшироваться.
    res.setHeader("Cache-Control", "no-store");

    try {
      if (isDraftRead) {
        const result = await getDraft(
          draftMatch[1],
          req.headers["x-edit-token"],
        );

        return send(res, 200, result);
      }

      const contentType = req.headers["content-type"]
        ?.split(";")[0]
        .trim()
        .toLowerCase();

      if (contentType !== "application/json") {
        return error(
          res,
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          "Отправьте данные в формате application/json.",
        );
      }

      const chunks = [];
      let size = 0;

      // Для черновиков отдельный лимит — 128 КиБ.
      // Загрузка файлов и сохранение cover пока не подключены.
      for await (const chunk of req) {
        size += chunk.length;

        if (size > 131_072) {
          return error(
            res,
            413,
            "REQUEST_TOO_LARGE",
            "Черновик слишком большой. Максимум — 128 КиБ.",
          );
        }

        chunks.push(chunk);
      }

      let body;

      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return error(res, 400, "INVALID_JSON", "Некорректный JSON.");
      }

      if (isDraftUpdate) {
        const result = await updateDraft(
          draftMatch[1],
          req.headers["x-edit-token"],
          body,
        );

        return send(res, 200, result);
      }

      const result = await createDraft(body);

      return send(res, 201, result);
    } catch (err) {
      if (err instanceof DraftError) {
        return error(res, err.status, err.code, err.message);
      }

      if (err instanceof StorageError) {
        return error(
          res,
          err.status,
          "STORAGE_UNAVAILABLE",
          "Хранилище временно недоступно.",
          true,
        );
      }

      // Не выводим содержимое черновика, токены или ключи.
      console.error("Неожиданная ошибка обработки черновика.");

      return error(
        res,
        500,
        "DRAFT_OPERATION_FAILED",
        "Не получилось обработать черновик.",
      );
    }
  }

  if (req.method === "POST" && pathname === "/api/heroes/generate") {
    res.setHeader("Cache-Control", "no-store");

    try {
      const type = req.headers["content-type"]
        ?.split(";")[0]
        .trim()
        .toLowerCase();
      if (type !== "application/json") {
        return error(
          res,
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          "Нужен application/json.",
        );
      }

      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8192) {
          return error(
            res,
            413,
            "REQUEST_TOO_LARGE",
            "Запрос слишком большой.",
          );
        }
        chunks.push(chunk);
      }

      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return error(res, 400, "INVALID_JSON", "Некорректный JSON.");
      }

      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return error(res, 400, "INVALID_HERO_REQUEST", "Нужен объект запроса.");
      }

      const token = req.headers["x-edit-token"];
      const draft =
        body.referencePath == null
          ? await requireWalkDraft(body.draftId, token)
          : (
              await requireDraftHeroImage(
                body.draftId,
                token,
                body.referencePath,
              )
            ).draft;

      const brief = isArtBrief(draft.game?.artBrief) ? draft.game.artBrief : undefined;
      const description = body.referencePath ? checkText(body.description, 310) : brief?.hero ?? body.description;
      await moderatePublication([{path:"hero",text:checkText(description,310)}]);
      const { imagePath, backgroundRemoved } = await generateHero({
        description: body.referencePath && brief ? brief.hero.slice(0, 170) + ". EDIT ONLY: " + description : description,
        referencePath: body.referencePath,
      }, undefined, productionArtDirection(brief, draft.game?.artStyleId, checkText(draft.idea, 2000)));

      const result = await registerDraftHeroImage(draft, imagePath);
      return send(res, 201, { ...result, backgroundRemoved });
    } catch (err) {
      if (err instanceof DraftError || err instanceof ApiError) {
        return error(res, err.status, err.code, err.message, ["ART_BUSY", "HERO_BUSY", "HERO_TEMPORARY"].includes(err.code));
      }
      if (err instanceof StorageError) {
        return error(
          res,
          503,
          "STORAGE_UNAVAILABLE",
          "Хранилище недоступно.",
          true,
        );
      }
      return error(
        res,
        500,
        isItemRequest ? "ITEM_OPERATION_FAILED" : isSceneRequest ? "BACKGROUND_OPERATION_FAILED" : "HERO_OPERATION_FAILED",
        isItemRequest ? "Не удалось нарисовать предмет." : isSceneRequest ? "Не удалось создать фон." : "Не удалось создать героя.",
      );
    }
  }

  if (!isYodaRequest && (req.method !== "POST" || pathname !== "/api/games/generate")) {
    return error(res, 404, "NOT_FOUND", "Адрес не найден.");
  }

  if (req.method !== "GET" && !req.headers["content-type"]?.includes("application/json")) {
    return error(
      res,
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Отправьте данные в формате application/json.",
    );
  }

  try {
    if (isYodaRequest && req.method === "GET") {
      return send(res, ...yodaQueue.handle(req.method, pathname, req.headers));
    }
    const chunks = [];
    let size = 0;

    for await (const chunk of req) {
      size += chunk.length;

      if (size > (isYodaRequest && pathname.startsWith("/api/worker/") ? 262_144 : 16_384)) {
        return error(res, 413, "REQUEST_TOO_LARGE", "Запрос слишком большой.");
      }

      chunks.push(chunk);
    }

    let body;

    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return error(res, 400, "INVALID_JSON", "Некорректный JSON.");
    }

    if (isYodaRequest) return send(res, ...yodaQueue.handle(req.method, pathname, req.headers, body));

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      typeof body.idea !== "string" ||
      !body.idea.trim() ||
      body.idea.length > 2000 ||
      (body.themeId !== undefined &&
        (typeof body.themeId !== "string" ||
          !body.themeId.trim() ||
          body.themeId.length > 100)) ||
      (body.templateId !== undefined &&
        body.templateId !== "walk-v1" &&
        body.templateId !== "space-v1")
    ) {
      return error(
        res,
        400,
        "INVALID_REQUEST",
        "Введите идею до 2000 символов. Тема должна быть строкой, шаблон — walk-v1 или space-v1.",
      );
    }

    if (body.artStyleId !== undefined && !isArtStyleId(body.artStyleId)) {
      return error(res, 400, "INVALID_ART_STYLE", "Выбери один из доступных стилей.");
    }


    const themeId = body.themeId?.trim();
    const templateId =
      body.templateId ?? (themeId === "space" ? "space-v1" : "walk-v1");

    const safeIdea = checkText(body.idea, 2000);

    if (!workshop || templateId !== "walk-v1") {
      return error(res, 400, "HYBRID_WALK_ONLY", "В этой мастерской создаются двухсценные квесты.");
    }
    await moderatePublication([{path:"idea",text:safeIdea}]);
    res.setHeader("Cache-Control", "no-store");
    return send(res, 202, workshop.start({idea:safeIdea,themeId},req.headers["x-igrolet-create"]));
  } catch (err) {
    if (isYodaRequest && Number.isInteger(err?.status)) {
      return error(res, err.status, err.code, err.message);
    }
    if (err instanceof ApiError) return error(res, err.status, err.code, err.message);
    console.error(
      "Ошибка тестового сервера:",
      err instanceof Error ? err.message : "Неизвестная ошибка",
    );

    return error(
      res,
      500,
      "GENERATION_FAILED",
      "Не получилось создать игру. Попробуй ещё раз.",
      true,
    );
  }
});

// Срок получения входящего HTTP-запроса, не таймаут генерации.
server.requestTimeout = 15_000;

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Сервер: http://127.0.0.1:${PORT}`);
  console.log(hybrid ? "Сюжет: Qwen. Рисунки: Codex. Публикация: общий каталог." : "Режим каталога. Генерация выключена.");
  console.log("Шаблоны: walk-v1 и space-v1.");
  console.log("Валидаторы подключены до и после генерации.");
  console.log("Черновики: POST /api/drafts и GET /api/drafts/:id.");
});
