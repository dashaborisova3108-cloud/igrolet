import { verifyArcade, type Arcade } from "../../shared/arcade";
import themesData from '../../shared/themes.json';
import mockSuccess from '../../shared/mocks/generate-success.json';
import mockError from '../../shared/mocks/generate-error.json';
import spaceMockExample from '../../shared/space/space-v1-example.json';
import type {
  GenerateGameRequest,
  GenerateGameSuccess,
  WalkGame,
} from '../../shared/contracts/game';
import type { AnyGame, DraftGame, PublishedGame, SpaceV1Game, ThemeItem } from './types';
import { demoWalk } from '../../shared/walk/walk-game';
import { apiBase as API_BASE, useProxy as USE_PROXY } from './api-connection';
import { readJsonResponse } from './api-response.mjs';

import { awaitWorkshop, workshopInvite, type GeneratedWorkshop } from './codex-workshop';

export const THEMES: ThemeItem[] = themesData;

const GENERATE_ENDPOINT = USE_PROXY ? '/api/games/generate' : API_BASE ? `${API_BASE}/api/games/generate` : '';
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

export function getHeroName(game: AnyGame): string {
  if ('hero' in game && game.hero?.name) return game.hero.name;
  if ('kind' in game && game.kind === 'yoda-route') return 'Йода';
  return 'Мира';
}

export function getGameTitle(game: AnyGame, fallback = 'Моя игра'): string {
  if ('title' in game && typeof game.title === 'string' && game.title) return game.title;
  if ('stages' in game && Array.isArray(game.stages) && game.stages[0]?.title) return game.stages[0].title;
  return fallback;
}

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
          templateId: parsed.templateId,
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
    templateId: 'walk-v1',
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
    templateId: 'walk-v1',
    title: 'Тропа светлячка',
    idea: 'Помоги мишке добраться до домика за озером.',
    themeId: 'forest',
    authorNickname: 'Лисёнок Лёт',
    heroName: demoWalk.hero.name,
    publishedAt: '2026-12-10T10:00:00.000Z',
    game: structuredClone(demoWalk),
  },
  {
    id: 'demo-garden',
    templateId: 'walk-v1',
    title: 'Кот и пропуск в сад',
    idea: 'Кот ищет пропуск в сад, чтобы вырастить редкий цветок.',
    themeId: 'garden',
    authorNickname: 'Даша',
    heroName: GARDEN_MOCK.hero.name,
    publishedAt: '2026-12-10T12:00:00.000Z',
    game: structuredClone(GARDEN_MOCK),
  },
];

export function loadDemoCatalog(): PublishedGame[] {
  return [...SEED_CATALOG];
}


export function loadCatalog(): PublishedGame[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.catalog);
    if (raw) {
      const parsed = JSON.parse(raw) as PublishedGame[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item) => (item.id === 'demo-firefly' ? SEED_CATALOG[0] : item));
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

function buildMockGameFromIdea(idea: string, themeId: string | null): { templateId: string; game: AnyGame } {
  const clean = idea.trim();
  if (themeId === 'space') {
    const spaceBase = structuredClone(spaceMockExample.game) as SpaceV1Game;
    spaceBase.title = clean.slice(0, 44) || spaceBase.title;
    spaceBase.goal = clean.slice(0, 120) || spaceBase.goal;
    return { templateId: 'space-v1', game: spaceBase };
  }

  const base = structuredClone(GARDEN_MOCK);
  const theme = THEMES.find((t) => t.id === themeId);
  const words = clean.split(/\s+/).filter(Boolean);
  const heroCandidate = words.slice(0, 2).join(' ');
  base.hero.name = heroCandidate.length >= 3 ? heroCandidate : 'Герой Лёт';
  base.stages[0].title = theme ? `${theme.badge}: начало` : 'Первая сцена';
  base.stages[0].messages.start = `Задача: ${clean.slice(0, 72)}`;
  base.stages[1].title = theme ? `${theme.badge}: финал` : 'Финальная сцена';
  return { templateId: 'walk-v1', game: base };
}

export class GenerationProblem extends Error {
  stage?: string;
  paths: string[];
  constructor(message: string, detail: { stage?: string; fields?: {path:string}[] }) {
    super(message);
    this.stage = detail.stage;
    this.paths = (detail.fields ?? []).map(field => field.path);
  }
}

