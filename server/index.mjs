import http from "node:http";
import { readFile } from "node:fs/promises";
import { generateGame } from "./gemini.mjs";
import { validateWalkGame } from "../shared/walk/validate-walk-game.ts";
import { validateSpaceGame } from "../shared/space/validate-space-game.ts";
import { createDraft, getDraft, updateDraft, DraftError, } from "./drafts.mjs";
import { StorageError } from "./supabase.mjs";

const PORT = 3001;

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
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, X-Edit-Token",
  );

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(req.url, "http://localhost").pathname;

  if (req.method === "GET" && pathname === "/api/health") {
    return send(res, 200, { ok: true, mode: "gemini" });
  }

  const draftMatch = /^\/api\/drafts\/([^/]+)$/.exec(pathname);
  const isDraftCreate =
    req.method === "POST" && pathname === "/api/drafts";
    const isDraftRead =
    req.method === "GET" && draftMatch !== null;
  const isDraftUpdate =
    req.method === "PUT" && draftMatch !== null;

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

  if (req.method !== "POST" || pathname !== "/api/games/generate") {
    return error(res, 404, "NOT_FOUND", "Адрес не найден.");
  }

  if (!req.headers["content-type"]?.includes("application/json")) {
    return error(
      res,
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Отправьте данные в формате application/json.",
    );
  }

  try {
    const chunks = [];
    let size = 0;

    for await (const chunk of req) {
      size += chunk.length;

      if (size > 16_384) {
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

    const themeId = body.themeId?.trim();
    const templateId =
      body.templateId ?? (themeId === "space" ? "space-v1" : "walk-v1");

    if (themeId === "space" && templateId !== "space-v1") {
      return error(
        res,
        400,
        "TEMPLATE_THEME_MISMATCH",
        "Для космической темы нужен шаблон space-v1.",
      );
    }

    const config = templates[templateId];
    const raw = JSON.parse(
      (await readFile(config.path, "utf8")).replace(/^\uFEFF/, ""),
    );
    const templateGame = raw.game ?? raw;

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
      body.idea.trim(),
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
  console.log("Режим GEMINI: генерация текстов, картинки из шаблона.");
  console.log("Шаблоны: walk-v1 и space-v1.");
  console.log("Валидаторы подключены до и после генерации.");
  console.log("Черновики: POST /api/drafts и GET /api/drafts/:id.");
});