import { GamePlayIcon } from '../GameHud';
import { useId } from 'react';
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
export function Mira({ s, bottom }: { s: SpaceState; bottom: string }) {
  const moon = ['moon','rescue','won'].includes(s.phase);
  const happy = s.joy > 0 || s.phase === 'rescue' || s.phase === 'won';
  const airborne = s.y !== 0 || s.vy !== 0;
  const frame = airborne ? 4 : s.duck ? 5 : s.moving ? [1,2,3,2][Math.floor(s.stride / 27) % 4] : happy ? 7 : 0;
  return <WalkCharacter name="Мира" sheet={mira} blinkSheet={mira} crouchPose={mira}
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

export function SpaceIntro({onPlay, onBack, onPlan, yo = false, trip}: {
  onPlay: () => void; onBack: () => void; onPlan?: () => void; yo?: boolean; trip?: SpaceRoute;
}) {
  const introArt = yo ? [yoDeck, yoPoses, yoShip] : [miraPosterIdle, miraPosterReach, launch, mira, props];
  for (const href of [...introArt, cosmos]) preload(href, {as: 'image'});
  return <main className={`space-intro ${yo ? 'yo-intro' : 'mira-intro'}`} aria-labelledby="space-title">
    <button className="space-back" onClick={onBack}>← Назад</button>
    {yo ? <div className="yo-cover-hero" role="img" aria-label="Йода на борту корабля">
      <div className="cover-hero-motion"><YoPose className="mira-open"/><YoPose frame={5} className="mira-blink"/></div>
    </div> : <div className="mira-cover-stage">
      <div className="cover-hero-motion">
        <img className="mira-cover-frame mira-cover-idle" src={miraPosterIdle} alt="Мира в скафандре" fetchPriority="high" draggable={false}/>
        <img className="mira-cover-frame mira-cover-reach" src={miraPosterReach} alt="" draggable={false}/>
      </div>
      <Prop id="star" className="mira-cover-star"/>
    </div>}
    <div className="space-intro-copy">
      <h1 id="space-title">{trip ? <>Йода <em>{trip.destination}</em></> : <>{yo ? 'Йода' : 'Мира'} и потерянная <em>звёздочка</em></>}</h1>
      <div className="space-intro-actions">
      <p>{yo ? trip?.goal ?? yoCard.idea : spaceCard.idea.replace(/\.$/u, '')}</p>
      <button type="button" className="space-play" onClick={onPlay}>
        <GamePlayIcon /> Играть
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
