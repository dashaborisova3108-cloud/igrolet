export const challengeKinds = ['sequence', 'pairs', 'lights'] as const;
export type WalkChallenge = typeof challengeKinds[number];
export type GameSymbol = 0 | 1 | 2;
export const symbols = [
  { icon: '★', name: 'Звезда' },
  { icon: '◆', name: 'Ромб' },
  { icon: '●', name: 'Круг' },
] as const;
type Base = { solved: boolean; missed: boolean };
export type ChallengeState =
  | (Base & { kind: 'sequence'; order: readonly GameSymbol[]; count: number })
  | (Base & { kind: 'pairs'; cards: readonly GameSymbol[]; first: number | null; wrong: readonly number[]; matched: number })
  | (Base & { kind: 'lights'; mask: number });

export function isChallenge(value: unknown): value is WalkChallenge {
  return typeof value === 'string' && challengeKinds.includes(value as WalkChallenge);
}

function hash(value: string) {
  let index = 0;
  for (const char of value) index = (Math.imul(index, 31) + (char.codePointAt(0) ?? 0)) >>> 0;
  return index;
}

export function chooseChallenges(idea: string, first: unknown, second: unknown): [WalkChallenge, WalkChallenge] {
  const offset = hash(idea.trim().toLowerCase()) % challengeKinds.length;
  const variation = [...challengeKinds.slice(offset), ...challengeKinds.slice(0, offset)];
  const a = isChallenge(first) ? first : variation[0];
  const b = isChallenge(second) && second !== a ? second : variation.find((kind) => kind !== a)!;
  return [a, b];
}

export function createChallenge(kind: WalkChallenge, scene: string): ChallengeState {
  const random = hash(scene);
  const base = { solved: false, missed: false };
  if (kind === 'lights') {
    // All starts are recoverable: the three switches generate every mask.
    return { ...base, kind, mask: random % 7 };
  }
  const a = (random % 3) as GameSymbol;
  const b = ((a + 1 + (random >>> 4) % 2) % 3) as GameSymbol;
  if (kind === 'sequence') {
    return { ...base, kind, order: [a, b, (3 - a - b) as GameSymbol], count: 0 };
  }
  const layouts = [[a, b, b, a], [b, a, b, a], [a, b, a, b], [b, a, a, b]] as const;
  return { ...base, kind, cards: layouts[(random >>> 3) % layouts.length], first: null, wrong: [], matched: 0 };
}

export function pressChallenge(state: ChallengeState, index: number): ChallengeState {
  if (state.solved || !Number.isInteger(index) || index < 0 || index >= (state.kind === 'pairs' ? 4 : 3)) return state;
  if (state.kind === 'sequence') {
    if (state.order[state.count] !== index) return { ...state, count: 0, missed: true };
    const count = state.count + 1;
    return { ...state, count, solved: count === state.order.length, missed: false };
  }
  if (state.kind === 'lights') {
    const mask = state.mask ^ ((index === 2 ? 1 : 3) << index);
    return { ...state, mask, solved: mask === 7 };
  }
  if (state.matched & (1 << index) || state.first === index) return state;
  if (state.first === null) return { ...state, first: index, wrong: [], missed: false };
  if (state.cards[state.first] !== state.cards[index]) {
    return { ...state, first: null, wrong: [state.first, index], missed: true };
  }
  const matched = state.matched | (1 << index) | (1 << state.first);
  return { ...state, first: null, wrong: [], matched, solved: matched === 15, missed: false };
}

export function verifiedChallenge(initial: ChallengeState): ChallengeState | null {
  const pending = [initial];
  const seen = new Set([JSON.stringify(initial)]);
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const state = pending[cursor];
    if (state.solved) return state;
    for (let index = 0; index < (state.kind === 'pairs' ? 4 : 3); index++) {
      const next = pressChallenge(state, index);
      const key = JSON.stringify(next);
      if (!seen.has(key)) {
        seen.add(key);
        pending.push(next);
      }
    }
  }
  return null;
}
