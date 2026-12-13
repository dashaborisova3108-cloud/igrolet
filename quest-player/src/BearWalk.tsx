import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { applyItem, canInspectPlanter, canOpenChallenge, challengeFor, demoWalk, finishChallenge, inspectPlanter, levelItems, readStick, stageFor, startWalk, stepWalk, targetFor, tutorialStep, world,
  type CollectibleId } from '../../shared/walk/walk-game.ts';
import type { WalkGame } from '../../shared/contracts/game.ts';
import { WalkCharacter } from './WalkCharacter';
import { HintText } from './HintText';
import { GameBackpack, GameHud } from './GameHud';
import { FlyingKeyboardLesson } from './FlyingKeyboardLesson';
import './bear-walk.css';
import { afterFire, plant, stepLake, type PlayerState } from '../../shared/walk/lake.ts';
import { Lake } from './LakeScene';
import { storybookCrouchArt, usesLevelWalkway } from '../../shared/walk/storybook-art.ts';
import { DragGuide } from './DragGuide';
import { ChallengePanel } from './ChallengePanel';
import { pressChallenge, type ChallengeState } from '../../shared/walk/challenges.ts';
import fireflyImage from './firefly.svg';

const firefly = { id: 'firefly', name: 'Светлячок', image: fireflyImage, x: 182, y: 30 };

const sidewaysViewport = '(orientation: portrait) and (pointer: coarse)';
const movementKeys = new Set(['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', 'KeyS', 'ArrowDown']);

type ItemDrag = { id: CollectibleId; pointerId: number; x: number; y: number; dragging: boolean };

