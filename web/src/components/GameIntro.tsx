import { GamePlayIcon } from '../../../quest-player/src/GameHud';
import { useState } from 'react';
import { preload } from 'react-dom';
import { WalkCharacter } from '../../../quest-player/src/WalkCharacter';
import type { WalkGame } from '../../../shared/contracts/game';
import './game-intro.css';

const idlePose = { grounded: true, moving: false, stride: 0, facing: 1, joyRemaining: 0 } as const;
const greenhouseBackground = '/quest-art/greenhouse-side-view.jpg';
const fireflyPoster = '/quest-art/firefly-cover.webp';
const fireflyScene = '/quest-art/firefly-cover-scene.webp';

export function GameIntro({ game, title, description, heroSpriteUrl, cover, onBack, onPlay }: {
  game: WalkGame;
  title: string;
  description?: string;
  heroSpriteUrl?: string;
  cover?: string;
  onBack: () => void;
  onPlay: () => void;
}) {
  const { hero, stages: [scene] } = game;
  const customHero = heroSpriteUrl || hero.customSprite;
  const greenhouse = scene.background === greenhouseBackground;
  const [greeting, setGreeting] = useState(false);
  const [useScene, setUseScene] = useState(false);
  const [failed, setFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const showCover = greenhouse && !useScene;
  const layeredCover = cover === fireflyPoster && !coverFailed;
  const poster = cover && !layeredCover && !coverFailed ? cover : undefined;

  // Warm up the first scene while the player reads the welcome screen.
  preload(scene.background, { as: 'image' });
  if (scene.platform) preload(scene.platform.image, { as: 'image' });
  if (scene.target.closedImage) preload(scene.target.closedImage, { as: 'image' });

  return (
    <div className="game-intro-shell">
      <main className={`game-intro${greenhouse ? ' game-intro-greenhouse' : ''}${poster ? ' game-intro-has-poster' : ''}`} aria-labelledby="game-intro-title">
        {!failed && (
          <picture>
            {showCover && !layeredCover && <source media="(pointer: fine)"
              srcSet="/quest-art/greenhouse-background.jpg" />}
            <img className="game-intro-background" src={layeredCover ? fireflyScene : showCover ? '/quest-art/greenhouse-title.webp' : scene.background}
              alt="" draggable={false} fetchPriority="high"
              onError={() => layeredCover ? setCoverFailed(true) : showCover ? setUseScene(true) : setFailed(true)} />
          </picture>
        )}
        <header className="game-intro-header">
          <button type="button" className="game-intro-back" onClick={onBack}>← Назад</button>
          <h1 id="game-intro-title">{title}</h1>
        </header>
        {poster ? (
          <img className="game-intro-custom-poster" src={poster} alt={hero.name} fetchPriority="high"
            draggable={false} onError={() => setCoverFailed(true)}/>
        ) : failed ? (
          <div className="game-intro-retry" role="alert">
            Не удалось загрузить картинки. Проверь подключение к игре.
            <button type="button" onClick={() => { setUseScene(false); setFailed(false); }}>Загрузить ещё раз</button>
          </div>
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
          <p>{(description ?? scene.messages.start).replace(/\.$/u, '')}</p>
          <button type="button" className="game-intro-play" onClick={onPlay} disabled={!poster && failed}>
            <GamePlayIcon /> Играть
          </button>
        </footer>
      </main>
    </div>
  );
}
