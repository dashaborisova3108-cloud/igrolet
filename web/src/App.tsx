import { useEffect, useMemo, useState } from 'react';
import { BearWalk } from '../../quest-player/src/BearWalk';
import { demoWalk } from '../../quest-player/src/walk-game';
import type { WalkGame } from '../../shared/contracts/game';
import type { DraftGame, PublishedGame } from './types';
import {
  THEMES,
  checkContentSafety,
  generateGame,
  loadCatalog,
  loadDraft,
  loadNickname,
  previewHeroChange,
  saveCatalog,
  saveDraft,
  saveNickname,
} from './api';
import { ForestThumb, RobotArt } from './components/RobotArt';

type Route = 'home' | 'create' | 'catalog';

type PlaySession = {
  game: WalkGame;
  title: string;
  returnTo: Route;
};

export function App() {
  const [route, setRoute] = useState<Route>('home');
  const [nickname, setNickname] = useState<string>(() => loadNickname());
  const [nickModalOpen, setNickModalOpen] = useState(false);
  const [nickInput, setNickInput] = useState(() => loadNickname());
  const [nickError, setNickError] = useState('');

  const [draft, setDraft] = useState<DraftGame>(() => loadDraft());
  const [openHints, setOpenHints] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [generatedOnce, setGeneratedOnce] = useState(false);

  const [heroInput, setHeroInput] = useState('');
  const [heroPreview, setHeroPreview] = useState<WalkGame | null>(null);

  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<PublishedGame[]>(() => loadCatalog());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [playSession, setPlaySession] = useState<PlaySession | null>(null);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    saveCatalog(catalog);
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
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
      const game = await generateGame({
        idea,
        themeId: draft.themeId ?? undefined,
      });
      setDraft((prev) => ({
        ...prev,
        title: game.stages[0]?.title || 'Моя игра',
        game,
        updatedAt: new Date().toISOString(),
      }));
      setGeneratedOnce(true);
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

    const textToVerify = `${draft.title} ${draft.idea} ${draft.game.hero.name}`;
    const safetyError = checkContentSafety(textToVerify);
    if (safetyError) {
      setPublishError(safetyError);
      return;
    }

    const snapshot: PublishedGame = {
      id: `game-${Date.now()}`,
      title: draft.title || draft.game.stages[0]?.title || 'Новая игра',
      idea: draft.idea.trim() || 'Авторский квест',
      themeId: draft.themeId,
      authorNickname: nickname,
      heroName: draft.game.hero.name,
      publishedAt: new Date().toISOString(),
      game: structuredClone(draft.game),
    };

    setCatalog((prev) => [snapshot, ...prev]);
    setPublishNotice('Игра опубликована! Теперь её можно открыть в общем каталоге.');
  }

  if (playSession) {
    return (
      <div className="player-shell">
        <div className="player-topbar">
          <button type="button" className="player-back" onClick={() => setPlaySession(null)}>
            ← Назад
          </button>
          <span className="player-title">{playSession.title}</span>
        </div>
        <BearWalk game={playSession.game} />
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setRoute('home')}>
          <span className="brand-icon" aria-hidden="true">✦</span>
          Игролёт
        </button>
        <nav aria-label="Основное меню">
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
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="hero-label"><b aria-hidden="true">✦</b> Мастерская игр</span>
                <h1>Какую игру<br /><em>придумаем?</em></h1>
                <p>Привет! Я робот Лёт. Помогу тебе придумать и собрать свою игру.</p>
              </div>
              <RobotArt />
            </section>

            <div className="actions">
              <button type="button" className="action create-action" onClick={() => setRoute('create')}>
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

            <article className="quest-card">
              <ForestThumb />
              <div className="quest-details">
                <span className="category"><i />Пробный квест</span>
                <h2>Тропа светлячка</h2>
                <p>Помоги мишке зажечь лесной костёр.</p>
              </div>
              <button
                type="button"
                className="round-play"
                aria-label="Попробовать квест «Тропа светлячка»"
                onClick={() => setPlaySession({ game: demoWalk, title: 'Тропа светлячка', returnTo: 'home' })}
              >
                ▶
              </button>
            </article>
          </>
        )}

        {route === 'create' && (
          <>
            <button type="button" className="back" onClick={() => setRoute('home')}>
              ← На главную
            </button>
            <section className="editor">
              <div className="editor-head">
                <span className="category"><i />Мастерская игр</span>
                <h1>Твоя идея</h1>
                <p>Кто герой твоей игры? Что с ним приключится?</p>
              </div>

              <label htmlFor="idea">Опиши игру</label>
              <textarea
                id="idea"
                rows={4}
                value={draft.idea}
                placeholder="Например, кот ищет пропуск в волшебный сад…"
                onChange={(e) => updateIdea(e.target.value, null)}
              />

              <button
                type="button"
                className="hint-button"
                aria-expanded={openHints}
                onClick={() => setOpenHints((v) => !v)}
              >
                <span aria-hidden="true">✦</span> Помоги придумать
              </button>

              {openHints && (
                <div className="prompts">
                  {THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      className={draft.themeId === theme.id ? 'active-prompt' : undefined}
                      onClick={() => updateIdea(theme.idea, theme.id)}
                    >
                      {theme.label}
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
                  {generating ? 'Робот Лёт собирает игру…' : 'Сгенерировать игру ✦'}
                </button>
                <button
                  type="button"
                  className="try-button"
                  onClick={() => setPlaySession({
                    game: draft.game,
                    title: draft.title || 'Черновик',
                    returnTo: 'create',
                  })}
                >
                  <span>Попробовать {generatedOnce ? `«${draft.title}»` : ''}</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              <div className="hero-editor">
                <h2>Редактор героя</h2>
                <p className="muted">Сейчас в игре герой: <strong>{draft.game.hero.name}</strong></p>
                <div className="hero-edit-row">
                  <input
                    type="text"
                    value={heroInput}
                    placeholder="Новое имя героя, например: Кот-пират"
                    onChange={(e) => setHeroInput(e.target.value)}
                  />
                  <button type="button" className="secondary-btn" onClick={handlePreviewHero}>
                    Предпросмотр
                  </button>
                </div>

                {heroPreview && (
                  <div className="preview-note hero-preview-box">
                    <div>
                      <strong>Предпросмотр героя: {heroPreview.hero.name}</strong>
                      <p>Спрайт готов к проверке. Оставить это изменение в черновике?</p>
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
              </div>

              <div className="publish-box">
                {publishError && <p className="error-text" role="alert">{publishError}</p>}
                {publishNotice && (
                  <div className="success-box" role="status">
                    <p>{publishNotice}</p>
                    <button type="button" className="secondary-btn" onClick={() => setRoute('catalog')}>
                      Открыть каталог →
                    </button>
                  </div>
                )}
                <button type="button" className="publish-btn" onClick={handlePublish}>
                  Опубликовать игру в каталог
                </button>
              </div>
            </section>
          </>
        )}

        {route === 'catalog' && (
          <>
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
                Темы{selectedTheme ? ': 1' : ''}
              </button>
            </div>

            {selectedTheme && (
              <div className="active-filter">
                <span>Тема: {THEMES.find((t) => t.id === selectedTheme)?.label ?? selectedTheme}</span>
                <button type="button" onClick={() => setSelectedTheme(null)}>Сбросить</button>
              </div>
            )}

            <div className="catalog-list">
              {filteredCatalog.length === 0 ? (
                <p className="empty-catalog">Пока нет игр по этому запросу.</p>
              ) : (
                filteredCatalog.map((item) => {
                  const themeLabel = THEMES.find((t) => t.id === item.themeId)?.badge ?? 'Своя тема';
                  return (
                    <article className="quest-card" key={item.id}>
                      <ForestThumb />
                      <div className="quest-details">
                        <span className="category"><i />{themeLabel} · @{item.authorNickname}</span>
                        <h2>{item.title}</h2>
                        <p>{item.idea} (Герой: {item.heroName})</p>
                      </div>
                      <button
                        type="button"
                        className="round-play"
                        aria-label={`Запустить «${item.title}»`}
                        onClick={() => setPlaySession({ game: item.game, title: item.title, returnTo: 'catalog' })}
                      >
                        ▶
                      </button>
                    </article>
                  );
                })
              )}
            </div>
          </>
        )}
      </main>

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
                  {theme.label}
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
