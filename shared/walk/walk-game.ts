import example from './walk-example.json' with { type: 'json' };
import type { WalkGame } from '../contracts/game.ts';
import { createChallenge, type ChallengeState } from './challenges.ts';
import { steerJump } from '../platform-jump.ts';

export const demoWalk = example as WalkGame;
export const world = { width: 960, height: 480 };

export type CollectibleId = string;
export type Level = 'greenhouse' | 'forest';
export type ItemTarget = 'door' | 'campfire';

export type WalkState = {
  level: Level;
  x: number;
  y: number;
  velocityY: number;
  takeoff: number;
  grounded: boolean;
  facing: -1 | 1;
  moving: boolean;
  stride: number;
  inventory: CollectibleId[];
  planterInspected: boolean;
  joyRemaining: number;
  won: boolean;
};

const bearRadius = 23;
const speed = 332;
const gravity = 2080;
const jumpSpeed = 760;

export function stageFor(level: Level, game: WalkGame = demoWalk) {
  return game.stages[level === 'greenhouse' ? 0 : 1];
}

export function startWalk(level: Level = 'greenhouse', game: WalkGame = demoWalk): WalkState {
  return { level, x: stageFor(level, game).spawnX, y: 0, velocityY: 0, takeoff: 0, grounded: true, facing: 1, moving: false, stride: 0,
    inventory: [], planterInspected: false, joyRemaining: 0, won: false };
}

export function readStick(offsetX: number, offsetY: number, wasUp: boolean) {
  const scale = Math.max(1, Math.hypot(offsetX, offsetY));
  const x = offsetX / scale;
  const y = offsetY / scale;
  const up = y < (wasUp ? -0.3 : -0.46);
  return { x, y, direction: Math.abs(x) < 0.18 ? 0 : x, up, jump: up && !wasUp };
}

export function canInspectPlanter(state: WalkState, game: WalkGame = demoWalk): boolean {
  if (stageFor(state.level, game).challenge) return false;
  const platform = stageFor(state.level, game).platform;
  return Boolean(platform && state.level === 'greenhouse' && !state.planterInspected && !state.won && state.y <= platform.height
    && state.x > platform.left - 83 && state.x < platform.right + 83);
}

export function inspectPlanter(state: WalkState, game: WalkGame = demoWalk): WalkState {
  return canInspectPlanter(state, game) ? { ...state, planterInspected: true } : state;
}

export function targetFor(level: Level, game: WalkGame = demoWalk) {
  const stage = stageFor(level, game);
  const id: ItemTarget = level === 'greenhouse' ? 'door' : 'campfire';
  return { ...stage.target, id, item: stage.item.id };
}

export function levelItems(state: WalkState, game: WalkGame = demoWalk) {
  const { item, platform, challenge } = stageFor(state.level, game);
  if (challenge) {
    // Match the visible collectible to the actual collision position. The
    // old stamped item remains on the platform only in legacy games.
    const onPlatform = platform && item.x >= platform.left - 36 && item.x <= platform.right + 36;
    return [{ ...item, y: 0, x: onPlatform ? Math.max(35, platform.left - 63) : item.x }];
  }
  return state.level === 'forest' || state.planterInspected ? [item] : [];
}

export function applyItem(state: WalkState, item: CollectibleId, target: ItemTarget, game: WalkGame = demoWalk): WalkState {
  const expected = targetFor(state.level, game);
  if (stageFor(state.level, game).challenge) return state;
  if (state.won || target !== expected.id || item !== expected.item || !state.inventory.includes(item)) {
    return state;
  }
  return { ...state, inventory: state.inventory.filter((id) => id !== item), moving: false, won: true };
}


export function canOpenChallenge(state: WalkState, game: WalkGame) {
  const stage = stageFor(state.level, game);
  return Boolean(stage.challenge && !state.won && state.grounded && state.y <= 38 &&
    state.inventory.includes(stage.item.id) && Math.abs(state.x - stage.target.x) <= 132);
}

export function challengeFor(level: Level, game: WalkGame) {
  const stage = stageFor(level, game);
  return stage.challenge ? createChallenge(stage.challenge, stage.title + '|' + stage.item.name) : null;
}

export function finishChallenge(state: WalkState, result: ChallengeState, game: WalkGame): WalkState {
  const stage = stageFor(state.level, game);
  if (result.kind !== stage.challenge || !result.solved || !canOpenChallenge(state, game)) return state;
  return { ...state, inventory: state.inventory.filter((id) => id !== stage.item.id), moving: false, won: true };
}
export function tutorialStep(state: WalkState, game: WalkGame = demoWalk) {
  if (stageFor(state.level, game).challenge) return null;
  const item = stageFor(state.level, game).item.id;
  if (state.level === 'forest') {
    if (state.won) return null;
    return state.inventory.includes(item) ? 'forest-use' : 'forest-jump';
  }
  if (state.won) return 'next';
  if (state.inventory.includes(item)) return 'drag';
  if (state.planterInspected) return 'jump';
  return canInspectPlanter(state, game) ? 'inspect' : 'move';
}

export function stepWalk(state: WalkState, direction: number, jump: boolean, dt: number, game: WalkGame = demoWalk): WalkState {
  if (state.level === 'forest' && state.won) return state;

  const { platform, target } = stageFor(state.level, game);
  const moving = Math.abs(direction) > 0.01;
  const launching = jump && state.grounded;
  if (!moving && !launching && state.grounded && !state.moving) {
    return state.joyRemaining > 0 ? { ...state, joyRemaining: Math.max(0, state.joyRemaining - dt) } : state;
  }

  const velocity = (launching ? jumpSpeed : state.velocityY) - gravity * dt;
  const nextY = state.y + velocity * dt;
  const takeoff = launching ? direction : state.takeoff;
  const travel = state.grounded ? direction : steerJump(takeoff, direction);
  let x = Math.max(bearRadius, Math.min(world.width - bearRadius, state.x + travel * speed * dt));
  if (state.level === 'greenhouse' && !state.won) x = Math.min(x, target.x - bearRadius - 16);

  // The sides stop the bear until its feet clear the rim.
  if (platform && Math.max(state.y, nextY) < platform.height) {
    if (state.x <= platform.left - bearRadius && x > platform.left - bearRadius) x = platform.left - bearRadius;
    if (state.x >= platform.right + bearRadius && x < platform.right + bearRadius) x = platform.right + bearRadius;
  }

  const onPlanter = platform && x + bearRadius > platform.left && x - bearRadius < platform.right
    && state.y >= platform.height && nextY <= platform.height;
  const y = Math.max(onPlanter ? platform.height : 0, nextY);
  const grounded = onPlanter || y === 0;
  if (state.level === 'greenhouse' && state.won && x >= target.x - 12 && grounded) return startWalk('forest', game);

  const inventory = [...state.inventory];

  for (const item of levelItems(state, game)) {
    if (inventory.length === 3) break;
    if (!inventory.includes(item.id) && Math.abs(x - item.x) < 33
      && item.y >= y - 28 && item.y <= y + 67) inventory.push(item.id);
  }

  return {
    ...state, x, y, grounded, inventory,
    joyRemaining: inventory.length > state.inventory.length ? 1.15 : Math.max(0, state.joyRemaining - dt),
    velocityY: grounded ? 0 : velocity,
    takeoff: grounded ? 0 : takeoff,
    facing: state.grounded && moving ? (direction < 0 ? -1 : 1) : state.facing,
    moving: x !== state.x,
    stride: grounded ? state.stride + Math.abs(x - state.x) : state.stride,
  };
}
