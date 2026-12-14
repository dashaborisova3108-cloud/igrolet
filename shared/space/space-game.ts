import { steerJump } from '../platform-jump.ts';

// Coordinates are in the same 960 × 480 logical viewport as the walk player.
// Ground scenes measure height from the floor. Flight positions use screen coordinates.
export const spaceGame = {
  kind: 'space',
  stages: [
    { title: 'На космодроме', crystalX: 477, rocketX: 765 },
    { title: 'Звёздный путь', stars: [[555, 215], [646, 326], [550, 152]],
      rocks: [[385, 365, 42], [850, 106, 34], [1240, 257, 46], [1640, 390, 35]] },
    { title: 'Лунная долина', gaps: [[295, 379], [548, 648]], starX: 814 },
  ],
} as const;

export type SpaceGame = typeof spaceGame;
export type SpaceState = {
  phase: 'meadow' | 'launch' | 'flight' | 'landing' | 'moon' | 'rescue' | 'won';
  time: number; x: number; y: number; vy: number; facing: 1 | -1; takeoff: number;
  stride: number; moving: boolean; duck: boolean; joy: number;
  isMira: boolean; enteredLowPassage: boolean;
  crystal: 'field' | 'bag' | 'rocket'; stars: number; hit: number; checkpoint: number;
};
export type Input = { x: number; y: number; jump: boolean };

export const spaceGroundY = { meadow: 377, deck: 364, landing: 386 } as const;
export const miraLowPassage = { start: 573, end: 643, clearance: 99 } as const;
export const miraFallDepth = 92;
export const miraReturnTime = .24;

export function spaceFootOffset(frameHeight: number, contactRow: number): string {
  return `${(frameHeight - contactRow) / frameHeight * 100}%`;
}

export function startSpace(isMira = false): SpaceState {
  return { phase: 'meadow', time: 0, x: 186, y: 0, vy: 0, facing: 1, takeoff: 0,
    stride: 0, moving: false, duck: false, joy: 0, crystal: 'field', stars: 0, hit: 0, checkpoint: 130,
    isMira, enteredLowPassage: false };
}

export function fuel(s: SpaceState): SpaceState {
  return s.phase === 'meadow' && s.crystal === 'bag' ? { ...s, crystal: 'rocket' } : s;
}

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
export function flyingStar(s: SpaceState) {
  const pos = spaceGame.stages[1].stars[s.stars];
  if (!pos) return null;
  return { x: pos[0] + Math.max(0, 320 - s.time * 155), y: pos[1] + 14 * Math.sin(s.time * 2) };
}

export function rocksAt(time: number) {
  return spaceGame.stages[1].rocks.map(([x, y, radius]) => ({
    x: ((x + 100 - time * 120) % 1580 + 1580) % 1580 - 100, y, radius,
  }));
}

export function stepSpace(s: SpaceState, input: Input, dt: number,
  landingGaps?: readonly (readonly [number, number])[],
): SpaceState {
  if (s.phase === 'won') return s;
  const n = { ...s, time: s.time + dt, joy: Math.max(0, s.joy - dt), hit: Math.max(0, s.hit - dt) };
  const change = (phase: SpaceState['phase'], x: number, y: number): SpaceState =>
    ({ ...n, phase, time: 0, x, y, vy: 0, takeoff: 0, moving: false, duck: false, hit: 0, joy: 0, facing: 1 });
  if (s.phase === 'launch') return n.time >= 1.65 ? change('flight', 175, 244) : n;
  if (s.phase === 'landing') return n.time >= 1.85 ? change('moon', 130, 0) : n;
  if (s.phase === 'rescue') return n.time >= 3.4 ? change('won', n.x, 0) : n;
  if (s.phase === 'flight') {
    const length = Math.max(1, Math.hypot(input.x, input.y));
    n.x = clamp(s.x + input.x / length * 330 * dt, 90, 875);
    n.y = clamp(s.y + input.y / length * 330 * dt, 82, 413);
    n.vy = input.y;
    const star = flyingStar(n)!;
    if (Math.hypot(n.x - star.x, n.y - star.y) < 70) {
      n.stars++;
      n.joy = .65;
      if (n.stars === spaceGame.stages[1].stars.length) return change('landing', n.x, n.y);
    }
    if (!n.hit && rocksAt(n.time).some(r => Math.hypot(n.x-r.x, n.y-r.y) < r.radius + 32)) {
      n.x = Math.max(90, n.x - 56);
      n.hit = .85;
    }
    return n;
  }

  const moon = s.phase === 'moon';
  const [field, , surface] = spaceGame.stages;
  const grounded = s.y === 0 && !s.vy;
  if (s.isMira && s.phase === 'meadow' && s.crystal === 'bag' && !grounded) {
    // The pickup reaction is played after landing if the gem was grabbed in the air.
    n.joy = s.joy;
  }
  const passage = s.phase === 'meadow' && s.isMira ? miraLowPassage : undefined;
  const inside = passage && s.x > passage.start && s.x < passage.end;
  const launching = grounded && input.jump && !inside;
  n.duck = grounded && !launching && (Boolean(inside) || input.y > .48);
  if (grounded) n.takeoff = launching ? input.x : 0;
  const air = launching || !grounded;
  const speed = moon ? (air ? (s.isMira ? 208 : 280) : 235) : air && s.isMira ? 174 : 287;
  const travel = grounded ? input.x : s.isMira ? n.takeoff * .82 + input.x * .18 : steerJump(n.takeoff, input.x);
  const dx = travel * speed * dt * (n.duck ? .4 : 1);
  n.x = clamp(s.x + dx, 48, moon ? 915 : field.rocketX - 36);
  if (passage && !n.duck) {
    if (s.x <= passage.start) n.x = Math.min(n.x, passage.start);
    if (s.x >= passage.end) n.x = Math.max(n.x, passage.end);
  }
  if (passage && n.duck && n.x > passage.start && n.x < passage.end) n.enteredLowPassage = true;
  n.moving = n.x !== s.x;
  if (grounded && n.moving) n.facing = dx < 0 ? -1 : 1;
  if (grounded) n.stride += Math.abs(n.x - s.x);
  const gap = moon && (landingGaps ?? surface.gaps).some(([a,b]) => n.x > a && n.x < b);
  const gravity = moon ? 1800 : 1850;
  n.vy = (launching ? (moon ? 660 : 610) : s.vy) - gravity * dt;
  n.y += n.vy * dt;
  if (!gap && n.y <= 0 && s.y >= 0) n.y = n.vy = n.takeoff = 0;
  if (n.y < -(s.isMira ? miraFallDepth : 50)) {
    return { ...n, x: s.checkpoint, y: 0, vy: 0, takeoff: 0, hit: s.isMira ? miraReturnTime : .45, moving: false };
  }
  if (moon) {
    if (!n.y && landingGaps) {
      const [first, second] = landingGaps;
      if (first && second && n.x >= first[1] + 8 && n.x <= second[0] - 8)
        n.checkpoint = (first[1] + second[0]) / 2;
    } else if (!n.y && n.x >= 396 && n.x <= 538) n.checkpoint = 446;
    if (Math.abs(n.x - surface.starX) < 64 && n.y === 0) return change('rescue', n.x, 0);
  } else {
    if (s.crystal === 'field' && Math.abs(n.x - field.crystalX) < 47 && n.y < 102) {
      n.crystal = 'bag';
      n.joy = s.isMira ? .6 : .72;
    }
    if (n.crystal === 'rocket' && n.x >= field.rocketX - 76 && !n.y) return change('launch', n.x, 0);
  }
  return n;
}
