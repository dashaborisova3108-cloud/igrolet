import { useEffect, useState, type FormEvent } from 'react';
import { isSpaceRoute, type SpaceRoute } from '../../../shared/space/route';
import { FoxMascot } from './FoxMascot';

const pendingKey = 'igrolet.yoda.pending';
const inviteKey = 'igrolet.yoda.invite';
const validId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function yodaLink() {
  const params = new URLSearchParams(location.search);
  const id = params.get('yoda') ?? params.get('game');
  return id && validId.test(id) ? id : null;
}

function readInvite() {
  const url = new URL(location.href);
  const invite = new URLSearchParams(url.hash.slice(1)).get('invite');
  if (invite && /^[a-f0-9]{48}$/.test(invite)) {
    sessionStorage.setItem(inviteKey, invite);
    url.hash = '';
    history.replaceState(null, '', url.href);
  }
  return sessionStorage.getItem(inviteKey);
}

export function YodaRoutePanel({ initialId, onBack, onReady }: {
  initialId: string | null;
  onBack: () => void;
  onReady: (route: SpaceRoute, id: string) => void;
}) {
  const [idea, setIdea] = useState('');
  const [jobId, setJobId] = useState(() => initialId ?? sessionStorage.getItem(pendingKey));
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    if (!validId.test(jobId)) {
      sessionStorage.removeItem(pendingKey);
      setJobId(null);
      setError('Ссылка на маршрут повреждена.');
      return;
    }
    const controller = new AbortController();
    const timeout = Date.now() + 16 * 60_000;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch('/api/jobs/' + jobId, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        });
        const data = await response.json();
        if (!response.ok) throw Error(data.error?.message ?? 'Маршрут недоступен.');
        if (data.status === 'ready') {
          if (!isSpaceRoute(data.game)) throw Error('Ссылка ведёт на игру другого формата.');
          if (controller.signal.aborted) return;
          if (sessionStorage.getItem(pendingKey) === jobId) sessionStorage.removeItem(pendingKey);
          onReady(data.game, jobId!);
          return;
        }
        if (data.status === 'failed') throw Error(data.message ?? 'Не получилось собрать маршрут.');
        if (Date.now() >= timeout) throw Error('Маршрут готовится слишком долго.');
        if (controller.signal.aborted) return;
        setProgress(data.status === 'queued' ? 'Маршрут в очереди…' : 'Codex подбирает фоны и готовит маршрут…');
        timer = setTimeout(poll, 1800);
      } catch (reason) {
        if (controller.signal.aborted) return;
        if (sessionStorage.getItem(pendingKey) === jobId) sessionStorage.removeItem(pendingKey);
        setError(reason instanceof TypeError ? 'Мастерская недоступна. Проверь подключение.' :
          reason instanceof Error ? reason.message : 'Маршрут недоступен.');
        setJobId(null);
      }
    }
    setProgress('Проверяем маршрут…');
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [jobId, onReady]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSending(true);
    try {
      const invite = readInvite();
      const response = await fetch('/api/yoda-routes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(invite ? { 'X-Igrolet-Create': invite } : {}) },
        body: JSON.stringify({ idea: idea.trim() }), signal: AbortSignal.timeout(12_000),
      });
      const data = await response.json();
      if (response.status === 401) throw Error('Для создания на телефоне открой личную ссылку мастера из «Загрузок» на ПК.');
      if (response.status !== 202 || !validId.test(data.jobId ?? ''))
        throw Error(data.error?.message ?? 'Сервер не подтвердил заявку.');
      sessionStorage.setItem(pendingKey, data.jobId);
      setJobId(data.jobId);
    } catch (reason) {
      setError(reason instanceof TypeError ? 'Мастерская недоступна. Проверь подключение.' :
        reason instanceof Error ? reason.message : 'Не получилось отправить заявку.');
    } finally {
      setSending(false);
    }
  }

  return <main className="screen-fade" id="app">
    <div className="subpage-bar"><button type="button" className="back" onClick={onBack}>← На главную</button></div>
    {jobId || sending ? <section className="flight-loader" role="status">
      <FoxMascot mood="thinking" size="hero"/>
      <h2>{sending ? 'Отправляем заявку…' : progress}</h2>
    </section> : <form className="editor" onSubmit={submit}>
      <div className="editor-head"><h1>Маршрут Йоды</h1></div>
      <label htmlFor="yoda-idea">Куда летит Йода?</label>
      <textarea id="yoda-idea" rows={4} maxLength={2000}
        placeholder="Например, на Венеру к каменистой равнине…" value={idea} onChange={event => setIdea(event.target.value)} />
      {error && <p className="error-box" role="alert">{error}</p>}
      <div className="editor-actions"><button type="submit" className="generate-button" disabled={!idea.trim()}>Создать маршрут</button></div>
    </form>}
  </main>;
}
