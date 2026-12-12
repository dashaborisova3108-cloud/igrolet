import themesData from '../../shared/themes.json';
import mockSuccess from '../../shared/mocks/generate-success.json';
import mockError from '../../shared/mocks/generate-error.json';
import type {
  GenerateGameError,
  GenerateGameRequest,
  GenerateGameSuccess,
  WalkGame,
} from '../../shared/contracts/game';
import type { DraftGame, PublishedGame, ThemeItem } from './types';
import { demoWalk } from '../../shared/walk/walk-game';

export const THEMES: ThemeItem[] = themesData;

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const USE_PROXY = import.meta.env.VITE_USE_PROXY === 'true';
const GENERATE_ENDPOINT = USE_PROXY ? '/api/games/generate' : API_BASE ? `${API_BASE}/api/games/generate` : '';
const PUBLISH_ENDPOINT = USE_PROXY ? '/api/games/publish' : API_BASE ? `${API_BASE}/api/games/publish` : '';

export type PublishFieldError = { path: string; message: string };
export class PublishError extends Error {
  constructor(message: string, public readonly retryable: boolean, public readonly fields: PublishFieldError[] = []) {
    super(message);
  }
}

export async function publishGame(draft: DraftGame, authorNickname: string): Promise<PublishedGame> {
  const body = {
    title: draft.title || draft.game.stages[0]?.title || 'Новая игра',
    idea: draft.idea.trim(),
    themeId: draft.themeId,
    authorNickname,
    game: structuredClone(draft.game),
  };
  if (!PUBLISH_ENDPOINT) {
    if (/модерация недоступна/i.test(body.idea)) {
      throw new PublishError('Проверка текста пока недоступна. Попробуй ещё раз.', true);
    }
    if (/отклонить публикацию/i.test(body.idea)) {
      throw new PublishError('Переформулируй отмеченные поля и попробуй снова.', false, [
        { path: 'idea', message: 'Переформулируй идею.' },
        { path: 'game.stages[0].title', message: 'Переформулируй название первой сцены.' },
      ]);
    }
    return {
      ...body,
      id: `demo-${Date.now()}`,
      heroName: body.game.hero.name,
      publishedAt: new Date().toISOString(),
    };
  }
  const response = await fetch(PUBLISH_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as {
      error?: { message?: string; retryable?: boolean; fields?: PublishFieldError[] };
    };
    throw new PublishError(result.error?.message || 'Не получилось опубликовать игру.', response.status === 503 || result.error?.retryable === true, result.error?.fields ?? []);
  }
  const result = await response.json() as { publishedGame: PublishedGame };
  if (!result.publishedGame?.id) throw new PublishError('Сервер не подтвердил публикацию.', true);
  return result.publishedGame;
}
const STORAGE_KEYS = {
  nickname: 'igrolet.nickname.v1',
  draft: 'igrolet.draft.v2',
  catalog: 'igrolet.catalog.v1',
};

const FORBIDDEN_PATTERNS = [
  /https?:\/\//i,
  /www\./i,
  /t\.me\//i,
  /@[a-z0-9_]{2,}/i,
  /\+?\d[\d\s\-()]{7,}\d/,
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  /(казино|ставк|наркот|убий|порно|дурак|идиот)/i,
];

export function checkContentSafety(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return 'Напиши немного текста перед публикацией.';
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(trimmed)) {
      return 'Публикация отклонена: нельзя указывать ссылки, контакты, телефоны и неподходящие слова.';
    }
  }
  return null;
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.nickname) ?? '';
  } catch {
    return '';
  }
}

export function saveNickname(nickname: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.nickname, nickname);
  } catch {
    /* ignore storage errors */
  }
}

