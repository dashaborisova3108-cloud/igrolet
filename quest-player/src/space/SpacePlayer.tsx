import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { flyingStar, fuel, miraFallDepth, miraLowPassage, miraReturnTime, rocksAt, spaceGame, spaceGroundY, startSpace, stepSpace, type SpaceState } from '../../../shared/space/space-game';
import { readStick } from '../../../shared/walk/walk-game';
import { DragGuide } from '../DragGuide';
import { HintText } from '../HintText';
import { GameBackpack, GameHud } from '../GameHud';
import { FlyingKeyboardLesson } from '../FlyingKeyboardLesson';
import { routeGaps, routeTerrain, type SpaceRoute, type Terrain } from '../../../shared/space/route';
import { demoYodaTrip, DragDiamond, Mira, PowerCell, Prop, Yo, YoPilot, YoShip, spaceCard, yoCard, type SpaceDraftGame } from './SpaceArt';
import miraMoon from './mira-moon-field.webp';
import yoMoon from './yo-moon.webp';
import yoMoonField from './yo-moon-field.webp';
import miraCrater from './mira-crater.webp';
import yoCrater from './yo-crater.webp';

const [meadow, route, moon] = spaceGame.stages;
const sideways = () => matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
const px = (x: number) => `${x / 9.6}%`;
const py = (y: number) => `${y / 4.8}%`;
const at = (x: number, y: number) => ({left: px(x), top: py(y)});
type Point = { x: number; y: number };
const terrainArt: Record<Terrain, string> = {
  rock: yoMoonField,
  ice: '/quest-art/storybook/ice/terrain.webp',
  sand: '/quest-art/storybook/desert/terrain.webp',
  metal: '/quest-art/storybook/orbit/terrain.webp',
  forest: '/quest-art/storybook/forest/terrain.webp',
};
const finaleLights = Array.from({length: 24}, (_, index) => {
  const angle = index * Math.PI / 12;
  return {x: 486 + 127 * Math.sin(angle) ** 3,
    y: 170 - 7.3 * (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle))};
});

function CollectStar({ yo, className }: { yo: boolean; className?: string }) {
  return yo ? <span className={`yo-star ${className ?? ''}`} aria-hidden="true"><i/></span>
    : <Prop id="star" className={className}/>;
}

function Shuttle({ pilot, stars, rescued = false }: { pilot?: boolean; stars: number; rescued?: boolean }) {
  return <>
    <YoShip/>
    {pilot && <YoPilot/>}
    {!!stars && <div className="yo-cargo" aria-label={rescued ? 'Спасённая звезда в корабле' : `Звёзды на борту: ${stars}`} role="img">
      {rescued ? <CollectStar yo/> : Array.from({ length: stars }, (_, index) => <i key={index}/>)}
    </div>}
  </>;
}

function Flight({ s, yo, trip, terrain, landscape }: { s: SpaceState; yo: boolean; trip?: SpaceRoute; terrain: Terrain; landscape: string }) {
  const star = flyingStar(s);
  const leaving = s.phase === 'landing';
  return <>
    <div className="space-dust"/>
    {rocksAt(s.time).map(({x,y,radius},i) => <div key={i} className="space-rock"
      style={{...at(x,y), width: px(radius*2.35), transform: `translate(-50%,-50%) rotate(${s.time*18+i*47}deg)`}}>
      {yo && terrain === 'metal' ? <span className="orbit-debris"/>
        : yo ? <span className="orbit-fragment"
          style={{'--fragment-photo': `url("${trip?.landing?.image ?? landscape}")`, backgroundPosition: `${i * 31}% center`} as CSSProperties}/>
        : <Prop id="rock"/>}
    </div>)}
    {star && <div className="space-prize" style={at(star.x, star.y)}><CollectStar yo={yo}/></div>}
    <div className={`space-ship${leaving ? ' space-arrive' : ''}${s.hit ? ' bumped' : ''}`}
      style={{ ...at(s.x,s.y), rotate: `${s.vy*12}deg` }}>
      <i className="exhaust"/>{yo ? <Shuttle pilot stars={s.stars}/> : <Prop id="ship"/>}
    </div>
    {leaving && <div className="moon-approach" style={{backgroundImage:`url("${landscape}")`}}/>}
  </>;
}

