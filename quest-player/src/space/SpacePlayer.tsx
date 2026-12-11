import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { flyingStar, fuel, rocksAt, spaceGame, startSpace, stepSpace, type SpaceState } from '../../../shared/space/space-game';
import { readStick } from '../../../shared/walk/walk-game';
import { DragGuide } from '../DragGuide';
import { Mira, Prop } from './SpaceArt';

const [meadow, route, moon] = spaceGame.stages;
const sideways = () => matchMedia('(orientation: portrait) and (pointer: coarse)').matches;
const px = (x: number) => `${x / 9.6}%`;
const py = (y: number) => `${y / 4.8}%`;
const at = (x: number, y: number) => ({left: px(x), top: py(y)});
type Point = { x: number; y: number };

function Flight({ s }: { s: SpaceState }) {
  const star = flyingStar(s);
  const leaving = s.phase === 'landing';
  return <>
    <div className="space-dust"/>
    {rocksAt(s.time).map(({x,y,radius},i) => <div key={i} className="space-rock"
      style={{...at(x,y), width: px(radius*2.35), transform: `translate(-50%,-50%) rotate(${s.time*18+i*47}deg)`}}>
      <Prop id="rock"/>
    </div>)}
    {star && <div className="space-prize" style={at(star.x, star.y)}><Prop id="star"/></div>}
    <div className={`space-ship${leaving ? ' space-arrive' : ''}${s.hit ? ' bumped' : ''}`}
      style={{ ...at(s.x,s.y), rotate: `${s.vy*12}deg` }}>
      <i className="exhaust"/><Prop id="ship"/>
    </div>
    {leaving && <div className="moon-approach"/>}
  </>;
}

function LunarSurface({s}: {s: SpaceState}) {
  const rescued = s.phase !== 'moon';
  return <>
    {moon.gaps.map(([a,b]) => <div className="moon-crater" key={a} style={{left:px(a),width:px(b-a)}}/>)}
    <div className="parked-rocket"><Prop id="rocket"/></div>
    <div className={`space-prize lost-star${rescued ? ' rescued' : ''}`} style={at(moon.starX,330)}>
      <Prop id="star"/>
    </div>
    {rescued && <svg className="constellation" viewBox="0 0 960 480" preserveAspectRatio="none" aria-hidden="true">
      <path d="M344 191L404 139L469 169L548 102L613 146" stroke="#ffe8aa" strokeWidth="2" fill="none"/>
      {[[344,191],[404,139],[469,169],[548,102],[613,146]].map(([x,y]) =>
        <circle key={x} cx={x} cy={y} r="5" fill="#ffffdd"/>)}
    </svg>}
  </>;
}