export function loadDraft(): DraftGame {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.draft);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DraftGame>;
      if (parsed && typeof parsed.idea === 'string' && parsed.game) {
        return {
          id: parsed.id ?? 'draft-local',
          idea: parsed.idea,
          themeId: THEMES.some((t) => t.id === parsed.themeId) ? parsed.themeId ?? null : null,
          title: parsed.title ?? 'Моя игра',
          game: parsed.game,
          updatedAt: parsed.updatedAt ?? new Date().toISOString(),
        };
      }
    }
  } catch {
    /* fallback to default */
  }
  return {
    id: 'draft-local',
    idea: '',
    themeId: null,
    title: 'Тропа светлячка',
    game: structuredClone(demoWalk),
    updatedAt: new Date().toISOString(),
  };
}

export function saveDraft(draft: DraftGame): void {
  try {
    localStorage.setItem(STORAGE_KEYS.draft, JSON.stringify(draft));
  } catch {
    /* ignore storage errors */
  }
}

const GARDEN_MOCK = (mockSuccess as GenerateGameSuccess).game;

const SEED_CATALOG: PublishedGame[] = [
  {
    id: 'demo-firefly',
    title: 'Тропа светлячка',
    idea: 'Помоги мишке добраться до домика за озером.',
    themeId: 'forest',
    authorNickname: 'Робот Лёт',
    heroName: demoWalk.hero.name,
    publishedAt: '2026-12-10T10:00:00.000Z',
    game: structuredClone(demoWalk),
  },
  {
    id: 'demo-garden',
    title: 'Кот и пропуск в сад',
    idea: 'Кот ищет пропуск в сад, чтобы вырастить редкий цветок.',
    themeId: 'garden',
    authorNickname: 'Даша',
    heroName: GARDEN_MOCK.hero.name,
    publishedAt: '2026-12-10T12:00:00.000Z',
    game: structuredClone(GARDEN_MOCK),
  },
];

export function loadCatalog(): PublishedGame[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.catalog);
    if (raw) {
      const parsed = JSON.parse(raw) as PublishedGame[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Refresh only our built-in demo. Published snapshots belong to their authors.
        return parsed.map(item => item.id === 'demo-firefly' ? SEED_CATALOG[0] : item);
      }
    }
  } catch {
    /* fallback to seed */
  }
  return SEED_CATALOG;
}

export function saveCatalog(items: PublishedGame[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.catalog, JSON.stringify(items));
  } catch {
    /* ignore storage errors */
  }
}

function buildMockGameFromIdea(idea: string, themeId: string | null): WalkGame {
  const base = structuredClone(GARDEN_MOCK);
  const clean = idea.trim();
  const theme = THEMES.find((t) => t.id === themeId);
  const words = clean.split(/\s+/).filter(Boolean);
  const heroCandidate = words.slice(0, 2).join(' ');
  base.hero.name = heroCandidate.length >= 3 ? heroCandidate : 'Герой Лёт';
  base.stages[0].title = theme ? `${theme.badge}: начало` : 'Первая сцена';
  base.stages[0].messages.start = `Задача: ${clean.slice(0, 72)}`;
  base.stages[1].title = theme ? `${theme.badge}: финал` : 'Финальная сцена';
  return base;
}

export async function generateGame(req: GenerateGameRequest): Promise<WalkGame> {
  if (GENERATE_ENDPOINT) {
    let res: Response;
    try {
      res = await fetch(GENERATE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
        signal: AbortSignal.timeout(16_000),
      });
    } catch {
      throw new Error('Сервер не отвечает. Проверь, запущен ли он, и попробуй ещё раз.');
    }
    if (!res.ok) {
      const errBody = (await res.json().catch(() => mockError)) as GenerateGameError;
      throw new Error(errBody.error?.message || mockError.error.message);
    }
    const data = (await res.json()) as GenerateGameSuccess;
    return data.game;
  }

  // Mock mode until server URL is provided
  await new Promise((resolve) => setTimeout(resolve, 750));
  if (/ошибка|сбой|error/i.test(req.idea)) {
    throw new Error(mockError.error.message);
  }
  return buildMockGameFromIdea(req.idea, req.themeId ?? null);
}

export function previewHeroChange(game: WalkGame, heroPrompt: string): WalkGame {
  const next = structuredClone(game);
  const trimmed = heroPrompt.trim();
  if (trimmed) {
    next.hero.name = trimmed.slice(0, 32);
  }
  return next;
}
