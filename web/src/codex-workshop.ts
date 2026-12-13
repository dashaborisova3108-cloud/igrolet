
import type { WalkGame } from '../../shared/contracts/game';
import type { DraftAccess } from './hero-api';
import { artSlots, type ArtSlot } from './workshop-sequence';

export type CodexArtwork = Record<ArtSlot,string>;
export type GeneratedWorkshop = {
  game: WalkGame;
  codex?: { title:string; access:DraftAccess; artwork:CodexArtwork };
};

const uuid = /^[a-f0-9-]{36}$/;
const artPath = /^\/api\/hero-art\/[a-f0-9]{64}\.png$/;
const inviteKey = 'igrolet.invite';

export function workshopInvite() {
  const values = new URLSearchParams(location.hash.slice(1));
  const supplied = values.get('invite');
  if (supplied && /^[a-f0-9]{48}$/.test(supplied)) {
    sessionStorage.setItem(inviteKey,supplied);
    values.delete('invite');
    const hash = values.toString();
    history.replaceState(history.state,'',location.pathname + location.search + (hash ? '#' + hash : ''));
  }
  return sessionStorage.getItem(inviteKey);
}

export async function awaitWorkshop(base:string, id:unknown, access:string | null, onProgress:(text:string)=>void):Promise<GeneratedWorkshop> {
  if (typeof id !== 'string' || !uuid.test(id) || !access) throw new Error('Сервер не подтвердил заявку.');
  const deadline = Date.now() + 25 * 60_000;
  let missed = 0;
  let jobPath = '/api/workshop/jobs/';
  const readJob = (path: string) => fetch(base + path + id, {
    headers:{'X-Igrolet-Create':access}, cache:'no-store', signal:AbortSignal.timeout(10_000),
  }).catch(() => null);
  while (Date.now() < deadline) {
    let response = await readJob(jobPath);
    // Only the local development UI supports older workshop servers.
    // Retry just the status GET, never the generation POST.
    if (import.meta.env.DEV && jobPath === '/api/workshop/jobs/' && response?.status === 404) {
      const problem = await response.clone().json().catch(() => null);
      if (problem?.error?.code === 'NOT_FOUND') {
        jobPath = '/api/jobs/';
        response = await readJob(jobPath);
      }
    }
    if (!response || response.status >= 500) {
      if (++missed >= 6) throw new Error('Связь с мастерской прервалась.');
      onProgress('Восстанавливаем связь с мастерской');
    } else {
      const job = await response.json().catch(() => null);
      if (!response.ok) throw new Error(job?.error?.message || 'Заявка недоступна.');
      missed = 0;
      if (job?.status === 'failed') throw new Error(job.message || 'Игра пока не прошла проверку.');
      if (job?.status === 'ready') {
        if (!Array.isArray(job.game?.stages) || typeof job.title !== 'string' ||
            !uuid.test(job.access?.draftId ?? '') || !/^[A-Za-z0-9_-]{43}$/.test(job.access?.editToken ?? '') ||
            !artSlots.every(([slot]) => artPath.test(job.artwork?.[slot] ?? ''))) {
          throw new Error('Сервер вернул неполный черновик.');
        }
        return { game:job.game, codex:{ title:job.title, access:job.access, artwork:job.artwork } };
      }
      if (!['queued','running'].includes(job?.status)) throw new Error('Сервер вернул неизвестный статус заявки.');
      onProgress(job.status === 'queued' ? 'Ждём очередь' : job.progress || 'Готовим игру');
    }
    await new Promise(resolve => window.setTimeout(resolve,2200));
  }
  throw new Error('Мастерская долго не отвечает. Попробуй позже.');
}
