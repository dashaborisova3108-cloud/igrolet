import http from "node:http";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { generateGame } from "./gemini.mjs";
import { validateWalkGame } from "../shared/walk/validate-walk-game.ts";
import { validateSpaceGame } from "../shared/space/validate-space-game.ts";
import { artStyleId, isArtStyleId } from "../shared/art-style.ts";
import { isArtBrief, productionArtDirection } from "../shared/art-brief.ts";
import { world } from "../shared/walk/walk-game.ts";
import { createDraft, getDraft, updateDraft, DraftError } from "./drafts.mjs";
import { StorageError } from "./supabase.mjs";

import { ApiError, checkText } from "./hero-errors.mjs";
import { geminiHero, heroHandler } from "./hero.mjs";
import { cloudflareHero, cloudflareScene, cloudflareStoryItem } from "./cloudflare-hero.mjs";
import { cutout } from "./hero-png.mjs";
import { readHeroPng, saveHeroPng } from "./hero-storage.mjs";
import {
  requireWalkDraft,
  requireDraftHeroImage,
  registerDraftHeroImage,
} from "./hero-access.mjs";
import { publicationHttp } from "./publication-http.mjs";
import { createArtQueue } from "./art-queue.mjs";

const imageProvider = process.env.HERO_IMAGE_PROVIDER ?? "gemini";
const drawHero = imageProvider === "cloudflare"
  ? cloudflareHero()
  : imageProvider === "gemini"
    ? geminiHero()
    : async () => {
        throw new ApiError(503, "HERO_IMAGE_NOT_CONFIGURED", "Указан неизвестный провайдер картинок.");
      };


const drawScene = cloudflareScene();
const drawStoryItem = cloudflareStoryItem();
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

