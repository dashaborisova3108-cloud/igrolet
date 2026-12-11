import http from "node:http";
import { readFile } from "node:fs/promises";
import { generateGame } from "./gemini.mjs";
import { validateWalkGame } from "../shared/walk/validate-walk-game.ts";

const PORT = 3001;

const mockPath = new URL(
  "../shared/mocks/generate-success.json",
  import.meta.url,
);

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

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(req.url, "http://localhost").pathname;

  if (req.method === "GET" && pathname === "/api/health") {
    return send(res, 200, { ok: true, mode: "gemini" });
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
          body.themeId.length > 100))
    ) {
      return error(
        res,
        400,
        "INVALID_REQUEST",
        "Введите идею до 2000 символов. Тема должна быть строкой.",
      );
    }

    // Берём рабочую структуру игры из шаблона.
    // Gemini меняет только разрешённые текстовые поля.
    const template = JSON.parse(await readFile(mockPath, "utf8"));

    const result = await generateGame(
      template,
      body.idea.trim(),
      body.themeId?.trim(),
    );

    const validation = validateWalkGame(result.game);

    if (!validation.ok) {
      console.error(
        `Сгенерированная игра не прошла проверку: ${validation.path}: ${validation.message}`,
      );

      return error(
        res,
        500,
        "INVALID_GENERATED_GAME",
        "Сгенерированная игра не прошла проверку.",
      );
    }

    return send(res, 200, result);
  } catch (err) {
    console.error("Ошибка тестового сервера:", err.message);

    return error(
      res,
      500,
      "GENERATION_FAILED",
      "Не получилось создать игру. Попробуй ещё раз.",
      true,
    );
  }
});

server.requestTimeout = 15_000;

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Сервер: http://127.0.0.1:${PORT}`);
  console.log("Режим GEMINI: генерация текстов, картинки из шаблона.");
  console.log(
    "Валидатор WalkGame подключён: игра проверяется после генерации.",
  );
});