export async function generateGame(req: GenerateGameRequest, onProgress:(text:string)=>void = () => {}): Promise<{ campaign: import("../../shared/studio").Campaign | import("../../shared/expedition").Expedition | import("../../shared/director").Generated } | { arcade: Arcade } | { templateId?: string; game: AnyGame; codex?: GeneratedWorkshop['codex'] }> {
  if (GENERATE_ENDPOINT) {
    const invite = import.meta.env.MODE === "lab" ? "" : workshopInvite();
    let res: Response;
    try {
      res = await fetch(GENERATE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept:'application/json', ...(invite && {'X-Igrolet-Create':invite}) },
        body: JSON.stringify(import.meta.env.MODE==="lab"?{...req,asyncStudio:true}:req),
        signal: AbortSignal.timeout(import.meta.env.MODE === "lab" ? 600_000 : 75_000),
      });
    } catch {
      throw new Error('Сервер не отвечает. Проверь, запущен ли он, и попробуй ещё раз.');
    }
    let body: unknown;
    if(import.meta.env.MODE==="lab"&&res.status===202){
      const job = await readJsonResponse(res);
      const id = job?.studioJob;
      if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) {
        throw new Error("Мастерская не подтвердила заявку. Идея осталась в поле.");
      }
      const deadline = Date.now()+610000;
      let missed = 0;
      while (res.status===202) {
        if (Date.now()>deadline) throw Error("Мастерская не успела проверить игру.");
        await new Promise(resolve=>setTimeout(resolve,2000));
        // A broken status response must never submit the idea a second time.
        let status:Response;
        try {
          status = await fetch('/api/studio/jobs/'+id, {
            headers:{Accept:"application/json"}, cache:"no-store", signal:AbortSignal.timeout(20000),
          });
          body = await readJsonResponse(status);
        } catch {
          if (++missed>=5) throw Error("Связь с мастерской прервалась. Идея осталась в поле.");
          onProgress("Восстанавливаем связь с мастерской");
          continue;
        }
        missed = 0;
        res = status;
        if (res.status===202 && body && typeof body==="object" && "phase" in body && typeof body.phase==="string") {
          onProgress(body.phase);
        }
      }
    }
    if (!res.ok) {
      const errBody = body ?? await readJsonResponse(res);
      throw new GenerationProblem(errBody?.error?.message || mockError.error.message,errBody?.error ?? {});
    }
    if (res.status === 202) {
      const {jobId} = await readJsonResponse(res);
      return {...await awaitWorkshop(API_BASE,jobId,invite,onProgress), templateId:'walk-v1'};
    }
    const data = (body ?? await readJsonResponse(res)) as { state?:string; error?:{message?:string;stage?:string;fields?:{path:string}[]}; templateId?: string; game: AnyGame; arcade?: Arcade; campaign?: import("../../shared/studio").Campaign | import("../../shared/expedition").Expedition | import("../../shared/director").Generated };
    if (!data || typeof data !== "object") throw new Error("Мастерская вернула неполный ответ.");
    if (import.meta.env.MODE === "lab" && data.state==="failed") {
      throw new GenerationProblem(data.error?.message || "Не удалось создать игру. Идея осталась в поле.",data.error??{});
    }
    if (import.meta.env.MODE === "lab" && data.campaign) return {campaign:data.campaign};
    if (import.meta.env.MODE === "lab" && data.arcade) return {arcade:verifyArcade(data.arcade)};
    if (!data.game) throw new Error("Мастерская не вернула игру. Попробуй ещё раз.");
    return { templateId: data.templateId, game: data.game };
  }

  // Mock mode until server URL is provided
  await new Promise((resolve) => setTimeout(resolve, 750));
  if (/ошибка|сбой|error/i.test(req.idea)) {
    throw new Error(mockError.error.message);
  }
  const result = buildMockGameFromIdea(req.idea, req.themeId ?? null);
  if (!("kind" in result.game)) result.game.artStyleId = req.artStyleId;
  return result;
}

export function previewHeroChange(game: AnyGame, heroPrompt: string): AnyGame {
  const next = structuredClone(game);
  const trimmed = heroPrompt.trim();
  if (trimmed && 'hero' in next && next.hero) {
    next.hero.name = trimmed.slice(0, 32);
  }
  return next;
}

