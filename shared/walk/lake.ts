import type { WalkState } from './walk-game.ts';
import { steerJump } from '../platform-jump.ts';

export type PlayerState = WalkState & { lake?: 'search' | 'carry' | 'cross' | 'finish'; splash?: number; celebration?: number };
export const pads = [422, 606];
export function enterLake(s: PlayerState): PlayerState {
  return { ...s, lake: 'search', celebration: undefined, x: 85, y: 0, grounded: true, velocityY: 0, takeoff: 0, inventory: [], won: false, moving: false, joyRemaining: 0 };
}
export function plant(s: PlayerState): PlayerState {
  return s.lake === 'carry' ? { ...s, inventory: [], lake: 'cross' } : s;
}
export function stepLake(s: PlayerState, dir: number, jump: boolean, duck: boolean, dt: number, levelWalkway = false): PlayerState {
  if (s.lake === 'finish') return s;
  if (s.splash) return { ...s, splash: Math.max(0, s.splash - dt) };
  const n = { ...s, joyRemaining: Math.max(0, s.joyRemaining - dt) };
  const searching = s.lake === 'search';
  const launching = jump && s.grounded && !duck;
  const airborne = launching || !s.grounded;
  if (s.grounded) n.takeoff = launching ? dir : 0;
  const travel = s.grounded ? dir : steerJump(n.takeoff, dir);
  const speed = airborne ? 265 : duck ? 125 : 220;
  n.x = Math.max(30, Math.min(searching ? 182 : s.lake === 'carry' ? 303 : 875,
    s.x + travel * speed * dt));
  n.moving = n.x !== s.x;
  if (dir && s.grounded) n.facing = dir < 0 ? -1 : 1;
  n.stride += Math.abs(n.x - s.x);
  if (searching && duck && n.x >= 142) {
    n.lake = 'carry';
    n.inventory = ['firefly'];
    n.joyRemaining = 1;
  }
  n.velocityY = (launching ? 735 : s.velocityY) - 2000 * dt;
  n.y += n.velocityY * dt;
  const support = levelWalkway || n.x <= 313 || n.x >= 716 || pads.some(x => Math.abs(n.x - x) <= 68);
  n.grounded = support && n.y <= 0 && s.y >= 0;
  if (n.grounded) n.y = n.velocityY = n.takeoff = 0;
  if (n.y < -47) return { ...n, x: 265, y: 0, grounded: true, moving: false, velocityY: 0, takeoff: 0, splash: .55 };
  if (n.x >= 798 && n.grounded) Object.assign(n, { lake: 'finish', won: true, moving: false, facing: -1 });
  return n;
}

export function afterFire(s: PlayerState, dt: number): PlayerState {
  // Allow the fire and happy pose to play even when the bear is already at the campfire.
  const remaining = (s.celebration ?? 1.65) - dt;
  if (remaining <= 0) return enterLake(s);
  const velocity = s.velocityY - 1450 * dt;
  const y = Math.max(0, s.y + velocity * dt);
  return { ...s, celebration: remaining, moving: false, y, grounded: y === 0,
    velocityY: y === 0 ? 0 : velocity, joyRemaining: remaining };
}

// Replay a fixed route through the built-in lake using the same physics as the player.
export function verifyLake(s: PlayerState, levelWalkway = false) {
  const dt = 1 / 60;
  for (let i=0; i<200 && !s.lake; i++) s = afterFire(s, dt);
  if (!s.lake) return false;
  for (let i=0; i<35; i++) s = stepLake(s, 1, false, false, dt);
  s = plant(stepLake(s, 0, false, true, dt));
  for (let i=0; i<22; i++) s = stepLake(s, 1, false, false, dt);
  for (let i=0; i<180 && !s.splash; i++) s = stepLake(s, 1, !levelWalkway && s.grounded, false, dt, levelWalkway);
  return s.lake === 'finish';
}
