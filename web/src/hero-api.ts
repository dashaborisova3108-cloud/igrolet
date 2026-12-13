import type { DraftGame } from "./types";
import { apiBase, apiConnected } from "./api-connection";
import { workshopInvite } from "./codex-workshop";

function apiUrl(path: string) {
  if (apiConnected) return apiBase + path;
  throw new Error("Веб-редактор не подключён к серверу.");
}

export class ArtworkRequestError extends Error {
  constructor(message: string, public readonly code?: string) { super(message); }
}

async function request(path: string, init: RequestInit) {
  const response = await fetch(apiUrl(path), init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ArtworkRequestError(body?.error?.message || `Ошибка сервера (${response.status}).`, body?.error?.code);
  }
  return response;
}

export type DraftAccess = { draftId: string; editToken: string };

type ArtworkBlob = Blob & { draftArtPath?: string };

export function draftArtPath(image: Blob): string {
  const path = (image as ArtworkBlob).draftArtPath;
  if (!path) throw new Error("Этот рисунок сделан старой версией сервера. Перезапусти сервер и нарисуй его заново перед публикацией.");
  return path;
}

async function persistedArtwork(response: Response): Promise<Blob> {
  const path = response.headers.get("X-Game-Art-Path");
  if (!path || !/^\/api\/hero-art\/[a-f0-9]{64}\.png$/.test(path)) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Сервер вернул рисунок без ссылки для публикации. Перезапусти Node и попробуй снова; прежняя картинка осталась.");
  }
  const blob: ArtworkBlob = await response.blob();
  blob.draftArtPath = path;
  return blob;
}

export function hasImageApi() {
  return apiConnected;
}

export async function generateSceneBackground(access: DraftAccess, description?: string, stageIndex: 0 | 1 = 0): Promise<Blob> {
  const response = await request("/api/backgrounds/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Edit-Token": access.editToken,
    },
    body: JSON.stringify({ draftId: access.draftId, description, stageIndex }),
    signal: AbortSignal.timeout(210_000),
  });
  if (response.headers.get("Content-Type") !== "image/png") {
    throw new Error("Сервер не вернул изображение фона.");
  }
  return persistedArtwork(response);
}

export async function generateStoryItem(access: DraftAccess, stageIndex: 0 | 1, role: "item" | "platform" | "target" = "item"): Promise<Blob> {
  const response = await request("/api/items/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Edit-Token": access.editToken,
    },
    body: JSON.stringify({ draftId: access.draftId, stageIndex, role }),
    signal: AbortSignal.timeout(210_000),
  });
  if (response.headers.get("Content-Type") !== "image/png") {
    throw new Error("Сервер не вернул PNG предмета.");
  }
  return persistedArtwork(response);
}

export async function createHeroDraft({
  idea,
  themeId,
  title,
  game,
}: Pick<
  DraftGame,
  "idea" | "themeId" | "title" | "game"
>): Promise<DraftAccess> {
  const response = await request("/api/drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idea, themeId, title, game, templateId: "walk-v1" }),
    signal: AbortSignal.timeout(20_000),
  });
  const result = await response.json();
  return { draftId: result.draft.id, editToken: result.editToken };
}

export async function generateHeroPreview(
  access: DraftAccess,
  description: string,
  referencePath?: string,
): Promise<{ imagePath: string; backgroundRemoved?: boolean }> {
  const invite = workshopInvite();
  const response = await request("/api/heroes/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Edit-Token": access.editToken,
      ...(invite && {"X-Igrolet-Create":invite}),
    },
    body: JSON.stringify({
      draftId: access.draftId,
      description,
      referencePath,
    }),
    signal: AbortSignal.timeout(210_000),
  });
  return await response.json();
}

export async function loadHeroPreview(
  access: DraftAccess,
  imagePath: string,
): Promise<Blob> {
  const match = /^\/api\/hero-art\/[a-f0-9]{64}\.png$/.exec(imagePath);
  if (match?.[0] !== imagePath)
    throw new Error("Сервер вернул неверный путь к картинке.");

  const query = new URLSearchParams({ draftId: access.draftId });
  const response = await request(`${imagePath}?${query}`, {
    headers: { "X-Edit-Token": access.editToken },
    signal: AbortSignal.timeout(25_000),
  });
  if (response.headers.get("Content-Type") !== "image/png") {
    throw new Error("Сервер не вернул PNG героя.");
  }
  return response.blob();
}
