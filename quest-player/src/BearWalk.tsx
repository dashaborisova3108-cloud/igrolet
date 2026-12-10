import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { applyItem, canInspectPlanter, demoWalk, inspectPlanter, levelItems, readStick, stageFor, startWalk, stepWalk, targetFor, tutorialStep, world,
  type CollectibleId, type WalkState } from '../../shared/walk/walk-game.ts';
import type { WalkGame } from '../../shared/contracts/game.ts';
import { WalkCharacter } from './WalkCharacter';
import './bear-walk.css';

const arrows = { ArrowLeft: -1, ArrowRight: 1 } as const;

type ItemDrag = { id: CollectibleId; pointerId: number; x: number; y: number; dragging: boolean };

export function BearWalk({ game = demoWalk }: { game?: WalkGame }) {
  const [state, setState] = useState(() => startWalk('greenhouse', game));
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<ItemDrag | null>(null);
  const [selectedItem, setSelectedItem] = useState<CollectibleId | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState(false);
  const screen = useRef<HTMLElement>(null);
  const current = useRef<WalkState>(state);
  const controls = useRef({ direction: 0, jump: false, left: false, right: false });
  const activePointer = useRef<number | null>(null);
  const stickUp = useRef(false);
  const itemPointer = useRef<ItemDrag | null>(null);
  const itemTarget = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === screen.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  async function toggleFullscreen() {
    setFullscreenNotice(false);
    try {
      if (document.fullscreenElement === screen.current) await document.exitFullscreen();
      else if (screen.current?.requestFullscreen) await screen.current.requestFullscreen({ navigationUI: 'hide' });
      else setFullscreenNotice(true);
    } catch {
      setFullscreenNotice(true);
    }
  }

  function useItem(id: CollectibleId) {
    const next = applyItem(current.current, id, targetFor(current.current.level, game).id, game);
    if (next === current.current) return;
    current.current = next;
    setState(next);
    setSelectedItem(null);
  }

  function beginItem(event: PointerEvent<HTMLButtonElement>, id: CollectibleId) {
    if (event.button !== 0 || itemPointer.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    itemPointer.current = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  }

  function moveItem(event: PointerEvent<HTMLButtonElement>) {
    const item = itemPointer.current;
    if (!item || item.pointerId !== event.pointerId) return;
    if (!item.dragging && Math.hypot(event.clientX - item.x, event.clientY - item.y) < 6) return;
    const next = { ...item, x: event.clientX, y: event.clientY, dragging: true };
    itemPointer.current = next;
    setDrag(next);
  }

  function endItem(event: PointerEvent<HTMLButtonElement>) {
    const item = itemPointer.current;
    if (!item || item.pointerId !== event.pointerId) return;
    itemPointer.current = null;
    setDrag(null);
    if (event.type !== 'pointerup') return;
    if (!item.dragging) {
      setSelectedItem((previous) => previous === item.id ? null : item.id);
      return;
    }

    const bounds = itemTarget.current?.getBoundingClientRect();
    if (bounds && event.clientX >= bounds.left && event.clientX <= bounds.right
      && event.clientY >= bounds.top && event.clientY <= bounds.bottom) useItem(item.id);
  }

  function releaseStick() {
    activePointer.current = null;
    stickUp.current = false;
    controls.current.direction = 0;
    setStick({ x: 0, y: 0 });
  }

  function moveStick(event: PointerEvent<HTMLButtonElement>) {
    if (activePointer.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const radius = bounds.width * 0.34;
    const input = readStick((event.clientX - bounds.left - bounds.width / 2) / radius,
      (event.clientY - bounds.top - bounds.height / 2) / radius, stickUp.current);
    stickUp.current = input.up;
    controls.current.direction = input.direction;
    if (input.jump) controls.current.jump = true;
    setStick({ x: input.x, y: input.y });
  }

  function pressStick(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || activePointer.current !== null) return;
    activePointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    moveStick(event);
  }

  function endStick(event: PointerEvent<HTMLButtonElement>) {
    if (activePointer.current === event.pointerId) releaseStick();
  }

  function interact(activeGame: WalkGame) {
    current.current = inspectPlanter(current.current, activeGame);
    setState(current.current);
  }

  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') controls.current.left = true;
      else if (event.key === 'ArrowRight') controls.current.right = true;
      else if (event.code === 'KeyE') interact(game);
      else if (event.code === 'Space' || event.key === 'ArrowUp') {
        if (event.target instanceof HTMLButtonElement && event.code === 'Space') return;
        if (!event.repeat) controls.current.jump = true;
      } else return;
      event.preventDefault();
    }

    function keyUp(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') controls.current.left = false;
      if (event.key === 'ArrowRight') controls.current.right = false;
    }

    function blur() {
      controls.current.left = false;
      controls.current.right = false;
      controls.current.jump = false;
      releaseStick();
    }

    let frame = 0;
    let previousTime: number | undefined;
    function update(time: number) {
      const dt = Math.min((time - (previousTime ?? time)) / 1000, 1 / 30);
      previousTime = time;
      if (dt) {
        const input = controls.current;
        const keyboard = (input.right ? arrows.ArrowRight : 0) + (input.left ? arrows.ArrowLeft : 0);
        const next = stepWalk(current.current, input.direction || keyboard, input.jump, dt, game);
        input.jump = false;
        if (next !== current.current) {
          current.current = next;
          setState(next);
        }
      }
      frame = requestAnimationFrame(update);
    }

    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);
    frame = requestAnimationFrame(update);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
      cancelAnimationFrame(frame);
    };
  }, [game]);

  function restart() {
    current.current = startWalk('greenhouse', game);
    setState(current.current);
    itemPointer.current = null;
    setDrag(null);
    setSelectedItem(null);
    controls.current = { direction: 0, jump: false, left: false, right: false };
    releaseStick();
  }

  const greenhouse = state.level === 'greenhouse';
  const stage = stageFor(state.level, game);
  const floor = stage.floorY;
  const horizontal = (x: number) => `${x / world.width * 100}%`;
  const vertical = (y: number) => `${(world.height - floor + y) / world.height * 100}%`;
  const target = targetFor(state.level, game);
  const hasItem = state.inventory.includes(target.item);
  const tutorial = tutorialStep(state, game);
  const items = game.stages.map(({ item }) => item);
  const draggedItem = drag && items.find(({ id }) => id === drag.id);
  const { messages, platform } = stage;
  const hint = state.won ? messages.completed : hasItem ? messages.carrying
    : state.planterInspected ? messages.revealed ?? messages.start : messages.start;
  const tutorialText = {
    move: 'Потяни шарик вправо',
    inspect: messages.inspectTip,
    jump: messages.collectTip,
    drag: messages.applyTip,
    next: messages.exitTip,
    'forest-jump': messages.collectTip,
    'forest-use': messages.applyTip,
  };
  const targetImage = state.won ? target.openImage : target.closedImage;

  return (
    <main ref={screen} className="bear-quest" aria-labelledby="bear-title">
      <div className="bear-frame" data-tutorial={tutorial ?? undefined} style={{
        '--walk-target-x': horizontal(target.x), '--walk-item-x': horizontal(stage.item.x),
        '--walk-item-tip-bottom': vertical(stage.item.y + 76),
      } as CSSProperties}>
        <header className="bear-hud">
          <div>
            <h1 id="bear-title">{stage.title}</h1>
            <p aria-live="polite">{hint}</p>
          </div>
          <section className="bear-backpack" aria-label="Рюкзак">
            <span className="bear-backpack-title" aria-hidden="true">🎒</span>
            <ol aria-live="polite">
              {Array.from({ length: 3 }, (_, index) => {
                const item = items.find(({ id }) => id === state.inventory[index]);
                return <li key={index} aria-label={item ? undefined : 'Пустая ячейка'}>
                  {item && <button type="button" className={`bear-slot${drag?.id === item.id ? ' bear-slot-dragging' : ''}`}
                    aria-label={`${item.name} в рюкзаке`} aria-pressed={selectedItem === item.id}
                    onPointerDown={(event) => beginItem(event, item.id)} onPointerMove={moveItem}
                    onPointerUp={endItem} onPointerCancel={endItem} onLostPointerCapture={endItem}
                    onClick={(event) => { if (!event.detail) setSelectedItem((previous) => previous === item.id ? null : item.id); }}>
                    <img src={item.image} alt="" draggable={false} />
                  </button>}
                </li>;
              })}
            </ol>
          </section>
        </header>
        <div className="bear-game-controls">
          <button type="button" onClick={restart}>Начать заново</button>
          <button type="button" onClick={toggleFullscreen}>
            {fullscreen ? 'Выйти из полного экрана' : 'На весь экран'}
          </button>
        </div>
        {fullscreenNotice && <p className="bear-fullscreen-notice" role="status">Для полного экрана открой игру во внешнем браузере.</p>}
        <div className="bear-world" aria-label="Игровая сцена">
          <img className="bear-background" src={stage.background} alt="" draggable={false} />
          <button type="button" ref={itemTarget} className={`${greenhouse ? 'bear-door' : 'bear-campfire'}${drag || selectedItem || tutorial === 'drag' || tutorial === 'forest-use' ? ' bear-item-target' : ''}`}
            style={{ left: horizontal(target.x), bottom: vertical(0) }}
            aria-label={state.won ? target.openLabel : target.closedLabel}
            disabled={state.won} onClick={() => { if (selectedItem) useItem(selectedItem); }}>
            {targetImage ? <img src={targetImage} alt="" draggable={false} /> : !greenhouse && state.won && <span className="bear-fire" aria-hidden="true" />}
          </button>
          {platform && <div className="bear-planter" style={{ left: horizontal(platform.left), width: horizontal(platform.right - platform.left),
            bottom: vertical(0), height: `${platform.height / world.height * 100}%` }}>
            <img src={platform.image} alt="" draggable={false} />
          </div>}
          {!state.won && levelItems(state, game).filter(({ id }) => !state.inventory.includes(id)).map((item) => (
            <div className="bear-loot" key={item.id} style={{ left: horizontal(item.x), bottom: vertical(item.y) }}>
              <img src={item.image} alt="" draggable={false} />
            </div>
          ))}
          <WalkCharacter sheet={game.hero.walkSheet} neutralFace={game.hero.neutralFace}
            joy={game.hero.happyPose} name={game.hero.name} state={state}
            left={horizontal(state.x)} bottom={vertical(state.y)} />
          {platform && canInspectPlanter(state, game) && <button type="button" className="bear-interact" onClick={() => interact(game)}>{platform.inspectLabel}</button>}
          {!state.won && hasItem && selectedItem && (
            <button type="button" className="bear-interact" onClick={() => useItem(selectedItem)}>{target.actionLabel}</button>
          )}
          {(greenhouse || !state.won) && (
            <button type="button" className="bear-stick" aria-label="Джойстик. Потяни в сторону для ходьбы, вверх для прыжка."
              onPointerDown={pressStick} onPointerMove={moveStick} onPointerUp={endStick}
              onPointerCancel={endStick} onLostPointerCapture={endStick}
              onClick={(event) => { if (event.detail === 0 && activePointer.current === null) controls.current.jump = true; }}>
              <span className="bear-stick-knob" style={{ transform: `translate(${stick.x * 36}%, ${stick.y * 36}%)` }} aria-hidden="true">
                <span className="bear-stick-arrow" />
              </span>
            </button>
          )}
        </div>
        {tutorial && tutorialText[tutorial] && <p className="bear-tutorial-tip" role="status">{tutorialText[tutorial]}</p>}
      </div>
      {drag && draggedItem && <img className="bear-drag-ghost" src={draggedItem.image} alt="" draggable={false}
        style={{ left: drag.x, top: drag.y }} />}
    </main>
  );
}
