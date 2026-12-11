import { preload } from 'react-dom';
import { WalkCharacter } from '../WalkCharacter';
import { spaceGame, startSpace, type SpaceState } from '../../../shared/space/space-game';
import mira from './mira.png';
import props from './props.png';
import launch from './launch.png';
import cosmos from './cosmos.png';
import './space.css';

export const spaceCard = {
  id: 'mira-space', title: 'Мира и потерянная звёздочка', themeId: 'space',
  idea: 'Запусти ракету и найди звёздочку на Луне.',
  authorNickname: 'Игролёт', heroName: 'Мира', game: spaceGame,
};

// Each viewBox isolates one hand-painted pose without stretching it.
const parts = {
  rocket: '88 8 341 492', ship: '543 106 478 316', diamond: '1177 80 222 344',
  star: '98 590 328 319', rock: '541 576 432 369', leap: '1062 513 400 483',
};
export function Prop({ id, className }: { id: keyof typeof parts; className?: string }) {
  return <svg className={className} viewBox={parts[id]} aria-hidden="true">
    <image href={props} width="1536" height="1024"/>
  </svg>;
}

const frames = [[216,0],[662,0],[1100,0],[1542,0],[241,444],[691,444],[1097,444],[1541,444]];
function Pose({ index, className }: { index: number; className?: string }) {
  const [x,y] = frames[index];
  return <svg className={className} viewBox={`${x-211} ${y} 422 422`} aria-hidden="true">
    <image href={mira} width="1774" height="887"/>
  </svg>;
}
export function Mira({ s, bottom }: { s: SpaceState; bottom: string }) {
  const moon = ['moon','rescue','won'].includes(s.phase);
  const happy = s.joy > 0 || s.phase === 'rescue' || s.phase === 'won';
  const airborne = s.y > 0;
  const frame = airborne ? 4 : s.duck ? 5 : happy ? 7 :
    s.moving ? [1,2,3,2][Math.floor(s.stride / 27) % 4] : 0;
  return <WalkCharacter name="Мира" sheet={mira} blinkSheet={mira} crouchPose={mira}
    state={{...s, grounded: !airborne, joyRemaining: happy ? 1 : 0}}
    left={`${s.x/9.6}%`} bottom={bottom} crouching={s.duck}>
    <div className={`mira-figure pose-${frame}`}>
      {moon && airborne ? <Prop id="leap"/> : <>
        <Pose index={frame} className={frame === 0 ? 'mira-open' : ''}/>
        {frame === 0 && <Pose index={6} className="mira-blink"/>}
        {moon && <span className="mira-helmet"/>}
      </>}
    </div>
  </WalkCharacter>;
}

export function SpaceThumb() {
  return <div className="forest-art space-thumb" aria-hidden="true">
    <Pose index={1}/><Prop id="diamond"/><Prop id="rocket"/>
  </div>;
}

export function SpaceIntro({onPlay, onBack}: {onPlay: () => void; onBack: () => void}) {
  for (const href of [launch, mira, props, cosmos]) preload(href, {as: 'image'});
  return <main className="space-intro" aria-labelledby="space-title">
    <button className="space-back" onClick={onBack}>← Назад</button>
    <div className="space-poster">
      <Mira s={startSpace()} bottom="0%"/>
      <Prop id="star"/>
    </div>
    <div className="space-intro-copy">
      <h1 id="space-title">Мира и потерянная <em>звёздочка</em></h1>
      <p>{spaceCard.idea}</p>
      <button className="space-play" onClick={onPlay}><span aria-hidden="true">▶</span> Играть</button>
    </div>
  </main>;
}
