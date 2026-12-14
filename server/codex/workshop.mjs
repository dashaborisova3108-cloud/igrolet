import { planRules } from "../rules.mjs";

import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError } from '../hero-errors.mjs';
import { createArtQueue } from '../art-queue.mjs';
import { createDraft } from '../drafts.mjs';
import { databaseRequest, StorageError } from '../supabase.mjs';
import { saveHeroPng } from '../hero-storage.mjs';
import { registerDraftHeroImage } from '../hero-access.mjs';
import { visualSubjects } from '../../shared/art-brief.ts';
import themes from '../../shared/themes.json' with { type:'json' };
import { planSchema, planPrompt, buildGame } from './plan.mjs';
import { makeArtwork } from './workshop-art.mjs';
import { codexTurn } from './art-run.mjs';

const hour = 60 * 60_000;
const budget = 12 * 60_000;

export function createCodexWorkshop(key, { turn = codexTurn, planStory, rulesEnabled = false, publicCreation = false,
  manualArtReview = process.env.IGROLET_DEMO_MANUAL_ART_REVIEW === '1', economicalArt = false } = {}) {
  if (manualArtReview && publicCreation) throw new Error('Ручная проверка рисунков доступна только в закрытом демо.');
  if (!publicCreation && !/^[a-f0-9]{48}$/.test(key ?? '')) {
    throw new Error('В режиме Codex нужен IGROLET_CREATE_KEY из 48 шестнадцатеричных символов.');
  }
  if (economicalArt && (!planStory || !manualArtReview)) throw new Error('Экономный режим доступен только с внешним планировщиком и ручной проверкой.');
  const expected = Buffer.from(key ?? '');
  const jobs = new Map();
  const pollTokens = new Map();
  const schedule = createArtQueue({ maxPending:2, maxStarts:8, windowMs:hour, waitMs:budget });

  function authorize(value) {
    const given = Buffer.from(typeof value === 'string' ? value : '');
    if (given.length !== expected.length || !timingSafeEqual(expected,given)) {
      throw new ApiError(401,'WORKSHOP_INVITE_REQUIRED','Открой личную ссылку мастерской для создания игры.');
    }
  }

  function expire() {
    const oldest = Date.now() - hour;
    for (const [id, job] of jobs) {
      if (job.finished && job.finished < oldest) {
        jobs.delete(id);
        pollTokens.delete(id);
      }
    }
  }

  function start({ idea, themeId }, invitation) {
    if (!publicCreation) authorize(invitation);
    if (themeId != null && !themes.some(theme => theme.id === themeId)) {
      throw new ApiError(400,'INVALID_THEME','Выбери доступную тему или оставь только свою идею.');
    }
    expire();
    const request = economicalArt ? JSON.stringify([idea.trim(), themeId ?? null]) : undefined;
    if (request) {
      for (const [jobId, existing] of jobs) {
        if (existing.request === request && (existing.status === 'queued' || existing.status === 'running')) {
          return { jobId, status:existing.status };
        }
      }
    }
    const id = randomUUID();
    const job = { status:'queued', request };
    if ([...jobs.values()].filter(item => item.status === 'queued' || item.status === 'running').length >= 3) {
      throw new ApiError(429,'ART_BUSY','Мастерская занята. Попробуй чуть позже.');
    }
    jobs.set(id,job);
    const jobToken = publicCreation ? randomBytes(24).toString('hex') : undefined;
    if (jobToken) pollTokens.set(id, Buffer.from(jobToken));
    void schedule(async () => {
      job.status = 'running';
      job.progress = 'Придумываем мир игры';
      const signal = AbortSignal.timeout(budget);
      await databaseRequest('drafts', { query:{ select:'id', limit:0 } });
      signal.throwIfAborted();
      const rules = rulesEnabled ? await planRules(idea,{signal}) : null;
      const plan = planStory
        ? await planStory({idea:rules ? JSON.stringify({idea,rules}) : idea, themeId}, {signal})
        : await turn(planPrompt({idea, themeId}), {schema:planSchema, signal});
      const game = buildGame(plan,idea);
      if (rules) { game.rules = rules; plan.title = rules.title; }
      const graphics = await makeArtwork(plan,game,{
        turn, signal, manualArtReview, economicalArt,
        progress: value => { job.progress = value; },
      });
      signal.throwIfAborted();
      job.progress = 'Сохраняем рисунки и черновик';

      // Reuse the workshop's private content-addressed PNGs and draft ownership checks.
      const artwork = {};
      for (const slot of visualSubjects) {
        signal.throwIfAborted();
        const { imagePath } = await saveHeroPng(graphics[slot]);
        artwork[slot] = imagePath;
      }
      const { draft, editToken } = await createDraft({
        game, idea, themeId, title:plan.title, templateId:'walk-v1',
      });
      for (const path of new Set(Object.values(artwork))) {
        signal.throwIfAborted();
        await registerDraftHeroImage(draft,path);
      }
      Object.assign(job, {
        status:'ready', finished:Date.now(), game, title:draft.title, artwork,
        access:{draftId:draft.id, editToken},
      });
      delete job.progress;
    }).catch(error => {
      const known = typeof error.message === 'string' && (/^(?:QWEN_)/.test(error.code ?? '') || error.code === 'WORKSHOP_ART_INCOMPLETE' || /(?:лимит Codex|не сохранил рисунок|не прошли самопроверку)/i.test(error.message));
      Object.assign(job, {
        status:'failed', finished:Date.now(),
        message: known ? error.message : error instanceof StorageError || error.code === 'HERO_STORAGE_UNAVAILABLE'
          ? 'Хранилище мастерской недоступно.' : 'Мастерская не смогла завершить и проверить игру. Попробуй ещё раз.',
      });
      delete job.progress;
      console.warn('Codex workshop job failed:', error.code || error.name);
    });
    return { jobId:id, status:'queued', ...(jobToken && { jobToken }) };
  }

  function get(id, invitation) {
    if (!publicCreation) authorize(invitation);
    expire();
    const job = jobs.get(id);
    if (!job) throw new ApiError(404,'JOB_NOT_FOUND','Заявка не найдена.');
    if (publicCreation) {
      const token = pollTokens.get(id);
      const given = Buffer.from(typeof invitation === 'string' ? invitation : '');
      if (!token || given.length !== token.length || !timingSafeEqual(token,given)) {
        throw new ApiError(404,'JOB_NOT_FOUND','Заявка не найдена.');
      }
    }
    const {finished,request,...data} = job;
    return data;
  }

  return { start, get, authorize };
}