function LunarSurface({s, yo, gaps, terrain}: {
  s: SpaceState; yo: boolean; terrain: Terrain; gaps?: readonly (readonly [number, number])[];
}) {
  const rescued = s.phase !== 'moon';
  const crater = !yo || terrain === 'sand' ? miraCrater : terrain === 'metal' ? undefined : yoCrater;
  return <>
    {yo && terrain !== 'rock' && (gaps ?? moon.gaps).map(([a,b]) => <div className={`moon-crater${crater ? ' moon-crater-painted' : ''}`} aria-hidden="true" key={a}
      style={{left:px(a),width:px(b-a),backgroundImage:crater ? `url("${crater}")` : undefined}}/>)}
    <div className={`parked-rocket${yo ? ' parked-shuttle' : ''}`}>{yo ? <Shuttle stars={s.stars} rescued={s.phase === 'won'}/> : <Prop id="rocket"/>}</div>
    {(!yo || s.phase !== 'won') && <div className={`space-prize lost-star${rescued ? ' rescued' : ''}`} style={at(moon.starX,330)}>
      <CollectStar yo={yo}/>
    </div>}
    {rescued && yo && <div className="yo-constellation" aria-hidden="true">
      {finaleLights.map(({x,y}, index) => <i key={index} style={{...at(x,y), animationDelay: `${index * .06}s`}}/>)}
    </div>}
    {rescued && !yo && <svg className="constellation" viewBox="0 0 960 480" preserveAspectRatio="none" aria-hidden="true">
      <path d="M344 191L404 139L469 169L548 102L613 146" stroke="#ffe8aa" strokeWidth="2" fill="none"/>
      {[[344,191],[404,139],[469,169],[548,102],[613,146]].map(([x,y]) =>
        <circle key={x} cx={x} cy={y} r="5" fill="#ffffdd"/>)}
    </svg>}
  </>;
}

