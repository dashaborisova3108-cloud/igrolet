import type { DraftAccess } from "./hero-api";
import type { PublishedGame } from "./types";
import { apiBase as base, apiConnected } from "./api-connection";
import { workshopText } from "../../shared/workshop-text";

export type PublicationFieldError = { path: string; message: string };

export class PublicationError extends Error {
  constructor(message: string, public readonly retryable = false, public readonly fields: PublicationFieldError[] = []) {
    super(message);
  }
}

export const hasPublicationApi = apiConnected;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  if (!hasPublicationApi) {
    throw new PublicationError("Редактор не подключён к общему серверу публикаций.");
  }
  let response: Response;
  try {
    response = await fetch(base + path, { ...init, signal: AbortSignal.timeout(90_000) });
  } catch {
    throw new PublicationError("Сервер публикаций не ответил. Попробуй ещё раз.", true);
  }
  const body = await response.json().catch(() => null);
  if (response.status === 404 && body?.error?.code === "NOT_FOUND" && path === "/api/games") {
    throw new PublicationError("Запущена старая версия сервера. Перезапусти Node и обнови каталог.", true);
  }
  if (!response.ok || !body) {
    const details = body?.error;
    throw new PublicationError(
      details?.message || "Не удалось получить подтверждение от сервера.",
      response.status >= 500 || details?.retryable === true,
      Array.isArray(details?.fields) ? details.fields : [],
    );
  }
  return body as T;
}

function resolveArtwork(game: PublishedGame): PublishedGame {
  if (!base) return game;
  return JSON.parse(JSON.stringify(game, (_key, value: unknown) =>
    typeof value === "string" && /^\/api\/public-art\/[a-f0-9-]{36}\/[a-f0-9]{64}\.png$/.test(value)
      ? base + value : value));
}

export async function publishToCatalog(
  body: Pick<PublishedGame, "title" | "idea" | "themeId" | "authorNickname" | "game">,
  access?: DraftAccess | { jobId: string },
) {
  const {game, ...metadata} = body;
  const queued = access && "jobId" in access && !("kind" in game)
    ? { ...metadata, jobId: access.jobId, edits: Object.fromEntries(workshopText(game).map(field => [field.path, field.text])) }
    : undefined;
  const { publishedGame } = await call<{ publishedGame: PublishedGame }>("/api/games/publish", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(access && "draftId" in access ? { "X-Draft-Id": access.draftId, "X-Edit-Token": access.editToken } : {}),
    },
    body: JSON.stringify(queued ?? body),
  });
  if (!publishedGame?.id) throw new PublicationError("Сервер не подтвердил публикацию.", true);
  return resolveArtwork(publishedGame);
}

export async function fetchPublicCatalog() {
  const { games } = await call<{ games: PublishedGame[] }>("/api/games");
  if (!Array.isArray(games)) throw new PublicationError("Сервер не вернул общий каталог. Проверь подключение редактора к Node.", true);
  return games.map(resolveArtwork);
}

export async function fetchPublishedGame(id: string) {
  const { publishedGame } = await call<{ publishedGame: PublishedGame }>("/api/games/" + encodeURIComponent(id));
  return resolveArtwork(publishedGame);
}
