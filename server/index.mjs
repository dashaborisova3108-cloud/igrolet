import http from "node:http";
import {fileURLToPath} from 'node:url';
import { readFile } from "node:fs/promises";
import { generateGame } from "./gemini.mjs";
import { validateWalkGame } from "../shared/walk/validate-walk-game.ts";

const PORT = Number(process.env.PORT || 3001);
const codex = process.env.GENERATION_MODE === 'codex';
const covers = codex && process.env.IGROLET_COVERS === "1" ? await import("./codex/covers.mjs") : null;
const queue = codex ? (await import('./codex/queue.mjs')).createQueue({
  file: process.env.IGROLET_DB || fileURLToPath(new URL('./.local/jobs.sqlite', import.meta.url)),
  onReady: covers?.scheduleCover,
  workerKey: process.env.IGROLET_WORKER_KEY,
  createKey: process.env.IGROLET_CREATE_KEY,
}) : null;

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
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Igrolet-Create");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(req.url, "http://localhost").pathname;

  const cover=pathname.match(/^\/api\/covers\/([a-f0-9-]{36})\.png$/);
  if(covers && cover && ['HEAD','GET'].includes(req.method))return covers.serveCover(cover[1],req,res);
  if (req.method === "GET" && pathname === "/api/health") {
    return send(res, 200, { ok: true, mode: queue ? "queue" : "direct" });
  }

  if (!queue && (req.method !== "POST" || pathname !== "/api/games/generate")) {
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
    if (queue && req.method === 'GET') return send(res, ...queue.handle(req.method, pathname, req.headers));
    const chunks = [];
    let size = 0;

    for await (const chunk of req) {
      size += chunk.length;

      if (size > (queue && pathname.startsWith('/api/worker/') ? 768_000 : 16_384)) {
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

    if (queue) return send(res, ...queue.handle(req.method, pathname, req.headers, body));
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
    if (queue && err.status) return error(res, err.status, err.code, err.message);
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
  console.log(queue ? 'Очередь Codex с проверкой игры' : 'Режим Gemini с проверкой WalkGame');
});
