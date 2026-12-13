import { SpaceIntro, SpaceThumb, spaceCard, yoCard, type SpaceDraftGame } from '../../quest-player/src/space/SpaceArt';
import { SpacePlayer } from '../../quest-player/src/space/SpacePlayer';
import { spaceGame } from '../../shared/space/space-game';
import type { SpaceRoute } from '../../shared/space/route';
import { YodaRoutePanel, yodaLink } from './components/YodaRoutePanel';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BearWalk } from '../../quest-player/src/BearWalk';
import { demoWalk } from '../../shared/walk/walk-game';
import type { WalkGame } from '../../shared/contracts/game';
import type { AnyGame, DraftGame, PublishedGame } from './types';
import {
  THEMES,
  checkContentSafety,
  generateGame,
  getGameTitle,
  getHeroName,
  loadCatalog,
  loadDraft,
  loadNickname,
  previewHeroChange,
  saveCatalog,
  saveDraft,
  saveNickname,
} from './api';
import { ForestThumb, FoxHeroStage, FoxMascot, type FoxMood } from './components/FoxMascot';
import { GameIntro } from './components/GameIntro';
import { GameOrnaments } from './components/GameOrnaments';

const THEME_ICONS: Record<string, string> = {
  forest: '🌲',
  garden: '🌷',
  space: '🚀',
  sea: '🐙',
};

const HERO_PRESETS = ['Котёнок Мурзик', 'Космо-мишка', 'Отважный лис', 'Лисёнок Лёт'];

const HOME_QUIPS = [
  'Привет! Я Лисёнок Лёт. В моём звёздном плаще живёт твоя будущая игра!',
  'Хи-хи, щекотно! Нажимай «Создать игру» — полетели придумывать!',
  'Слышишь, как звенят звёздочки? Какого героя сделаем сегодня?',
];

const LOADER_STEPS = [
  'Надеваю лётные очки — вжух! Собираем две волшебные сцены…',
  'Рассыпаем звёздочки и прячем секретный предмет…',
  'Настраиваем прыжки, подсказки и рюкзак героя…',
];

const CONFETTI_STARS = [
  { sym: '✦', color: '#d2f577', tx: '-74px', ty: '-58px', rot: '-120deg', delay: '0ms' },
  { sym: '★', color: '#ff8d3b', tx: '76px', ty: '-64px', rot: '140deg', delay: '30ms' },
  { sym: '✧', color: '#dff1ff', tx: '-92px', ty: '-12px', rot: '-90deg', delay: '60ms' },
  { sym: '✦', color: '#e63776', tx: '90px', ty: '-16px', rot: '110deg', delay: '40ms' },
  { sym: '★', color: '#fff3b0', tx: '-42px', ty: '-84px', rot: '180deg', delay: '20ms' },
  { sym: '✦', color: '#d2f577', tx: '44px', ty: '-82px', rot: '-160deg', delay: '50ms' },
  { sym: '●', color: '#5ba4e5', tx: '-62px', ty: '34px', rot: '70deg', delay: '70ms' },
  { sym: '●', color: '#ffe5dc', tx: '64px', ty: '32px', rot: '-80deg', delay: '80ms' },
];

type Route = 'home' | 'create' | 'catalog';
type CreateStep = 'idea' | 'workshop';

type PlaySession = {
  game: AnyGame;
  templateId?: string;
  title: string;
  description?: string;
  themeId?: string | null;
  identity?: string;
  idea?: string;
  started?: boolean;
  trip?: SpaceRoute;
};

const fireflyDemo: PlaySession = {
  game: demoWalk, title: 'Тропа светлячка', themeId: 'garden',
  description: 'Найди ключ, зажги костёр и перейди озеро!',
};

type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

