import type { WalkGame } from '../../shared/contracts/game';
import { isSpaceRoute, type SpaceRoute } from '../../shared/space/route';
import { checkedGame } from './generation';
const invite=new URLSearchParams(location.hash.slice(1)).get('invite');
if (invite && /^[a-f0-9]{48}$/.test(invite)) {
  sessionStorage.setItem('igrolet.invite',invite);
  history.replaceState(null,'',location.pathname+location.search);
}
export const createKey=sessionStorage.getItem('igrolet.invite');
export const jobKey='igrolet.pending.v1';
export const gameId=new URLSearchParams(location.search).get('game');
export const pendingId=()=>sessionStorage.getItem(jobKey);
export const clearPending=()=>sessionStorage.removeItem(jobKey);
export const apiBase = import.meta.env.VITE_USE_PROXY === 'true' ? '' :
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/,'') ?? '';
export function playUrl(id:string) {
  const url = new URL(location.pathname,location.origin);
  url.searchParams.set('v','yoda-route-2');
  url.searchParams.set('game',id);
  return url.href;
}

export async function awaitGame(id:string, progress:(text:string)=>void):Promise<WalkGame | SpaceRoute> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Неверный адрес игры.');
  const deadline=Date.now()+16*60_000;
  let errors=0;
  while (Date.now()<deadline) {
    const r=await fetch(`${apiBase}/api/jobs/${id}`,{cache:'no-store',signal:AbortSignal.timeout(10000)}).catch(()=>null);
    if (!r || r.status>=500) {
      if(++errors>8) throw Error('Связь прервалась. Обнови страницу, чтобы продолжить.');
      progress('Возвращаем связь с мастерской…');
    } else {
      if(!r.ok) {
        if(r.status===404 && pendingId()===id) clearPending();
        throw Error('Не удалось найти заявку.');
      }
      errors=0;
      const data=await r.json();
      if(data.status==='ready') {
        if (isSpaceRoute(data.game)) return data.game;
        try {
          const game=checkedGame(data.game,true);
          if((game.director || game.tableGame || game.projectGame) && !data.game.cover)
            Object.assign(game,{posterJob:id});
          return game;
        }
        catch(error) {
          if(pendingId()===id) clearPending();
          throw error;
        }
      }
      if(data.status==='failed') {
        if(pendingId()===id) clearPending();
        throw Error(typeof data.message === 'string' ? data.message : 'Игра не прошла проверку или истекло время. Попробуй ещё раз.');
      }
      if(!['queued','running'].includes(data.status)) throw Error('Неожиданный ответ мастерской.');
      progress(data.status==='queued'?'Игра в очереди…':data.attempt>1?'Проверяем игру ещё раз…':'Лёт готовит игру…');
    }
    await new Promise(resolve=>window.setTimeout(resolve,2000));
  }
  throw Error('Мастерская долго не отвечает. Обнови страницу.');
}
