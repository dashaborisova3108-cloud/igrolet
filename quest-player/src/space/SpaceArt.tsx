import { useEffect, useId, useState } from 'react';
import { preload } from 'react-dom';
import { WalkCharacter } from '../WalkCharacter';
import { spaceFootOffset, spaceGame, type SpaceState } from '../../../shared/space/space-game';
import { isSpaceRoute, type SpaceRoute } from '../../../shared/space/route';
import routeExample from '../../../shared/space/yoda-route-example.json';
import mira from './mira.png';
import props from './props.png';
import launch from './launch.png';
import cosmos from './cosmos.png';
import yoDeck from './yo-deck.webp';
import miraPosterIdle from './mira-poster-idle.webp';
import miraPosterReach from './mira-poster-reach.webp';
import miraPosterWink from './mira-poster-wink.webp';
import yoPoses from './yo-poses.webp';
import yoShip from './yo-ship.webp';
import './space.css';

export const spaceCard = {
  id: 'mira-space', title: 'Мира и потерянная звёздочка', themeId: 'space',
  idea: 'Запусти ракету и найди звёздочку на Луне.',
  authorNickname: 'Игролёт', heroName: 'Мира', game: spaceGame,
};

export const demoYodaTrip = isSpaceRoute(routeExample.game) ? routeExample.game : undefined;

export const yoCard = {
  id: 'yo-space', title: 'Йода и потерянная звёздочка', themeId: 'space',
  idea: 'Открой шлюз, выйди на орбиту и найди звёздочку на Луне.',
  authorNickname: 'Игролёт', heroName: 'Йода', game: spaceGame, trip: demoYodaTrip,
};

// Each viewBox isolates one hand-painted pose without stretching it.
const parts = {
  rocket: '88 8 341 492', ship: '543 106 478 316', diamond: '1177 80 222 344',
  star: '98 590 328 319', rock: '541 576 432 369',
};
export function Prop({ id, className }: { id: keyof typeof parts; className?: string }) {
  return <svg className={className} viewBox={parts[id]} aria-hidden="true">
    <image href={props} width="1536" height="1024"/>
  </svg>;
}

export function DragDiamond() {
  const patternId = useId();
  const [, , cropWidth, cropHeight] = parts.diamond.split(' ').map(Number);
  const height = 37;
  const width = height * cropWidth / cropHeight;
  const bounds = { x: -width / 2, y: -height / 2, width, height };
  // A bounded fill prevents the animated group from exposing other sprites on the sheet.
  return <>
    <defs>
      <pattern id={patternId} {...bounds} viewBox={parts.diamond} patternUnits="userSpaceOnUse">
        <image href={props} width="1536" height="1024"/>
      </pattern>
    </defs>
    <rect {...bounds} fill={`url(#${patternId})`}/>
  </>;
}

export function MiraBackpack() {
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M17 11V8a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3" fill="none" stroke="#ffda91" strokeWidth="3" strokeLinecap="round"/>
    <rect x="7" y="12" width="34" height="31" rx="8" fill="#72588a" stroke="#f4c989" strokeWidth="2"/>
    <rect x="11" y="10" width="26" height="31" rx="8" fill="#ffe5ab" stroke="#bc8d66" strokeWidth="1.5"/>
    <path d="M13 18a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v3a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3Z" fill="#f3b77f"/>
    <rect x="16" y="24" width="16" height="12" rx="4" fill="#8972a6"/>
    <path d="m24 25 1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4Z" fill="#fff1b7"/>
  </svg>;
}