export function BearWalk({ game = demoWalk, landscape = false, fullscreenRoot, onBack, heroPng }: {
  game?: WalkGame;
  heroPng?: Blob;
  landscape?: boolean;
  fullscreenRoot?: RefObject<HTMLElement | null>;
  onBack?: () => void;
}) {
  const [heroUrl, setHeroUrl] = useState('');
  useEffect(() => {
    if (!heroPng) {
      setHeroUrl('');
      return;
    }
    const url = URL.createObjectURL(heroPng);
    setHeroUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [heroPng]);
  const renderedHero = heroUrl || game.hero.customSprite;
  const [state, setState] = useState<PlayerState>(() => startWalk('greenhouse', game));
  const [puzzle, setPuzzle] = useState<ChallengeState | null>(null);
  const puzzleRef = useRef<ChallengeState | null>(null);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<ItemDrag | null>(null);
  const [selectedItem, setSelectedItem] = useState<CollectibleId | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState(false);
  const [crouching, setCrouching] = useState(false);
  const [lessonRun, setLessonRun] = useState(0);
  const screen = useRef<HTMLElement>(null);
  const current = useRef<PlayerState>(state);
  const controls = useRef({ direction: 0, jump: false });
  const pressedKeys = useRef(new Set<string>());
  const activePointer = useRef<number | null>(null);
  const stickDown = useRef(false);
  const stickUp = useRef(false);
  const itemPointer = useRef<ItemDrag | null>(null);
  const itemTarget = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === (fullscreenRoot?.current ?? screen.current));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [fullscreenRoot]);

  async function toggleFullscreen() {
    setFullscreenNotice(false);
    const root = fullscreenRoot?.current ?? screen.current;
    try {
      if (document.fullscreenElement === root) await document.exitFullscreen();
      else if (root?.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else setFullscreenNotice(true);
    } catch {
      setFullscreenNotice(true);
    }
  }

  function useItem(id: CollectibleId) {
    const next = current.current.lake ? plant(current.current) : applyItem(current.current, id, targetFor(current.current.level, game).id, game);
    if (next === current.current) return;
    current.current = next;
    setState(next);
    setSelectedItem(null);
  }

  function beginItem(event: PointerEvent<HTMLButtonElement>, id: CollectibleId) {
    if (stageFor(current.current.level, game).challenge) return;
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
    stickDown.current = false;
    setCrouching(false);
    controls.current.direction = 0;
    setStick({ x: 0, y: 0 });
  }

  function moveStick(event: PointerEvent<HTMLButtonElement>) {
    if (activePointer.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const radius = bounds.width * 0.34;
    const dx = (event.clientX - bounds.left - bounds.width / 2) / radius;
    const dy = (event.clientY - bounds.top - bounds.height / 2) / radius;
    const sideways = landscape && matchMedia(sidewaysViewport).matches;
    const input = sideways ? readStick(dy, -dx, stickUp.current) : readStick(dx, dy, stickUp.current);
    stickUp.current = input.up;
    stickDown.current = input.y > .48;
    setCrouching(stickDown.current);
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
    if (stageFor(current.current.level, activeGame).challenge) {
      openChallenge(activeGame);
      return;
    }
    current.current = inspectPlanter(current.current, activeGame);
    setState(current.current);
  }

  function openChallenge(activeGame: WalkGame) {
    if (puzzleRef.current || !canOpenChallenge(current.current, activeGame)) return;
    const initial = challengeFor(current.current.level, activeGame);
    if (!initial) return;
    pressedKeys.current.clear();
    controls.current.jump = false;
    releaseStick();
    puzzleRef.current = initial;
    setPuzzle(initial);
  }

  function closeChallenge() {
    puzzleRef.current = null;
    setPuzzle(null);
  }

  function makeMove(index: number) {
    const active = puzzleRef.current;
    if (!active) return;
    const next = pressChallenge(active, index);
    if (!next.solved) {
      puzzleRef.current = next;
      setPuzzle(next);
      return;
    }
    const updated = finishChallenge(current.current, next, game);
    if (updated !== current.current) {
      current.current = updated;
      setState(updated);
    }
    closeChallenge();
  }

  useEffect(() => {
    const keys = pressedKeys.current;
    const updateCrouch = () => setCrouching(keys.has('KeyS') || keys.has('ArrowDown'));

    function keyDown(event: KeyboardEvent) {
      if (puzzleRef.current) return;
      const { code } = event;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (code === 'Space' && event.target instanceof HTMLButtonElement && event.target.matches(':focus-visible')) return;
      if (movementKeys.has(code)) {
        keys.add(code);
        updateCrouch();
      } else if (code === 'KeyE') interact(game);
      else if (code === 'KeyW' || code === 'Space' || code === 'ArrowUp') {
        if (current.current.lake === 'finish') return;
        if (!event.repeat) controls.current.jump = true;
      } else return;
      event.preventDefault();
    }

    function keyUp(event: KeyboardEvent) {
      if (keys.delete(event.code)) updateCrouch();
    }

    function blur() {
      keys.clear();
      updateCrouch();
      controls.current.jump = false;
      releaseStick();
    }

    let frame = 0;
    let previousTime: number | undefined;
    function update(time: number) {
      const dt = Math.min((time - (previousTime ?? time)) / 1000, 1 / 30);
      previousTime = time;
      if (dt && !puzzleRef.current) {
        const input = controls.current;
        const left = keys.has('KeyA') || keys.has('ArrowLeft');
        const right = keys.has('KeyD') || keys.has('ArrowRight');
        const duck = current.current.grounded && (stickDown.current || keys.has('KeyS') || keys.has('ArrowDown'));
        const direction = input.direction || Number(right) - Number(left);
        const player = current.current;
        let next: PlayerState;
        if (player.lake) next = stepLake(player, Math.sign(direction), input.jump, duck, dt, usesLevelWalkway(game.stages[2]?.background));
        else if (game.stages[2]?.kind === 'lake' && player.level === 'forest' && player.won) {
          next = afterFire(player, dt);
        } else next = stepWalk(player, direction * (duck ? 0.45 : 1), input.jump, dt, game);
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
      keys.clear();
    };
  }, [game]);

  function restart() {
    closeChallenge();
    current.current = startWalk('greenhouse', game);
    setState(current.current);
    itemPointer.current = null;
    setDrag(null);
    setSelectedItem(null);
    controls.current = { direction: 0, jump: false };
    pressedKeys.current.clear();
    setLessonRun(run => run + 1);
    setCrouching(false);
    releaseStick();
  }

  const lake = state.lake;
  const finale = game.stages[2];
  const toLake = !lake && finale?.kind === 'lake' && state.level === 'forest' && state.won;
  const greenhouse = state.level === 'greenhouse';
  const stage = stageFor(state.level, game);
  const floor = lake ? 364 : stage.floorY;
  const horizontal = (x: number) => `${x / world.width * 100}%`;
  const vertical = (y: number) => `${(world.height - floor + y) / world.height * 100}%`;
  const target = lake ? { ...stage.target, item: 'firefly', x: 292,
    closedLabel: finale?.glowItem ? 'Светящаяся площадка' : 'Светящийся круг на берегу',
    actionLabel: finale?.glowItem ? 'Положить в светящийся круг' : 'Отнести светлячка в круг' } : targetFor(state.level, game);
  const hasItem = state.inventory.includes(target.item);
  const tutorial = lake ? null : tutorialStep(state, game);
  const items = [game.stages[0].item, game.stages[1].item];
  if (lake) items.unshift({ ...firefly, ...finale?.glowItem });
  const draggedItem = drag && items.find(({ id }) => id === drag.id);
  const { messages, platform } = stage;
  const canPlayChallenge = !lake && canOpenChallenge(state, game);
  const gameplayItem = levelItems(state, game)[0] ?? stage.item;
  const nearbyObject = [
    !state.won && !hasItem && levelItems(state, game)[0],
    greenhouse && platform && !state.planterInspected && { x: (platform.left + platform.right) / 2, y: platform.height },
    { x: target.x, y: greenhouse ? 62 : 24 },
  ].find((object) => object && Math.abs(object.x - state.x) <= 155);
  const lookAt = nearbyObject ? { x: nearbyObject.x - state.x, y: nearbyObject.y - state.y - 132 } : undefined;
  const hint = stage.challenge
    ? state.won ? greenhouse ? messages.completed + ' Иди к выходу.' : messages.completed
      : hasItem ? canPlayChallenge ? 'Открой мини-игру у цели.' : 'Предмет в рюкзаке. Подойди к цели.'
      : messages.start
    : greenhouse
    ? state.won ? messages.completed : hasItem ? messages.carrying
      : state.planterInspected ? messages.revealed ?? messages.start : messages.start
    : toLake ? finale?.background ? messages.completed : 'Костёр горит!'
    : lake ? lake === 'finish' ? finale?.win ?? 'Фонарь снова светит!' : ''
    : state.won ? messages.completed : hasItem ? '' : messages.start;
  const tutorialText = {
    move: 'Потяни шарик вправо',
    inspect: messages.inspectTip === platform?.inspectLabel ? 'Нажми сюда' : messages.inspectTip,
    jump: messages.collectTip,
    drag: messages.applyTip,
    next: messages.exitTip,
    'forest-jump': null,
    'forest-use': null,
  };
  const tutorialHint = tutorial ? tutorialText[tutorial] : undefined;
  const targetImage = state.won ? target.openImage : target.closedImage;
  const sidewaysBounds = drag && landscape && matchMedia(sidewaysViewport).matches
    ? screen.current?.getBoundingClientRect() : undefined;

  return (
    <main ref={screen} className={`bear-quest${landscape ? ' bear-quest-landscape' : ''}`} aria-labelledby="bear-title">
      <div className="bear-frame" data-tutorial={tutorial ?? undefined} style={{
        '--walk-target-x': horizontal(target.x), '--walk-item-x': horizontal(gameplayItem.x),
        '--walk-item-tip-bottom': vertical(gameplayItem.y + 76),
      } as CSSProperties}>
        <GameHud titleId="bear-title" title={lake && finale ? finale.title : stage.title}
          stage={lake ? 3 : greenhouse ? 1 : 2} stageCount={game.stages.length}
          hint={hint && <HintText text={hint} />} fullscreen={fullscreen}
          onBack={onBack} onRestart={restart} onFullscreen={toggleFullscreen}
          status={<GameBackpack slots={Array.from({ length: 3 }, (_, index) => {
            const item = items.find(({ id }) => id === state.inventory[index]);
            return item && <button type="button" className={`bear-slot${drag?.id === item.id ? ' bear-slot-dragging' : ''}`}
              aria-label={`${item.name} в рюкзаке`} aria-pressed={selectedItem === item.id}
              onPointerDown={(event) => beginItem(event, item.id)} onPointerMove={moveItem}
              onPointerUp={endItem} onPointerCancel={endItem} onLostPointerCapture={endItem}
              onClick={(event) => { if (!event.detail) setSelectedItem((previous) => previous === item.id ? null : item.id); }}>
              <img src={item.image} alt="" draggable={false} />
            </button>;
          })} />} />
        {fullscreenNotice && <p className="bear-fullscreen-notice" role="status">Для полного экрана открой игру во внешнем браузере.</p>}
        <div className="bear-world" aria-label="Игровая сцена" style={{ '--game-floor': `${floor / world.height * 100}%` } as CSSProperties}>
          {lake ? <Lake state={state} scene={finale} story={game.goal ?? game.title} /> : <img className={['bear-background', stage.artMirror && 'bear-background-mirror',
              (stage.background.startsWith('blob:') || stage.background.includes('/api/public-art/')) && 'bear-background-generated'].filter(Boolean).join(' ')}
            src={stage.background} alt="" draggable={false} />}
          {lake === 'search' && state.x >= 142 && state.grounded && !crouching &&
            <span className="crouch-cue" style={{ left: horizontal(state.x + 76) }}>
              <svg viewBox="0 0 32 40" aria-label="Потяни джойстик вниз">
                <path d="M16 5V32M6 22L16 32L26 22" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>}
          {(lake === 'search' || lake === 'carry') &&
            <FlyingKeyboardLesson teachMovement={false} crouching={crouching}
              crouchAt={lake === 'search' && state.x >= 142 && state.grounded ? (state.x + 76) / 9.6 : undefined} />}
          {lake === "carry" && <button className="lake-soil" ref={itemTarget} aria-label={target.closedLabel} onClick={() => selectedItem && useItem("firefly")} />}
          {!lake && <>
          <button type="button" ref={itemTarget} className={`${greenhouse ? 'bear-door' : 'bear-campfire'}${drag || selectedItem || canPlayChallenge || tutorial === 'drag' || tutorial === 'forest-use' ? ' bear-item-target' : ''}${state.won && targetImage?.startsWith('blob:') ? ' bear-target-activated' : ''}`}
            style={{ left: horizontal(target.x), bottom: vertical(0) }}
            aria-label={state.won ? target.openLabel : target.closedLabel}
            disabled={state.won || Boolean(puzzle)} onClick={() => { if (stage.challenge) openChallenge(game); else if (selectedItem) useItem(selectedItem); }}>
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
          </>}
          <WalkCharacter sheet={game.hero.walkSheet} neutralFace={game.hero.neutralFace} blinkSheet={game.hero.blinkSheet}
            crouchPose={storybookCrouchArt(game.hero.portrait) ?? game.hero.crouchPose} joy={game.hero.happyPose}
            name={game.hero.name} state={state} verticalSpeed={state.velocityY}
            crouching={crouching && state.grounded && lake !== 'finish'} lookAt={lake ? undefined : lookAt}
            left={horizontal(state.x)} bottom={vertical(state.y)}>
            {renderedHero ? (
              <img src={renderedHero} alt="" draggable={false}
                style={{ display: 'block', width: '100%', aspectRatio: '1', objectFit: 'contain', objectPosition: 'center bottom' }} />
            ) : null}
          </WalkCharacter>
          {platform && canInspectPlanter(state, game) && <button type="button" className="bear-interact" onClick={() => interact(game)}>{platform.inspectLabel}</button>}
          {canPlayChallenge && !puzzle && <button type="button" className="bear-interact" onClick={() => openChallenge(game)}>Открыть мини-игру</button>}
          {!stage.challenge && greenhouse && !state.won && hasItem && selectedItem && (
            <button type="button" className="bear-interact" onClick={() => useItem(selectedItem)}>{target.actionLabel}</button>
          )}
          {(lake === 'finish' || (!greenhouse && !lake && !toLake && state.won)) && (
            <section className="lake-win" role="status"><strong>{lake ? 'У тебя получилось!' : messages.completed || 'У тебя получилось!'}</strong>
            <div><button onClick={restart}>Играть снова</button>{onBack && <button onClick={onBack}>Выйти в меню</button>}</div>
          </section>)}
          {puzzle && <ChallengePanel puzzle={puzzle} press={makeMove} close={closeChallenge} />}
          {!puzzle && (greenhouse || !state.won) && (
            <button type="button" className="bear-stick" aria-label="Джойстик. Потяни в сторону для ходьбы, вверх для прыжка."
              onPointerDown={pressStick} onPointerMove={moveStick} onPointerUp={endStick}
              onPointerCancel={endStick} onLostPointerCapture={endStick}
              onClick={(event) => { if (event.detail === 0 && activePointer.current === null) controls.current.jump = true; }}>
              <span className="bear-stick-knob" style={{ left: `${stick.x * 22}%`, top: `${stick.y * 22}%` }} aria-hidden="true" />
            </button>
          )}
          {greenhouse && <FlyingKeyboardLesson key={lessonRun} crouching={crouching && state.grounded} />}
        </div>
        {tutorial === 'drag' && !drag && !selectedItem &&
          <DragGuide image={stage.item.image} target={itemTarget} landscape={landscape} bare />}
        {greenhouse && tutorialHint && <p className="bear-tutorial-tip" role="status">
          {tutorial === 'jump' ? <>
            <span className="bear-touch-tip"><HintText text={tutorialHint} /></span>
            <span className="bear-key-tip"><HintText text="Нажми пробел, чтобы прыгнуть" /></span>
          </> : <HintText text={tutorialHint} />}
        </p>}
      </div>
      {drag && draggedItem && <img className="bear-drag-ghost" src={draggedItem.image} alt="" draggable={false}
        style={{ left: sidewaysBounds ? drag.y - sidewaysBounds.top : drag.x,
          top: sidewaysBounds ? sidewaysBounds.right - drag.x : drag.y }} />}
    </main>
  );
}
