import { useEffect, useState } from 'react';
import { preload } from 'react-dom';
import { WalkCharacter } from '../../../quest-player/src/WalkCharacter';
import type { WalkGame } from '../../../shared/contracts/game';
import type { GameCover } from '../types';
import './game-intro.css';

const idlePose = { grounded: true, moving: false, stride: 0, facing: 1, joyRemaining: 0 } as const;
const greenhouseBackground = '/quest-art/greenhouse-side-view.jpg';

export function GameIntro({ game, title, description, heroSpriteUrl, onBack, onPlay }: {
  game: WalkGame & { cover?: GameCover };
  title: string;
  description?: string;
  heroSpriteUrl?: string;
  onBack: () => void;
  onPlay: () => void;
}) {
  const { hero, stages: [scene], cover } = game;
  const customHero = heroSpriteUrl || hero.customSprite;
  const greenhouse = scene.background === greenhouseBackground;
  const [greeting, setGreeting] = useState(false);
  const [useScene, setUseScene] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches
  );

  useEffect(() => {
    setUseScene(false);
    setFailed(false);
  }, [cover?.image, cover?.desktopImage, scene.background]);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)');
    const sync = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const hasCustomCover = Boolean(cover?.image) && !useScene;
  const showBuiltInGreenhouse = !hasCustomCover && greenhouse && !useScene;
  const desktopSrc = hasCustomCover ? cover?.desktopImage : showBuiltInGreenhouse ? '/quest-art/greenhouse-background.jpg' : undefined;
  const primarySrc = hasCustomCover
    ? cover!.image
    : showBuiltInGreenhouse
      ? '/quest-art/greenhouse-title.webp'
      : scene.background;
  const activeSource = hasCustomCover
    ? (isDesktop && cover?.desktopImage ? (cover.desktopSource ?? cover.source) : cover?.source)
    : undefined;

  // Warm up the first scene while the player reads the welcome screen.
  preload(scene.background, { as: 'image' });
  if (scene.platform) preload(scene.platform.image, { as: 'image' });
  if (scene.target.closedImage) preload(scene.target.closedImage, { as: 'image' });

  return (
    <div className="game-intro-shell">
      <main className={`game-intro${greenhouse ? ' game-intro-greenhouse' : ''}`} aria-labelledby="game-intro-title">
        {!failed && (
          <picture>
            {desktopSrc && <source media="(pointer: fine)" srcSet={desktopSrc} />}
            <img className={`game-intro-background${hasCustomCover ? ' game-intro-custom-cover' : ''}`}
              src={primarySrc}
              alt="" draggable={false} fetchPriority="high"
              onError={() => (hasCustomCover || showBuiltInGreenhouse) ? setUseScene(true) : setFailed(true)} />
          </picture>
        )}
        <header className="game-intro-header">
          <button type="button" className="game-intro-back" onClick={onBack}>← Назад</button>
          <h1 id="game-intro-title">{title}</h1>
        </header>
        {failed ? (
          <div className="game-intro-retry" role="alert">
            Не удалось загрузить картинки. Проверь подключение к игре.
            <button type="button" onClick={() => { setUseScene(false); setFailed(false); }}>Загрузить ещё раз</button>
          </div>
        ) : hasCustomCover ? (
          <div aria-hidden="true" />
        ) : (
          <div className={`game-intro-art${greeting ? ' game-intro-art-greeting' : ''}`}>
            {/* WalkCharacter uses CSS backgrounds, which do not emit image errors. */}
            {!customHero && <img hidden alt="" src={hero.walkSheet} onError={() => setFailed(true)} />}
            <div className="game-intro-hero-motion"
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) setGreeting(false);
              }}>
              {customHero || hero.portrait
                ? <img className="game-intro-portrait" src={customHero || hero.portrait} alt={hero.name} draggable={false}
                    onError={() => setFailed(true)} />
                : <WalkCharacter sheet={hero.walkSheet} neutralFace={hero.neutralFace} blinkSheet={hero.blinkSheet} name={hero.name}
                    state={{ ...idlePose, grounded: !greeting }} left="50%" bottom="0" />}
            </div>
            <button type="button" className="game-intro-hero-button" aria-label={`Поздороваться с героем «${hero.name}»`}
              onClick={() => setGreeting(true)} />
          </div>
        )}
        <footer className="game-intro-footer">
          <p>{description ?? scene.messages.start}</p>
          {activeSource && (
            <p className="game-intro-source">
              Иллюстрация: <a href={activeSource.url} target="_blank" rel="noreferrer">{activeSource.author}</a> ({activeSource.license})
            </p>
          )}
          <button type="button" className="game-intro-play" onClick={onPlay} disabled={failed}>
            <span aria-hidden="true">▶</span> Играть
          </button>
        </footer>
      </main>
    </div>
  );
}