// Bottom of the painted soles within each sprite cell, excluding the transparent margins.
const miraContactRows = [409, 387, 406, 391, 327, 410, 409, 410] as const;
const yoContactRows = [483, 483, 482, 383, 482, 483] as const;
const frames = [[216,0],[662,0],[1100,0],[1542,0],[241,444],[691,444],[1097,444],[1541,444]];
function Pose({ index, className }: { index: number; className?: string }) {
  const [x,y] = frames[index];
  return <svg className={className} viewBox={`${x-211} ${y} 422 422`} aria-hidden="true"
    style={{translate:`0 ${spaceFootOffset(422,miraContactRows[index])}`}}>
    <image href={mira} width="1774" height="887"/>
  </svg>;
}
export function Mira({ s, bottom, name = "Мира" }: { s: SpaceState; bottom: string; name?: string }) {
  const moon = ['moon','rescue','won'].includes(s.phase);
  const happy = s.joy > 0 || s.phase === 'rescue' || s.phase === 'won';
  const airborne = s.y !== 0 || s.vy !== 0;
  const frame = airborne ? 4 : s.duck ? 5 : s.moving ? [1,2,3,2][Math.floor(s.stride / 27) % 4] : happy ? 7 : 0;
  return <WalkCharacter name={name} sheet={mira} blinkSheet={mira} crouchPose={mira}
    state={{...s, grounded: !airborne, joyRemaining: happy ? 1 : 0}}
    left={`${s.x/9.6}%`} bottom={bottom} crouching={s.duck} verticalSpeed={s.vy}>
    <div className={`mira-figure pose-${frame}`}>
      <Pose index={frame} className={frame === 0 ? 'mira-open' : ''}/>
      {frame === 0 && <Pose index={6} className="mira-blink"/>}
      {moon && <span className="mira-helmet"/>}
      {!airborne && s.phase === 'meadow' && s.joy > 0 && <span className="mira-pickup-spark" aria-hidden="true"/>}
    </div>
  </WalkCharacter>;
}

function YoPose({ frame = 0, className }: { frame?: number; className?: string }) {
  const x = frame % 3 * 512;
  const y = Math.floor(frame / 3) * 512;
  return <svg className={className} viewBox={`${x} ${y} 512 512`} aria-hidden="true"
    style={{translate:`0 ${spaceFootOffset(512,yoContactRows[frame])}`}}>
    <image href={yoPoses} width="1536" height="1024"/>
  </svg>;
}

export function Yo({ s, bottom }: { s: SpaceState; bottom: string }) {
  const airborne = s.y !== 0 || s.vy !== 0;
  const frame = airborne ? 3 : s.duck ? 4 : s.moving
    ? 1 + Math.floor(s.stride / 29) % 2 : 0;
  // Idle and blink use the same front-facing pose from either direction.
  const facing = frame === 0 ? 1 : s.facing;
  return <WalkCharacter name="Йода" sheet={yoPoses}
    state={{...s, facing, grounded: !airborne, joyRemaining: 0}}
    left={`${s.x / 9.6}%`} bottom={bottom} crouching={s.duck} verticalSpeed={s.vy}>
    <div className={`mira-figure yo-figure pose-${frame === 3 ? 4 : frame}`} data-pose={frame === 0 ? 'front' : 'profile'}>
      <YoPose frame={frame} className={frame === 0 ? 'mira-open' : undefined}/>
      {frame === 0 && <YoPose frame={5} className="mira-blink"/>}
    </div>
  </WalkCharacter>;
}

export function YoPilot() {
  return <svg className="yo-pilot" viewBox="225 29 99 104" role="img" aria-label="Йода в кабине">
    <image href={yoPoses} width="1536" height="1024"/>
  </svg>;
}

export function YoShip() {
  return <img className="yo-shuttle" src={yoShip} alt="" draggable={false}/>;
}

export function PowerCell() {
  return <span className="yo-power-cell" aria-hidden="true"><i /></span>;
}

export function SpaceThumb({ yo = false }: { yo?: boolean }) {
  if (yo) return <div className="forest-art space-thumb yo-thumb" aria-hidden="true"><YoPose/></div>;
  return <div className="forest-art space-thumb" aria-hidden="true">
    <Pose index={1}/><Prop id="diamond"/><Prop id="rocket"/>
  </div>;
}

type SpaceCoverSource = { author: string; url: string; license: string };
type SpaceCover = { image: string; desktopImage?: string; source?: SpaceCoverSource; desktopSource?: SpaceCoverSource };
export type SpaceDraftGame = {
  kind: 'space';
  title?: string;
  goal?: string;
  hero?: {
    name?: string;
    preset?: string;
  };
  stages?: ReadonlyArray<{
    kind?: string;
    title?: string;
    hint?: string;
    terrain?: string;
  }>;
  cover?: SpaceCover;
};

