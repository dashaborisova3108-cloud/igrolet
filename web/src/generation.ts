import type { GenerateGameRequest, WalkGame } from '../../shared/contracts/game.ts';
import { validateWalkGame } from '../../shared/walk/validate-walk-game.ts';

export function checkedGame(value: unknown, fromQueue = false): WalkGame {
  const result = validateWalkGame(value);
  if (!result.ok || (fromQueue && result.game.stages.length !== 3)) {
    throw Error('Сервер прислал неполную или непроходимую игру. Попробуй ещё раз.');
  }
  return result.game;
}

export async function submitIdea(req: GenerateGameRequest, base = '', key: string | null = null) {
  let res: Response;
  try {
    res = await fetch(`${base}/api/games/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Igrolet-Create': key } : {}) },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw Error('Сервер не отвечает. Проверь подключение к мастерской на компьютере.');
  }

  const data = await res.json().catch(() => null);
  if (res.status === 401) {
    throw Error('Для создания на телефоне открой личную ссылку из файла «Игролёт — ссылка для телефона.txt» в Загрузках на ПК.');
  }
  if (!res.ok) {
    throw Error(data?.error?.message || 'Сервер генерации недоступен. Проверь запуск мастерской на компьютере.');
  }
  if (res.status === 202 && data?.status === 'queued' && typeof data.jobId === 'string' &&
      /^[a-f0-9-]{36}$/.test(data.jobId)) {
    return { jobId: data.jobId as string };
  }
  // The direct generation API returns a validated game synchronously.
  if (res.status === 200 && data?.game) return { game: checkedGame(data.game) };
  throw Error('Сервер не подтвердил создание игры. Проверь подключение к мастерской.');
}