export function SpacePlayer({onBack, fullscreenRoot, yo = false, trip, game}: {
  onBack: () => void; fullscreenRoot: RefObject<HTMLDivElement | null>; yo?: boolean; trip?: SpaceRoute; game?: SpaceDraftGame;
}) {
  const current = useRef(startSpace(!yo));
  const [s, setState] = useState(current.current);
  const keys = useRef(new Set<string>());
  const jump = useRef(false);
  const stick = useRef({x:0,y:0,up:false,id:-1});
  const socket = useRef<HTMLSpanElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const dragStart = useRef<Point & {id:number} | null>(null);
  const [drag, setDrag] = useState<(Point & { socketWidth?: number }) | null>(null);
  const [chosen, setChosen] = useState(false);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const [expand, setExpand] = useState(false);
  const [lessonRun, setLessonRun] = useState(0);
  const ground = s.phase === 'meadow';
  const launch = s.phase === 'launch';
  const flight = s.phase === 'flight' || s.phase === 'landing';
  const playable = ground || s.phase === 'flight' || s.phase === 'moon';
  const launchStage = game?.stages?.find(st => st.kind === 'launch') ?? game?.stages?.[0];
  const flightStage = game?.stages?.find(st => st.kind === 'flight') ?? game?.stages?.[1];
  const landingStage = game?.stages?.find(st => st.kind === 'landing') ?? game?.stages?.[2];
  const title = ground || launch ? (yo ? 'На борту корабля' : launchStage?.title || meadow.title)
    : flight ? (flightStage?.title || route.title)
    : trip?.destination ?? landingStage?.title ?? moon.title;
  const terrain = routeTerrain(trip);
  const landingPhoto = yo && trip?.landing?.image !== demoYodaTrip?.landing?.image ? trip?.landing?.image : undefined;
  const landscape = landingPhoto ?? (yo ? terrainArt[terrain] : miraMoon);
  const landed = !ground && !launch && !flight;
  const orbitPhoto = flight ? trip?.orbit?.image : undefined;
  const sky = landed ? landscape : orbitPhoto ?? (yo && flight ? yoMoon : undefined);
  const bag = s.crystal === 'bag';
  const Hero = yo ? Yo : Mira;
  const floorY = ground ? (yo ? spaceGroundY.deck : spaceGroundY.meadow) : spaceGroundY.landing;
  const item = yo ? <PowerCell/> : <Prop id="diamond"/>;
  const targetName = yo ? 'Шлюз' : 'Ракета';
  const showLowPassage = s.isMira && (ground || launch);
  const nearLowPassage = ground && showLowPassage && !s.enteredLowPassage &&
    s.x >= miraLowPassage.start - 58 && s.x <= miraLowPassage.start;
  const groundHelp = bag
    ? <HintText text={chosen ? (yo ? 'Нажми на шлюз' : 'Нажми на ракету')
      : (yo ? 'Вставь батарею в гнездо' : 'Перетащи алмаз в круглое окно')} />
    : s.crystal === 'rocket' ? <HintText text={yo ? 'Подойди к шлюзу' : 'Подойди к ракете'} />
      : !yo && launchStage?.hint ? <HintText text={launchStage.hint} />
      : <><span className="space-keys"><HintText text={yo ? 'Доберись до батареи · Пробел — прыжок' : 'Доберись до алмаза · Пробел — прыжок'} /></span>
        <span className="space-touch"><HintText text={yo ? 'Тяни вправо к батарее · Вверх — прыжок' : 'Тяни вправо к алмазу · Вверх — прыжок'} /></span></>;
  const gaps = useMemo(() => yo ? routeGaps(terrain, trip?.destination) : undefined, [yo, terrain, trip?.destination]);
  const overGap = landed && (gaps ?? moon.gaps).some(([start, end]) => s.x > start && s.x < end);
  const shadowHeight = Math.max(0, Math.min(1, s.y / 150));
  const miraInPit = s.isMira && s.phase === 'moon' && s.y < 0;
  const miraReturning = s.isMira && s.phase === 'moon' && s.hit > 0;
  const returnOpacity = miraInPit ? Math.max(0, 1 + s.y / miraFallDepth) : miraReturning ? 1 - s.hit / miraReturnTime : 1;

  function commit(value: SpaceState) {
    current.current = value;
    setState(value);
  }
  function stopStick() {
    stick.current = {x:0,y:0,up:false,id:-1};
  }
  function restart() {
    keys.current.clear();
    jump.current = false;
    stopStick();
    dragStart.current = null;
    setChosen(false);
    setDrag(null);
    setLessonRun(run => run + 1);
    commit(startSpace(!yo));
  }
  useEffect(() => {
    const pressed = keys.current;
    function keyboard(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || current.current.phase === 'won') return;
      if (!['KeyA','KeyD','KeyS','KeyW','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space'].includes(e.code)) return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) {
        pressed.delete(e.code);
        return;
      }
      e.preventDefault();
      if (e.type === 'keyup') pressed.delete(e.code);
      else {
        pressed.add(e.code);
        if (!e.repeat && ['Space','KeyW','ArrowUp'].includes(e.code)) jump.current = true;
      }
    }
    function resetInput() {
      pressed.clear();
      jump.current = false;
      stopStick();
      dragStart.current = null;
      setDrag(null);
    }
    const down = (a: string,b: string) => Number(pressed.has(a) || pressed.has(b));
    let frame = 0;
    let previous = performance.now();
    function run(time: number) {
      const dt = Math.max(0, Math.min(1/30, (time-previous)/1000));
      previous = time;
      const axis = stick.current;
      const x = axis.id >= 0 ? axis.x : down('KeyD','ArrowRight') - down('KeyA','ArrowLeft');
      const y = axis.id >= 0 ? axis.y : down('KeyS','ArrowDown') - down('KeyW','ArrowUp');
      const before = current.current;
      const next = stepSpace(before, { x: before.phase === 'flight' ? x : Math.sign(x), y, jump: jump.current }, dt, gaps);
      jump.current = false;
      // The stick unmounts during takeoff, landing and the celebration.
      if (next.phase !== before.phase) resetInput();
      if (next !== before) commit(next);
      frame = requestAnimationFrame(run);
    }
    function sync() { setFull(Boolean(document.fullscreenElement)); }
    window.addEventListener('keydown',keyboard);
    window.addEventListener('keyup',keyboard);
    window.addEventListener('blur',resetInput);
    document.addEventListener('fullscreenchange',sync);
    frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown',keyboard);
      window.removeEventListener('keyup',keyboard);
      window.removeEventListener('blur',resetInput);
      document.removeEventListener('fullscreenchange',sync);
      pressed.clear();
    };
  }, [gaps]);
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (fullscreenRoot.current?.requestFullscreen) await fullscreenRoot.current.requestFullscreen();
      else setExpand(true);
    } catch { setExpand(true); }
  }
  function steer(e: PointerEvent<HTMLButtonElement>) {
    if (e.type === 'pointerdown') {
      if (stick.current.id !== -1 || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      stick.current.id = e.pointerId;
    }
    if (stick.current.id !== e.pointerId) return;
    if (e.type !== 'pointerdown' && e.type !== 'pointermove') return stopStick();
    const b = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - b.left - b.width/2)/(b.width*.34);
    const dy = (e.clientY - b.top - b.height/2)/(b.height*.34);
    const input = sideways() ? readStick(dy,-dx,stick.current.up) : readStick(dx,dy,stick.current.up);
    if (input.jump) jump.current = true;
    stick.current = {x: input.direction, y: input.y, up:input.up,id:e.pointerId};
  }
  function power() {
    commit(fuel(current.current));
    setChosen(false);
  }
  function crystalPointer(e: PointerEvent<HTMLButtonElement>) {
    if (e.type === 'pointerdown' && e.button === 0 && !dragStart.current) {
      dragStart.current = {id:e.pointerId,x:e.clientX,y:e.clientY};
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const from = dragStart.current;
    if (!from || e.pointerId !== from.id) return;
    const moved = Math.hypot(e.clientX-from.x,e.clientY-from.y) > 6;
    const box = socket.current?.getBoundingClientRect();
    const nearSocket = box && Math.abs(e.clientX - (box.left + box.width / 2)) <= Math.max(box.width / 2 + 14, 24)
      && Math.abs(e.clientY - (box.top + box.height / 2)) <= Math.max(box.height / 2 + 14, 24);
    if (e.type === 'pointermove') {
      const b = world.current!.getBoundingClientRect();
      if (moved) {
        const rotated = sideways();
        const point = rotated ? {x:e.clientY-b.top, y:b.right-e.clientX} : {x:e.clientX-b.left,y:e.clientY-b.top};
        const socketHeight = box && nearSocket ? (rotated ? box.width : box.height) : undefined;
        const socketWidth = socketHeight === undefined ? undefined : socketHeight * (yo ? .80 : .49);
        setDrag({ ...point, socketWidth });
      }
      return;
    }
    dragStart.current = null;
    setDrag(null);
    if (e.type !== 'pointerup') return;
    if (!moved) setChosen(!chosen);
    else if (nearSocket) power();
  }
  return <main className={`bear-quest bear-quest-landscape space-game ${yo ? 'yo-game' : 'mira-game'}`}
    aria-label={trip?.title ?? game?.title ?? (yo ? yoCard : spaceCard).title}>
    <div className="bear-frame">
      <div className={`bear-world space-world phase-${s.phase}${yo ? ` terrain-${terrain}` : ''}`} ref={world}
        style={{'--space-floor': py(floorY), '--game-floor': py(floorY)} as CSSProperties}>
        <div className={`space-sky${landed ? (landingPhoto ? ' trip-photo' : yo && terrain !== 'rock' ? ' painted-landing library-landing' : ' painted-landing') : orbitPhoto ? ' trip-photo' : yo && flight ? ' painted-orbit' : ''}`}
          style={sky ? { backgroundImage: `url("${sky}")` } : undefined}/>
        <GameHud title={title} stage={ground || launch ? 1 : flight ? 2 : 3} stageCount={spaceGame.stages.length}
          fullscreen={full} onBack={onBack} onRestart={restart} onFullscreen={expand ? undefined : toggleFull}
          hint={ground && !drag && groundHelp}
          status={ground ? <GameBackpack slots={[bag && <button type="button" className="bear-slot"
            aria-label={yo ? 'Батарея в рюкзаке' : 'Алмаз в рюкзаке'} aria-pressed={chosen}
            onPointerDown={crystalPointer} onPointerMove={crystalPointer} onPointerCancel={crystalPointer}
            onLostPointerCapture={crystalPointer} onPointerUp={crystalPointer}
            onClick={e=>{if (!e.detail) setChosen(!chosen)}}>{item}</button>, null, null]} />
            : flight && <div className="orbit-score" role="status" aria-label={`Собрано звёзд: ${s.stars} из 3`}>
            {route.stars.map((_,i)=><CollectStar key={i} yo={yo} className={i<s.stars?'lit':''}/>)}
          </div>} />
        {(ground || launch) && <>
          {!yo && <div className="sun-motes"/>}
          {showLowPassage && <div className="mira-low-passage" aria-hidden="true"
            style={{
              left: px(miraLowPassage.start),
              width: px(miraLowPassage.end - miraLowPassage.start),
              height: py(miraLowPassage.clearance),
            }}>
            <span className="mira-low-passage-beam" data-teaching={nearLowPassage || undefined}/>
          </div>}
          <button className={`${yo ? 'yo-airlock' : 'launch-rocket'} ${s.crystal}`} aria-label={targetName}
            disabled={!bag} onClick={()=>{ if (chosen) power(); }} style={{left:px(meadow.rocketX)}}>
            {!yo && <>
              {launch && <i className="exhaust"/>}
              <Prop id="rocket"/>
            </>}
            <span className="space-item-socket" ref={socket} data-hover={drag?.socketWidth !== undefined || undefined} aria-hidden="true">
              {s.crystal === 'rocket' && item}
            </span>
          </button>
          {s.crystal === 'field' && <div className="field-gem" style={{left:px(meadow.crystalX)}}>{item}</div>}
        </>}
        {flight && <Flight s={s} yo={yo} trip={trip} terrain={terrain} landscape={landscape}/>}
        {!flight && !ground && !launch && <LunarSurface s={s} yo={yo} gaps={gaps} terrain={terrain}/>}
        {!flight && !launch && <>
          {!overGap && !miraInPit && <div className="mira-shadow" style={{...at(s.x,floorY),
            opacity: (1 - shadowHeight * .72) * returnOpacity, scale: 1 - shadowHeight * .28}}/>}
          <div className={miraInPit ? 'mira-in-pit' : undefined} style={{ opacity: returnOpacity }}>
            <Hero name={game?.hero?.name} s={s} bottom={py(480 - floorY + s.y)}/>
          </div>
        </>}
        {playable && <button className="bear-stick" aria-label="Джойстик" onPointerDown={steer} onPointerMove={steer}
          onPointerUp={steer} onPointerCancel={steer} onLostPointerCapture={steer}>
          <span className="bear-stick-knob" aria-hidden="true"
            style={{ left: `${stick.current.x * 22}%`, top: `${stick.current.y * 22}%` }} />
        </button>}
        {ground && <FlyingKeyboardLesson key={lessonRun} crouching={s.duck}
          crouchAt={nearLowPassage ? miraLowPassage.start / 9.6 : undefined} />}
        {nearLowPassage && !s.duck && <p className="mira-crouch-touch" role="status">
          <HintText text="Потяни шарик вниз и вправо" />
        </p>}
        {bag && !chosen && !drag && <DragGuide landscape target={socket} bare>
          {yo ? <foreignObject x="-17" y="-20" width="34" height="40">
            <div className="guide-power-cell"><PowerCell /></div>
          </foreignObject> : <DragDiamond />}
        </DragGuide>}
        {drag && <div className="gem-drag" style={{left:drag.x,top:drag.y,width:drag.socketWidth}}>{item}</div>}
        {s.phase === 'won' && <div className={`space-win${yo ? ' yo-win' : ''}`}>
          {!yo && <Prop id="ship"/>}
          <strong>{yo ? 'Йода вернул звёздочку!' : 'Звёздочка дома!'}</strong>
          <div><button onClick={restart}>Играть снова</button><button onClick={onBack}>В меню</button></div>
        </div>}
      </div>
    </div>
  </main>;
}