export function SpaceIntro({onPlay, onBack, onPlan, yo = false, trip, game, title, description}: {
  onPlay: () => void; onBack: () => void; onPlan?: () => void; yo?: boolean; trip?: SpaceRoute; game?: SpaceDraftGame; title?: string; description?: string;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches
  );

  useEffect(() => {
    setCoverFailed(false);
  }, [game?.cover?.image, game?.cover?.desktopImage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(pointer: fine)');
    const sync = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const cover = !yo ? game?.cover : undefined;
  const hasCustomCover = Boolean(cover?.image) && !coverFailed;
  const activeSource = hasCustomCover
    ? (isDesktop && cover?.desktopImage ? (cover.desktopSource ?? cover.source) : cover?.source)
    : undefined;
  const customTitle = !yo && !trip ? (game?.title || title) : undefined;
  const showBuiltInTitle = !customTitle || customTitle === spaceCard.title;
  const subtitle = trip?.goal ?? game?.goal ?? description ?? (yo ? yoCard : spaceCard).idea;

  const introArt = yo ? [yoDeck, yoPoses, yoShip] : [miraPosterIdle, miraPosterReach, miraPosterWink, launch, mira, props];
  for (const href of [...introArt, cosmos]) preload(href, {as: 'image'});
  return <main className={`space-intro ${yo ? 'yo-intro' : 'mira-intro'}${hasCustomCover ? ' space-intro-custom' : ''}`} aria-labelledby="space-title">
    <button className="space-back" onClick={onBack}>← Назад</button>
    {hasCustomCover && cover && <picture>
      {cover.desktopImage && <source media="(pointer: fine)" srcSet={cover.desktopImage}/>}
      <img className="space-custom-cover" src={cover.image} alt="" draggable={false} fetchPriority="high"
        onError={() => setCoverFailed(true)}/>
    </picture>}
    {yo ? <div className="yo-cover-hero" role="img" aria-label="Йода на борту корабля">
      <div className="cover-hero-motion"><YoPose className="mira-open"/><YoPose frame={5} className="mira-blink"/></div>
    </div> : !hasCustomCover && <div className="mira-cover-stage">
      <div className="cover-hero-motion">
        <img className="mira-cover-frame mira-cover-idle" src={miraPosterIdle} alt="Мира тянется к звёздочке" fetchPriority="high" draggable={false}/>
        <img className="mira-cover-frame mira-cover-reach" src={miraPosterReach} alt="" aria-hidden="true" draggable={false}/>
        <img className="mira-cover-frame mira-cover-wink" src={miraPosterWink} alt="" aria-hidden="true" draggable={false}/>
      </div>
      <Prop id="star" className="mira-cover-star"/>
    </div>}
    <div className="space-intro-copy">
      <h1 id="space-title">{trip ? <>Йода <em>{trip.destination}</em></> : showBuiltInTitle ? <>{yo ? 'Йода' : 'Мира'} и потерянная <em>звёздочка</em></> : customTitle}</h1>
      <div className="space-intro-actions">
      <p>{yo ? subtitle : subtitle.replace(/\.$/u, '')}</p>
      {activeSource && <p className="space-cover-source">
        Иллюстрация: <a href={activeSource.url} target="_blank" rel="noreferrer">{activeSource.author}</a> ({activeSource.license})
      </p>}
      <button type="button" className="space-play" onClick={onPlay}>
        {yo ? <span aria-hidden="true">▶</span> : <svg className="mira-play-icon" aria-hidden="true" viewBox="0 0 24 24">
          <path fill="currentColor" d="M5 5.2c0-1.6 1.7-2.6 3.1-1.8l12 6.8a2.1 2.1 0 0 1 0 3.6l-12 6.8C6.7 21.4 5 20.4 5 18.8Z"/>
        </svg>} Играть
      </button>
      {onPlan && <button className="yo-plan" onClick={onPlan}>Задать маршрут Йоды</button>}
      {trip?.orbit && trip.landing && <details className="yo-credits">
        <summary>Источники фонов</summary>
        {[trip.orbit, trip.landing].map(photo => (
          <p key={photo.source}>
            <a href={photo.source} target="_blank" rel="noreferrer">{photo.title}</a> — {photo.author}.{' '}
            <a href={photo.license} target="_blank" rel="noreferrer">Лицензия</a>.
          </p>
        ))}
      </details>}
      </div>
    </div>
  </main>;
}