export function SpacePlayer({onBack, fullscreenRoot}: {
  onBack: () => void; fullscreenRoot: RefObject<HTMLDivElement | null>;
}) {
  const current = useRef(startSpace());
  const [s, setState] = useState(current.current);
  const keys = useRef(new Set<string>());
  const jump = useRef(false);
  const stick = useRef({x:0,y:0,up:false,id:-1});
  const rocket = useRef<HTMLButtonElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const dragStart = useRef<Point & {id:number} | null>(null);
  const [drag, setDrag] = useState<Point | null>(null);
  const [chosen, setChosen] = useState(false);
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  const [expand, setExpand] = useState(false);
  const ground = s.phase === 'meadow';
  const launch = s.phase === 'launch';
  const flight = s.phase === 'flight' || s.phase === 'landing';
  const playable = ground || s.phase === 'flight' || s.phase === 'moon';
  const title = ground || launch ? meadow.title : flight ? route.title : moon.title;
  const bag = s.crystal === 'bag';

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
    commit(startSpace());
  }
  useEffect(() => {
    const pressed = keys.current;
    function keyboard(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || current.current.phase === 'won') return;
      if (!['KeyA','KeyD','KeyS','KeyW','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Space'].includes(e.code)) return;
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
      const next = stepSpace(before, { x: before.phase === 'flight' ? x : Math.sign(x), y, jump: jump.current }, dt);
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
  }, []);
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
    if (e.type === 'pointermove') {
      const b = world.current!.getBoundingClientRect();
      if (moved) setDrag(sideways()
        ? {x:e.clientY-b.top, y:b.right-e.clientX} : {x:e.clientX-b.left,y:e.clientY-b.top});
      return;
    }
    dragStart.current = null;
    setDrag(null);
    if (e.type !== 'pointerup') return;
    const box = rocket.current?.getBoundingClientRect();
    if (!moved) setChosen(!chosen);
    else if (box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom) power();
  }
  return <main className="bear-quest bear-quest-landscape space-game" aria-label="Мира и потерянная звёздочка">
    <div className="bear-frame">
      <div className={`bear-world space-world phase-${s.phase}`} ref={world}>
        <div className="space-sky"/>
        <header className="space-hud">
          <button onClick={onBack} aria-label="Назад в меню игры">←</button>
          <div><small>0{ground || launch ? 1 : flight ? 2 : 3} / 03</small><h1>{title}</h1></div>
          <button onClick={restart} aria-label="Начать заново">↻</button>
          {!expand && <button onClick={toggleFull} aria-label={full?'Выйти из полного экрана':'На весь экран'}>⛶</button>}
          {ground && <div className="space-pack" aria-label="Рюкзак">
            <span aria-hidden="true">🎒</span>
            <div>{bag && <button className="bear-slot" aria-label="Алмаз в рюкзаке" aria-pressed={chosen}
              onPointerDown={crystalPointer} onPointerMove={crystalPointer} onPointerCancel={crystalPointer}
              onLostPointerCapture={crystalPointer} onPointerUp={crystalPointer}
              onClick={e=>{if (!e.detail) setChosen(!chosen)}}><Prop id="diamond"/></button>}</div>
            <div/><div/>
          </div>}
          {flight && <div className="orbit-score" aria-label={`Собрано звёзд: ${s.stars} из 3`}>
            {route.stars.map((_,i)=><Prop key={i} id="star" className={i<s.stars?'lit':''}/>)}
          </div>}
        </header>
        {(ground || launch) && <>
          <div className="sun-motes"/>
          <button className={`launch-rocket ${s.crystal}`} ref={rocket} aria-label="Ракета"
            disabled={!bag} onClick={()=>{ if (chosen) power(); }} style={{left:px(meadow.rocketX)}}>
            {launch && <i className="exhaust"/>}
            <Prop id="rocket"/>
            {s.crystal === 'rocket' && <Prop id="diamond" className="rocket-gem"/>}
          </button>
          {s.crystal === 'field' && <div className="field-gem" style={{left:px(meadow.crystalX)}}><Prop id="diamond"/></div>}
        </>}
        {flight && <Flight s={s}/>}
        {!flight && !ground && !launch && <LunarSurface s={s}/>}
        {!flight && !launch && <>
          {s.y === 0 && <div className="mira-shadow" style={{left:px(s.x),bottom:ground?'21%':'19%'}}/>}
          <Mira s={s} bottom={py((ground?103:94)+s.y)}/>
        </>}
        {playable && <button className="bear-stick" aria-label="Джойстик" onPointerDown={steer} onPointerMove={steer}
          onPointerUp={steer} onPointerCancel={steer} onLostPointerCapture={steer}>
          <span className="bear-stick-knob" style={{transform:`translate(${stick.current.x*36}%,${stick.current.y*36}%)`}}>
            <span className={flight?'flight-knob':'bear-stick-arrow'}/>
          </span>
        </button>}
        {ground && !drag && <p className="space-help" role="status">{bag
          ? chosen ? 'Нажми на ракету' : 'Перетащи алмаз на ракету'
          : s.crystal === 'rocket' ? 'Подойди к ракете' :
          <><span className="space-keys">A D — беги к алмазу · Пробел — прыжок</span>
            <span className="space-touch">Тяни вправо к алмазу · Вверх — прыжок</span></>}</p>}
        {bag && !chosen && !drag && <DragGuide landscape target={rocket}>
          <path d="M0 -18L12 0L0 18L-12 0Z" fill="#7ffaff" stroke="white" strokeWidth="2"/>
        </DragGuide>}
        {drag && <div className="gem-drag" style={{left:drag.x,top:drag.y}}><Prop id="diamond"/></div>}
        {s.phase === 'won' && <div className="space-win">
          <Prop id="ship"/><strong>Звёздочка дома!</strong>
          <div><button onClick={restart}>Играть снова</button><button onClick={onBack}>В меню</button></div>
        </div>}
      </div>
    </div>
  </main>;
}