export function App() {
  const [route, setRoute] = useState<Route>('home');
  const [createStep, setCreateStep] = useState<CreateStep>('idea');

  const [nickname, setNickname] = useState<string>(() => loadNickname());
  const [nickModalOpen, setNickModalOpen] = useState(false);
  const [nickInput, setNickInput] = useState(() => loadNickname());
  const [nickError, setNickError] = useState('');

  const [homeQuipIndex, setHomeQuipIndex] = useState(0);
  const [ideaFocused, setIdeaFocused] = useState(false);

  const [draft, setDraft] = useState<DraftGame>(() => loadDraft());
  const [openHints, setOpenHints] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genFlight, setGenFlight] = useState(false);
  const [loaderStepIdx, setLoaderStepIdx] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);
  const [isNodding, setIsNodding] = useState(false);
  const wasIdeaEmptyRef = useRef<boolean>(draft.idea.trim().length === 0);
  const nodTimerRef = useRef<number | null>(null);

  const [heroInput, setHeroInput] = useState('');
  const [heroPreview, setHeroPreview] = useState<AnyGame | null>(null);
  const [heroAcceptedPulse, setHeroAcceptedPulse] = useState(false);

  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);

  const [catalog, setCatalog] = useState<PublishedGame[]>(() => loadCatalog());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [yodaId] = useState(yodaLink);
  const [showYodaForm, setShowYodaForm] = useState(() =>
    !!yodaId || new URLSearchParams(location.search).get('create') === 'yoda');
  const [playSession, setPlaySession] = useState<PlaySession | null>(() => {
    if (showYodaForm) return null;
    switch (new URLSearchParams(location.search).get('demo')) {
      case 'yo': return { ...yoCard, identity: yoCard.id };
      case 'mira': return { ...spaceCard, identity: spaceCard.id };
      case 'firefly': return fireflyDemo;
      default: return null;
    }
  });

  const acceptYodaRoute = useCallback((trip: SpaceRoute, id: string) => {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('yoda', id);
    history.replaceState(null, '', url.href);
    setShowYodaForm(false);
    setPlaySession({ game: spaceGame, title: trip.title, identity: id, themeId: 'space', idea: trip.goal, trip });
  }, []);

  function closeYodaEntry() {
    const url = new URL(location.href);
    for (const key of ['game', 'yoda', 'create', 'demo']) url.searchParams.delete(key);
    history.replaceState(null, '', url.href);
    setShowYodaForm(false);
    setPlaySession(null);
  }
  const playerRoot = useRef<HTMLDivElement>(null);

  function startPlaying(session: PlaySession) {
    setPlaySession({ ...session, started: true });
    const root = playerRoot.current;
    if (!root?.requestFullscreen) return;
    const touchScreen = matchMedia('(pointer: coarse)').matches;

    void root.requestFullscreen({ navigationUI: 'hide' }).then(async () => {
      if (touchScreen && document.fullscreenElement === root && root.querySelector('.bear-quest')) {
        await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
      }
    }).catch(() => { /* The game can also run within the browser viewport. */ });
  }

  function returnToIntro(session: PlaySession) {
    setPlaySession({ ...session, started: false });
    if (document.fullscreenElement === playerRoot.current) void document.exitFullscreen().catch(() => {});
  }

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    saveCatalog(catalog);
  }, [catalog]);

  useEffect(() => {
    const isEmpty = draft.idea.trim().length === 0;
    if (isEmpty) {
      wasIdeaEmptyRef.current = true;
      return;
    }
    if (wasIdeaEmptyRef.current) {
      wasIdeaEmptyRef.current = false;
      setIsNodding(true);
      if (nodTimerRef.current !== null) window.clearTimeout(nodTimerRef.current);
      nodTimerRef.current = window.setTimeout(() => {
        setIsNodding(false);
        nodTimerRef.current = null;
      }, 600);
    }
  }, [draft.idea]);

  useEffect(() => () => {
    if (nodTimerRef.current !== null) window.clearTimeout(nodTimerRef.current);
  }, []);

  useEffect(() => {
    if (!generating) {
      setLoaderStepIdx(0);
      setGenFlight(false);
      return;
    }
    setGenFlight(false);
    const flightTimer = window.setTimeout(() => setGenFlight(true), 600);
    const timer = window.setInterval(() => {
      setLoaderStepIdx((prev) => (prev + 1) % LOADER_STEPS.length);
    }, 1500);
    return () => {
      window.clearTimeout(flightTimer);
      window.clearInterval(timer);
    };
  }, [generating]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [spaceCard, ...catalog].filter((item) => {
      if (selectedTheme && item.themeId !== selectedTheme) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.idea.toLowerCase().includes(q) ||
        item.authorNickname.toLowerCase().includes(q) ||
        item.heroName.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchQuery, selectedTheme]);

  function openNickModal() {
    setNickInput(nickname);
    setNickError('');
    setNickModalOpen(true);
  }

  function submitNickname(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nickInput.trim();
    if (trimmed.length < 2 || trimmed.length > 20) {
      setNickError('Придумай никнейм от 2 до 20 символов (без почты и телефона).');
      return;
    }
    const safety = checkContentSafety(trimmed);
    if (safety) {
      setNickError(safety);
      return;
    }
    setNickname(trimmed);
    saveNickname(trimmed);
    setNickModalOpen(false);
    setNickError('');
  }

  function updateIdea(idea: string, themeId: string | null) {
    setGenError(null);
    setPublishNotice(null);
    setPublishError(null);
    setDraft((prev) => ({
      ...prev,
      idea,
      themeId,
      updatedAt: new Date().toISOString(),
    }));
  }

  async function handleGenerate() {
    const idea = draft.idea.trim();
    if (!idea) {
      setGenError('Сначала напиши идею или выбери подсказку.');
      return;
    }
    setGenerating(true);
    setGenError(null);
    setPublishNotice(null);
    setPublishError(null);
    setHeroPreview(null);
    try {
      const { templateId, game } = await generateGame({
        idea,
        themeId: draft.themeId ?? undefined,
      });
      setDraft((prev) => ({
        ...prev,
        templateId,
        title: getGameTitle(game, 'Моя игра'),
        game,
        updatedAt: new Date().toISOString(),
      }));
      setCreateStep('workshop');
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Не получилось создать игру. Попробуй ещё раз.');
    } finally {
      setGenerating(false);
    }
  }

  function handlePreviewHero() {
    if (!heroInput.trim()) return;
    setHeroPreview(previewHeroChange(draft.game, heroInput));
  }

  function acceptHeroPreview() {
    if (!heroPreview) return;
    setDraft((prev) => ({
      ...prev,
      game: heroPreview,
      updatedAt: new Date().toISOString(),
    }));
    setHeroPreview(null);
    setHeroInput('');
    setHeroAcceptedPulse(true);
    window.setTimeout(() => setHeroAcceptedPulse(false), 700);
  }

  function cancelHeroPreview() {
    setHeroPreview(null);
  }

  function handlePublish() {
    setPublishNotice(null);
    setPublishError(null);

    if (!nickname) {
      openNickModal();
      return;
    }

    const heroName = getHeroName(draft.game);
    const textToVerify = `${draft.title} ${draft.idea} ${heroName}`;
    const safetyError = checkContentSafety(textToVerify);
    if (safetyError) {
      setPublishError(safetyError);
      return;
    }

    const snapshot: PublishedGame = {
      id: `game-${Date.now()}`,
      templateId: draft.templateId,
      title: draft.title || getGameTitle(draft.game, 'Новая игра'),
      idea: draft.idea.trim() || 'Авторский квест',
      themeId: draft.themeId,
      authorNickname: nickname,
      heroName,
      publishedAt: new Date().toISOString(),
      game: structuredClone(draft.game),
    };

    setCatalog((prev) => [snapshot, ...prev]);
    setPublishNotice('Ура! Игра опубликована и уже ждёт друзей в каталоге.');
    setConfettiKey((k) => k + 1);
  }

  const mascotMood: FoxMood = generating
    ? (genFlight ? 'flight' : 'ponder')
    : genError
      ? 'retry'
      : publishNotice
        ? 'celebrate'
        : isNodding
          ? 'head-nod'
          : 'head-only';

  const mascotSpeech = genError
    ? 'Ой, звёздочка ускользнула! Твоя идея на месте — попробуем ещё раз?'
    : createStep === 'idea'
      ? ideaFocused
        ? 'Ого, интересная идея! Дописывай, я внимательно слушаю…'
        : 'Придумай героя и цель — или нажми на любую тему ниже!'
      : publishNotice
        ? publishNotice
        : 'Игра готова! Сначала проверь её, по желанию смени героя и публикуй.';

  if (playSession) {
    const game = playSession.game;
    const onBack = () => returnToIntro(playSession);
    const yodaTrip: SpaceRoute | undefined = playSession.trip
      ?? ('kind' in game && game.kind === 'yoda-route' ? game : undefined);
    const yo = Boolean(yodaTrip) || playSession.identity === yoCard.id;
    const onPlan = yo ? () => {
      closeYodaEntry();
      setShowYodaForm(true);
    } : undefined;
    const intro = { onBack: closeYodaEntry, onPlay: () => startPlaying(playSession) };

    const isSpace = yo || playSession.templateId === 'space-v1' || ('kind' in game && game.kind === 'space');
    const spaceDraft: SpaceDraftGame | undefined = !yo && isSpace && 'kind' in game && game.kind === 'space'
      ? (game as SpaceDraftGame)
      : undefined;
    const storyStageTitle = 'stages' in game && Array.isArray(game.stages)
      ? game.stages[0]?.title ?? ''
      : '';

    return (
      <div ref={playerRoot} className="game-player-shell">
        {playSession.started && <GameOrnaments themeId={playSession.themeId} identity={playSession.identity ?? playSession.title}
          story={`${playSession.idea ?? ''} ${playSession.title} ${storyStageTitle}`} />}
        {isSpace
          ? playSession.started
            ? <SpacePlayer fullscreenRoot={playerRoot} onBack={onBack} yo={yo} trip={yodaTrip} game={spaceDraft} />
            : <SpaceIntro {...intro} yo={yo} trip={yodaTrip} onPlan={onPlan}
                game={spaceDraft} title={playSession.title} description={playSession.description} />
          : playSession.started
            ? <BearWalk game={game as WalkGame} landscape fullscreenRoot={playerRoot} onBack={onBack} />
            : <GameIntro game={game as WalkGame} title={playSession.title} description={playSession.description} {...intro} />}
      </div>
    );
  }

  if (showYodaForm) return <YodaRoutePanel initialId={yodaLink()} onReady={acceptYodaRoute} onBack={closeYodaEntry} />;

  return (
    <>
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setRoute('home')}>
          <span className="brand-icon" aria-hidden="true">✦</span>
          Игролёт
        </button>
        <nav className="desktop-nav" aria-label="Основное меню">
          <button type="button" aria-current={route === 'home' ? 'page' : undefined} onClick={() => setRoute('home')}>
            Главная
          </button>
          <button type="button" aria-current={route === 'create' ? 'page' : undefined} onClick={() => setRoute('create')}>
            Создание
          </button>
          <button type="button" aria-current={route === 'catalog' ? 'page' : undefined} onClick={() => setRoute('catalog')}>
            Каталог
          </button>
        </nav>
        <button type="button" className="nick-chip" onClick={openNickModal}>
          {nickname ? `@${nickname}` : 'Войти'}
        </button>
      </header>

      <main id="app" tabIndex={-1}>
        {route === 'home' && (
          <div className="screen-fade" key="screen-home">
            <section className="hero">
              <div className="hero-copy">
                <span className="hero-label"><b aria-hidden="true">✦</b> Мастерская игр</span>
                <h1>Какую игру<br /><em>придумаем?</em></h1>
                <p key={homeQuipIndex} className="hero-quip">{HOME_QUIPS[homeQuipIndex]}</p>
              </div>
              <FoxHeroStage onTap={() => setHomeQuipIndex((i) => (i + 1) % HOME_QUIPS.length)} />
            </section>

            <div className="actions">
              <button
                type="button"
                className="action create-action"
                onClick={() => {
                  setCreateStep('idea');
                  setRoute('create');
                }}
              >
                <span className="action-symbol" aria-hidden="true">✦</span>
                <span>Создать игру</span>
                <span className="arrow" aria-hidden="true">↗</span>
              </button>
              <button type="button" className="action catalog-action" onClick={() => setRoute('catalog')}>
                <span className="action-symbol grid-symbol" aria-hidden="true">▦</span>
                <span>Открыть каталог</span>
                <span className="arrow" aria-hidden="true">→</span>
              </button>
            </div>

            <article className="quest-card featured-card">
              <SpaceThumb />
              <div className="quest-details">
                <span className="category"><i />Космическое приключение</span>
                <h2>{spaceCard.title}</h2>
                <p>{spaceCard.idea}</p>
              </div>
              <button type="button" className="round-play" aria-label={`Запустить «${spaceCard.title}»`}
                onClick={() => setPlaySession(spaceCard)}>▶</button>
            </article>
            <article className="quest-card featured-card">
              <SpaceThumb yo />
              <div className="quest-details">
                <span className="category"><i />Космическое приключение</span>
                <h2>{yoCard.title}</h2>
                <p>{yoCard.idea}</p>
              </div>
              <button type="button" className="round-play" aria-label="Открыть игру Йоды"
                onClick={() => setPlaySession({ ...yoCard, identity: yoCard.id })}>▶</button>
            </article>
            <article className="quest-card featured-card">
              <ForestThumb />
              <div className="quest-details">
                <span className="category"><i />Пробный квест</span>
                <h2>Тропа светлячка</h2>
                <p>Помоги мишке добраться до домика за озером.</p>
              </div>
              <button
                type="button"
                className="round-play"
                aria-label="Попробовать квест «Тропа светлячка»"
                onClick={() => setPlaySession(fireflyDemo)}
              >
                ▶
              </button>
            </article>
          </div>
        )}

        {route === 'create' && (
          <div className="screen-fade" key={`screen-create-${createStep}`}>
            <div className="subpage-bar">
              <button
                type="button"
                className="back"
                onClick={() => (createStep === 'workshop' ? setCreateStep('idea') : setRoute('home'))}
              >
                {createStep === 'workshop' ? '← Изменить идею' : '← На главную'}
              </button>
              <div className="step-pills" aria-label="Этапы создания">
                <span className={`step-pill${createStep === 'idea' ? ' active' : ''}`}>1. Идея</span>
                <span className={`step-pill${createStep === 'workshop' ? ' active' : ''}`}>2. Мастерская</span>
              </div>
            </div>

            {generating ? (
              <section className="flight-loader" role="status" aria-live="polite">
                <div className="flight-loader-sky">
                  <b className="star star-one" aria-hidden="true">✦</b>
                  <b className="star star-two" aria-hidden="true">✦</b>
                  <b className="star star-three" aria-hidden="true">✧</b>
                  <FoxMascot mood={genFlight ? 'flight' : 'ponder'} size="hero" preload={['flight']} />
                </div>
                <h2>Лисёнок Лёт собирает игру…</h2>
                <p className="flight-step-text" key={loaderStepIdx}>{LOADER_STEPS[loaderStepIdx]}</p>
                <div className="flight-progress" aria-hidden="true">
                  <div className="flight-progress-bar" />
                </div>
              </section>
            ) : (
              <>
                <div className="mascot-banner" role="status">
                  <div className="mascot-badge">
                    <FoxMascot mood={mascotMood} size="mini" mirror preload={['head-nod']} />
                    {confettiKey > 0 && publishNotice && (
                      <div className="confetti-burst" key={confettiKey} aria-hidden="true">
                        {CONFETTI_STARS.map((c, idx) => (
                          <span
                            key={idx}
                            style={{
                              color: c.color,
                              '--tx': c.tx,
                              '--ty': c.ty,
                              '--rot': c.rot,
                              animationDelay: c.delay,
                            } as CSSProperties}
                          >
                            {c.sym}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mascot-bubble">{mascotSpeech}</p>
                </div>

                {createStep === 'idea' ? (
                  <section className="editor">
                    <div className="editor-head">
                      <h1>Твоя идея</h1>
                    </div>

                    <label htmlFor="idea">Опиши игру</label>
                    <textarea
                      id="idea"
                      rows={4}
                      value={draft.idea}
                      placeholder="Например, кот ищет пропуск в волшебный сад…"
                      onFocus={() => setIdeaFocused(true)}
                      onBlur={() => setIdeaFocused(false)}
                      onChange={(e) => updateIdea(e.target.value, null)}
                    />

                    <button
                      type="button"
                      className="hint-button"
                      aria-expanded={openHints}
                      onClick={() => setOpenHints((v) => !v)}
                    >
                      <span aria-hidden="true">✦</span> {openHints ? 'Скрыть подсказки тем' : 'Помоги придумать'}
                    </button>

                    {openHints && (
                      <div className="prompts">
                        {THEMES.map((theme, idx) => (
                          <button
                            key={theme.id}
                            type="button"
                            style={{ '--stagger': idx } as CSSProperties}
                            className={`stagger-item${draft.themeId === theme.id ? ' active-prompt' : ''}`}
                            onClick={() => updateIdea(theme.idea, theme.id)}
                          >
                            <span aria-hidden="true">{THEME_ICONS[theme.id] ?? '✦'}</span> {theme.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {genError && (
                      <div className="error-box" role="alert">
                        <p>{genError}</p>
                        <button type="button" className="secondary-btn" onClick={handleGenerate}>
                          Повторить
                        </button>
                      </div>
                    )}

                    <div className="editor-actions">
                      <button
                        type="button"
                        className="generate-button"
                        disabled={generating}
                        onClick={handleGenerate}
                      >
                        ✦ Создать игру
                      </button>
                      <button
                        type="button"
                        className="ghost-link"
                        onClick={() => setCreateStep('workshop')}
                      >
                        Открыть текущий черновик («{draft.title}») →
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="workshop-stack">
                    <article className={`draft-hero-card${heroAcceptedPulse ? ' pulse-confirmed' : ''}`}>
                      {draft.game.cover?.image ? (
                        <img className="draft-cover" src={draft.game.cover.image} alt="" />
                      ) : 'kind' in draft.game ? (
                        <div className="draft-space-cover"><SpaceThumb /></div>
                      ) : draft.game.stages[0]?.background ? (
                        <img className="draft-cover" src={draft.game.stages[0].background} alt="" />
                      ) : (
                        <ForestThumb />
                      )}
                      <div className="draft-meta">
                        <span className="category"><i />Черновик готов</span>
                        <h1>{draft.title}</h1>
                        <div className="hero-current">
                          {'hero' in draft.game && ('neutralFace' in draft.game.hero || 'portrait' in draft.game.hero) && (draft.game.hero.neutralFace || draft.game.hero.portrait) && (
                            <img
                              className="hero-avatar"
                              src={draft.game.hero.neutralFace || draft.game.hero.portrait}
                              alt=""
                            />
                          )}
                          <span>Герой: <strong>{getHeroName(draft.game)}</strong></span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="try-button"
                        onClick={() => setPlaySession({
                          game: draft.game,
                          templateId: draft.templateId,
                          title: draft.title || 'Черновик',
                          description: 'goal' in draft.game ? draft.game.goal : undefined,
                          identity: draft.id,
                          idea: draft.idea,
                          themeId: draft.themeId,
                        })}
                      >
                        <span>Попробовать игру</span>
                        <span aria-hidden="true">▶</span>
                      </button>
                    </article>

                    {'hero' in draft.game && (
                      <section className="coral-card">
                        <div className="coral-head">
                          <span className="coral-tag">🐾 Редактор героя</span>
                          <h2>Поменять героя</h2>
                        </div>
                        <div className="hero-presets">
                          {HERO_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              className="preset-chip"
                              onClick={() => {
                                setHeroInput(preset);
                                setHeroPreview(previewHeroChange(draft.game, preset));
                              }}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="hero-edit-row">
                          <input
                            type="text"
                            value={heroInput}
                            placeholder="Или впиши своё имя героя…"
                            onChange={(e) => setHeroInput(e.target.value)}
                          />
                          <button type="button" className="coral-btn" onClick={handlePreviewHero}>
                            Примерить
                          </button>
                        </div>

                        {heroPreview && 'hero' in heroPreview && (
                          <div className="hero-preview-box">
                            {('happyPose' in heroPreview.hero || 'neutralFace' in heroPreview.hero) && (heroPreview.hero.happyPose || heroPreview.hero.neutralFace) && (
                              <img
                                className="hero-avatar hero-avatar-preview"
                                src={heroPreview.hero.happyPose || heroPreview.hero.neutralFace}
                                alt=""
                              />
                            )}
                            <div className="hero-preview-info">
                              <strong>Новый герой: {heroPreview.hero.name}</strong>
                              <p>Оставить в черновике?</p>
                              <div className="preview-buttons">
                                <button type="button" className="accept-btn" onClick={acceptHeroPreview}>
                                  Оставить
                                </button>
                                <button type="button" className="secondary-btn" onClick={cancelHeroPreview}>
                                  Отменить
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </section>
                    )}

                    <section className="publish-card">
                      {publishError && <p className="error-text" role="alert">{publishError}</p>}
                      {publishNotice && (
                        <div className="success-box" role="status">
                          <p>{publishNotice}</p>
                          <button type="button" className="catalog-pill-btn" onClick={() => setRoute('catalog')}>
                            Открыть в каталоге →
                          </button>
                        </div>
                      )}
                      <button type="button" className="publish-btn" onClick={handlePublish}>
                        Опубликовать игру в каталог
                      </button>
                    </section>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {route === 'catalog' && (
          <div className="screen-fade" key="screen-catalog">
            <button type="button" className="back" onClick={() => setRoute('home')}>
              ← На главную
            </button>
            <section className="catalog-head">
              <h1>Каталог игр</h1>
              <p>Выбирай любую игру других авторов и проходи прямо на телефоне.</p>
            </section>

            <div className="catalog-toolbar">
              <input
                type="search"
                className="catalog-search"
                value={searchQuery}
                placeholder="Поиск по названию, идее или автору…"
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className="filter-toggle"
                onClick={() => setFilterDrawerOpen(true)}
              >
                Фильтр{selectedTheme ? ' • 1' : ''}
              </button>
            </div>

            <div className="quick-themes" role="group" aria-label="Быстрый фильтр по темам">
              <button
                type="button"
                className={selectedTheme === null ? 'active' : undefined}
                onClick={() => setSelectedTheme(null)}
              >
                Все
              </button>
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={selectedTheme === theme.id ? 'active' : undefined}
                  onClick={() => setSelectedTheme(selectedTheme === theme.id ? null : theme.id)}
                >
                  <span aria-hidden="true">{THEME_ICONS[theme.id] ?? '✦'}</span> {theme.badge}
                </button>
              ))}
            </div>

            <div className="catalog-grid">
              {filteredCatalog.length === 0 ? (
                <p className="empty-catalog">Пока нет игр по этому запросу.</p>
              ) : (
                filteredCatalog.map((item, idx) => {
                  const themeLabel = THEMES.find((t) => t.id === item.themeId)?.badge ?? 'Своя тема';
                  const themeIcon = item.themeId ? THEME_ICONS[item.themeId] ?? '✦' : '✦';
                  const cover = ('cover' in item.game ? item.game.cover?.image : undefined)
                    ?? ('kind' in item.game ? null : item.game.stages[0]?.background);
                  return (
                    <article
                      className="catalog-card stagger-item"
                      style={{ '--stagger': idx } as CSSProperties}
                      key={item.id}
                    >
                      <div className="catalog-card-media">
                        {cover ? (
                          <img className="catalog-cover" src={cover} alt="" loading="lazy" />
                        ) : 'kind' in item.game ? (
                          <SpaceThumb />
                        ) : (
                          <div className="catalog-cover-fallback"><ForestThumb /></div>
                        )}
                        <span className="theme-badge">{themeIcon} {themeLabel}</span>
                      </div>
                      <div className="catalog-card-body">
                        <h2>{item.title}</h2>
                        <p className="catalog-idea">{item.idea}</p>
                        <div className="catalog-card-footer">
                          <div className="catalog-meta">
                            <span>🐾 {item.heroName}</span>
                            <span>@{item.authorNickname}</span>
                          </div>
                          <button
                            type="button"
                            className="round-play"
                            aria-label={`Запустить «${item.title}»`}
                            onClick={() => setPlaySession({
                              game: item.game,
                              templateId: 'templateId' in item ? item.templateId : undefined,
                              title: item.title,
                              description: 'goal' in item.game ? item.game.goal : undefined,
                              identity: item.id,
                              idea: item.idea,
                              themeId: item.themeId,
                            })}
                          >
                            ▶
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      <nav className="mobile-tabbar" aria-label="Мобильное меню">
        <button type="button" aria-current={route === 'home' ? 'page' : undefined} onClick={() => setRoute('home')}>
          <span aria-hidden="true">⌂</span>
          <span>Главная</span>
        </button>
        <button type="button" aria-current={route === 'create' ? 'page' : undefined} onClick={() => setRoute('create')}>
          <span aria-hidden="true">✦</span>
          <span>Создать</span>
        </button>
        <button type="button" aria-current={route === 'catalog' ? 'page' : undefined} onClick={() => setRoute('catalog')}>
          <span aria-hidden="true">▦</span>
          <span>Каталог</span>
        </button>
      </nav>

      {filterDrawerOpen && (
        <div className="drawer-backdrop" onClick={() => setFilterDrawerOpen(false)}>
          <aside
            className="filter-drawer"
            aria-label="Фильтр по темам"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2>Темы игр</h2>
              <button type="button" onClick={() => setFilterDrawerOpen(false)} aria-label="Закрыть">✕</button>
            </div>
            <div className="drawer-themes">
              <button
                type="button"
                className={selectedTheme === null ? 'active' : undefined}
                onClick={() => { setSelectedTheme(null); setFilterDrawerOpen(false); }}
              >
                Все темы
              </button>
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={selectedTheme === theme.id ? 'active' : undefined}
                  onClick={() => { setSelectedTheme(theme.id); setFilterDrawerOpen(false); }}
                >
                  {THEME_ICONS[theme.id] ?? '✦'} {theme.label}
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {nickModalOpen && (
        <div className="drawer-backdrop" onClick={() => setNickModalOpen(false)}>
          <form className="nick-modal" onSubmit={submitNickname} onClick={(e) => e.stopPropagation()}>
            <h2>Как тебя звать?</h2>
            <p>Введи игровой никнейм. Телефон и почта не нужны.</p>
            <input
              type="text"
              value={nickInput}
              placeholder="Например, ЛётчикМакс"
              onChange={(e) => setNickInput(e.target.value)}
              autoFocus
            />
            {nickError && <p className="error-text" role="alert">{nickError}</p>}
            <div className="preview-buttons">
              <button type="submit" className="accept-btn">Сохранить никнейм</button>
              <button type="button" className="secondary-btn" onClick={() => setNickModalOpen(false)}>
                Отмена
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