const templates = {
  "walk-v1": {
    path: new URL("../shared/walk/walk-example.json", import.meta.url),
    validate: validateWalkGame,
  },
  "space-v1": {
    path: new URL("../shared/space/space-v1-example.json", import.meta.url),
    validate: validateSpaceGame,
  },
};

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
  if (await publicationHttp(req, res, pathname)) return;

  if (req.method === "GET" && pathname === "/api/health") {
    return send(res, 200, { ok: true, mode: "gemini", yodaRoutes: !!yodaQueue });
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

  const isSceneRequest = pathname === "/api/backgrounds/generate";
  const isItemRequest = pathname === "/api/items/generate";
  if (req.method === "POST" && (pathname === "/api/heroes/generate" || isSceneRequest || isItemRequest)) {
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
      if (isSceneRequest || isItemRequest) {
        const draft = await requireWalkDraft(body.draftId, token);
        if (imageProvider !== "cloudflare" || process.env.ENABLE_HERO_IMAGE_GENERATION !== "1") {
          return error(res, 503, "ART_DISABLED", "Генерация изображений пока выключена.");
        }
        const idea = checkText(draft.idea, 2000);
        const brief = isArtBrief(draft.game?.artBrief) ? draft.game.artBrief : undefined;
        let prompt;
        let layout;
        if (isItemRequest) {
          const index = body.stageIndex;
          if (index !== 0 && index !== 1) {
            return error(res, 400, "INVALID_STAGE_INDEX", "Выбери первую или вторую сцену.");
          }
          const stage = draft.game?.stages?.[index];
          const role = body.role ?? "item";
          if (role !== "item" && role !== "target" && (role !== "platform" || index !== 0)) {
            return error(res, 400, "INVALID_ART_ROLE", "Неизвестный объект сцены.");
          }
          const title = checkText(stage?.title, 100);
          if (brief) {
            const subject = role === "item" ? brief["item" + index] : role === "platform" ? brief.platform : index === 0 ? brief.exit : brief.target;
            prompt = checkText(subject, 230);
            layout = { role: role === "target" && index === 0 ? "exit" : role };
          } else {
            if (role === "item") {
              prompt = "Only draw this item: " + checkText(stage?.item?.name, 240);
            } else if (role === "platform") {
              prompt = "Draw one LOW, WIDE and flat-topped object to inspect and jump over. Identify the object from this label: " +
                checkText(stage?.platform?.inspectLabel, 240);
            } else {
              prompt = "Draw the themed " + (index === 0 ? "upright exit or gate" : "goal object") +
                " mentioned in this label: " + checkText(stage?.target?.closedLabel, 240);
            }
            prompt += ". Scene: " + title + ". Story context: " + idea + ". Do not draw any words.";
          }
        } else {
          const index = body.stageIndex ?? 0;
          if (index !== 0 && index !== 1) {
            return error(res, 400, "INVALID_STAGE_INDEX", "Выбери первую или вторую сцену.");
          }
          const description = body.description === undefined ? "" : checkText(body.description);
          const setting = index === 1
            ? "Second scene: " + checkText(draft.game?.stages?.[1]?.title, 100) + ". Original game idea: " + idea
            : idea;
          prompt = brief
            ? checkText(brief["background" + index], 230)
            : description ? "Game idea: " + setting + ". Scene setting (takes precedence): " + description : setting;
          if (brief) {
            const floorY = draft.game?.stages?.[index]?.floorY;
            const safeFloor = Number.isFinite(floorY) ? floorY : (index === 0 ? 380 : 364);
            layout = {
              floor: Math.round(safeFloor / world.height * 100),
              foreground: [brief["item" + index], ...(index === 0 ? [brief.platform, brief.exit] : [brief.target])]
                .map((subject) => checkText(subject, 230)),
            };
          }
        }

        const style = productionArtDirection(brief, draft.game?.artStyleId, idea);
        const rendered = await queueArt(() => isItemRequest
          ? drawStoryItem(prompt, undefined, style, layout)
          : drawScene(prompt, undefined, style, layout));
          let png = rendered;
          if (isItemRequest) {
            try {
              png = cutout(rendered);
            } catch {
              return error(res, 502, "ITEM_CUTOUT_FAILED", "Не удалось отделить предмет от фона. Старая картинка осталась.");
            }
          }
          const { imagePath } = await saveHeroPng(png);
          await registerDraftHeroImage(draft, imagePath);
          res.writeHead(200, {
            "Content-Type": "image/png",
            "Content-Length": png.length,
            "X-Game-Art-Path": imagePath,
            "X-Content-Type-Options": "nosniff",
          });
          return res.end(png);
      }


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

      if (process.env.ENABLE_HERO_IMAGE_GENERATION !== "1") {
        return error(
          res,
          503,
          "HERO_GENERATION_DISABLED",
          "Генерация картинок отключена.",
        );
      }

      const brief = isArtBrief(draft.game?.artBrief) ? draft.game.artBrief : undefined;
      const description = body.referencePath ? checkText(body.description, 310) : brief?.hero ?? body.description;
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

    const config = templates[templateId];
    const raw = JSON.parse(
      (await readFile(config.path, "utf8")).replace(/^\uFEFF/, ""),
    );
    const sourceGame = raw.game ?? raw;
    // The lake is a deliberately built-in demo. User-created stories use
    // two connected, customizable stages and finish on their own second stage.
    const templateGame = templateId === "walk-v1" && Array.isArray(sourceGame.stages)
      ? { ...sourceGame, stages: sourceGame.stages.slice(0, 2), artStyleId: artStyleId(body.artStyleId) }
      : sourceGame;

    if (raw.templateId !== undefined && raw.templateId !== templateId) {
      throw new Error("Идентификатор файла шаблона не совпадает с выбранным");
    }

    // Не вызываем ИИ, если исходный шаблон уже невалиден.
    const templateValidation = config.validate(templateGame);

    if (!templateValidation.ok) {
      console.error(
        `Ошибка шаблона ${templateId}: ${templateValidation.path}: ${templateValidation.message}`,
      );

      return error(
        res,
        500,
        "INVALID_TEMPLATE",
        "Исходный шаблон игры не прошёл проверку.",
      );
    }

    const result = await generateGame(
      { templateId, game: templateGame },
      safeIdea,
      themeId,
    );

    const validation = config.validate(result.game);

    if (!validation.ok) {
      console.error(
        `Сгенерированная игра ${templateId} не прошла проверку: ${validation.path}: ${validation.message}`,
      );

      return error(
        res,
        500,
        "INVALID_GENERATED_GAME",
        "Сгенерированная игра не прошла проверку.",
      );
    }

    return send(res, 200, {
      templateId,
      game: validation.game,
    });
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
  console.log("Текст: Gemini. Иллюстрации: " + imageProvider + ". Публикация: общий каталог.");
  console.log("Шаблоны: walk-v1 и space-v1.");
  console.log("Валидаторы подключены до и после генерации.");
  console.log("Черновики: POST /api/drafts и GET /api/drafts/:id.");
});
