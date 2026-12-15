import { isArtBrief } from "../art-brief.ts";
import { verifyLake } from './lake.ts';
import { usesLevelWalkway } from './storybook-art.ts';
import type { WalkGame } from '../contracts/game.ts';
import { applyItem, canOpenChallenge, challengeFor, finishChallenge, inspectPlanter, stageFor, startWalk, stepWalk, targetFor, world, type WalkState } from './walk-game.ts';
import { isChallenge, verifiedChallenge } from './challenges.ts';
import { isArtStyleId } from '../art-style.ts';
import { validTablePlan } from '../table-game.ts';
import { validProject } from '../project-game.ts';

type WalkValidation =
  | { ok: true; game: WalkGame }
  | { ok: false; code: 'INVALID_WALK_GAME' | 'NO_VERIFIED_ROUTE'; path: string; message: string };

function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function invalidText(value: unknown, required: string[], optional: string[] = []) {
  const fields = object(value);
  return [...required, ...optional.filter((key) => fields[key] !== undefined)].find((key) => {
    const text = fields[key];
    return typeof text !== 'string' || text.trim() === '';
  });
}

function inRange(value: unknown, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function structureError(value: unknown): string | undefined {
  if (object(value).projectGame !== undefined && !validProject(object(value).projectGame)) return 'projectGame';
  if (object(value).tableGame !== undefined && !validTablePlan(object(value).tableGame)) return 'tableGame';
  if (object(value).director !== undefined && !validDirector(object(value).director)) return 'director';
  const gameField = invalidText(value, [], ['title','goal']);
  if (gameField) return gameField;
  const { version, hero, stages } = object(value);
  if (version !== 1) return 'version';
  const { artStyleId } = object(value);
  if (artStyleId !== undefined && !isArtStyleId(artStyleId)) return 'artStyleId';
  const { artBrief } = object(value);
  if (artBrief !== undefined && !isArtBrief(artBrief)) return "artBrief";
  const heroField = invalidText(hero, ['name', 'walkSheet'], ['neutralFace', 'blinkSheet', 'crouchPose', 'happyPose', 'portrait', 'customSprite']);
  if (heroField) return `hero.${heroField}`;
  const sprite = object(hero).customSprite;
  if (typeof sprite === 'string') {
    const pattern = /^\/api\/(?:hero-art|public-art\/[a-f0-9-]{36})\/[a-f0-9]{64}\.png$/;
    if (pattern.exec(sprite)?.[0] !== sprite) return 'hero.customSprite';
  }
  if (!Array.isArray(stages) || ![2, 3].includes(stages.length)) return 'stages';

  const challenge0 = object(stages[0]).challenge;
  const challenge1 = object(stages[1]).challenge;
  if (challenge0 !== undefined || challenge1 !== undefined) {
    if (!isChallenge(challenge0)) return 'stages[0].challenge';
    if (!isChallenge(challenge1) || challenge0 === challenge1) return 'stages[1].challenge';
    if (stages.length === 3) return 'stages[2]';
  }

  for (const [index, rawStage] of stages.entries()) {
    const path = `stages[${index}]`;
    const first = index === 0;
    const stage = object(rawStage);
    if (index === 2) {
      if (stage.kind !== 'lake') return 'stages[2].kind';
      const field = invalidText(stage, ['title'], ['win','background','bridgeArt','alternateBridgeArt','goalArt']);
      if (field) return 'stages[2].'+field;
      if (stage.bridge !== undefined && (typeof stage.bridge !== 'string' || !['ice','leaves','stones','stars','clouds'].includes(stage.bridge)))
        return 'stages[2].bridge';
      if (stage.cutaway !== undefined && typeof stage.cutaway !== 'boolean') return 'stages[2].cutaway';
      const glowItemField = stage.glowItem === undefined ? undefined : invalidText(stage.glowItem, ['name','image']);
      if (glowItemField) return `stages[2].glowItem.${glowItemField}`;
      continue;
    }
    const field = invalidText(stage, ['title', 'background']);
    if (field) return `${path}.${field}`;
    if (stage.artMirror !== undefined && typeof stage.artMirror !== 'boolean') return `${path}.artMirror`;
    if (!inRange(stage.floorY, 1, world.height)) return `${path}.floorY`;
    if (!inRange(stage.spawnX, 0, world.width)) return `${path}.spawnX`;
    if (first || stage.platform !== undefined) {
      const platform = object(stage.platform);
      const platformField = invalidText(platform, ['image', 'inspectLabel']);
      if (platformField) return `${path}.platform.${platformField}`;
      if (!inRange(platform.left, 0, world.width)) return `${path}.platform.left`;
      if (!inRange(platform.right, 0, world.width) || Number(platform.right) <= Number(platform.left)) {
        return `${path}.platform.right`;
      }
      if (!inRange(platform.height, Number.MIN_VALUE, Number(stage.floorY))) return `${path}.platform.height`;
    }
    const item = object(stage.item);
    const itemField = invalidText(item, ['id', 'name', 'image']);
    if (itemField) return `${path}.item.${itemField}`;
    if (!inRange(item.x, 0, world.width)) return `${path}.item.x`;
    if (!inRange(item.y, 0, Number(stage.floorY))) return `${path}.item.y`;

    const target = object(stage.target);
    const imageFields = ['closedImage', 'openImage'];
    const labels = ['closedLabel', 'openLabel', 'actionLabel'];
    const targetField = first ? invalidText(target, [...labels, ...imageFields]) : invalidText(target, labels, imageFields);
    if (targetField) return `${path}.target.${targetField}`;
    if (!inRange(target.x, 0, world.width)) return `${path}.target.x`;

    const messages = ['start', 'carrying', 'completed', 'collectTip', 'applyTip'];
    const tutorial = ['revealed', 'inspectTip', 'exitTip'];
    const messageField = first ? invalidText(stage.messages, [...messages, ...tutorial])
      : invalidText(stage.messages, messages, tutorial);
    if (messageField) return `${path}.messages.${messageField}`;
  }
}

const frame = 1 / 60;
const directions = [0, -0.5, 0.5, -1, 1];

function moveUntilGrounded(state: WalkState, direction: number, jump: boolean, game: WalkGame) {
  let next = stepWalk(state, direction, jump, frame, game);
  while (!next.grounded) next = stepWalk(next, direction, false, frame, game);
  return next;
}

function checkRoute(game: WalkGame): WalkValidation {
  const pending: WalkState[] = [];
  const candidate0 = challengeFor('greenhouse', game);
  const candidate1 = challengeFor('forest', game);
  const solved0 = candidate0 && verifiedChallenge(candidate0);
  const solved1 = candidate1 && verifiedChallenge(candidate1);
  if (candidate0 && !solved0) return { ok: false, code: 'NO_VERIFIED_ROUTE', path: 'stages[0].challenge', message: 'Не удалось решить мини-игру первой сцены.' };
  if (candidate1 && !solved1) return { ok: false, code: 'NO_VERIFIED_ROUTE', path: 'stages[1].challenge', message: 'Не удалось решить мини-игру второй сцены.' };
  const visited = new Set<string>();
  const enqueue = (state: WalkState) => {
    const key = [state.level, Math.round(state.x), state.y, state.planterInspected, state.inventory.length, state.won].join(':');
    if (visited.has(key)) return;
    visited.add(key);
    pending.push(state);
  };
  enqueue(startWalk('greenhouse', game));

  let path = 'stages[0].platform';
  let progress = 0;
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const state = pending[cursor];
    if (state.level === 'forest' && state.won) {
      if (!game.stages[2] || verifyLake(state, usesLevelWalkway(game.stages[2].background))) return { ok: true, game };
      return { ok: false, code: 'NO_VERIFIED_ROUTE', path: 'stages[2]', message: 'Не удалось пройти финальную сцену.' };
    }

    const { item, challenge } = stageFor(state.level, game);
    if (challenge) {
      const solved = state.level === 'greenhouse' ? solved0 : solved1;
      if (solved && canOpenChallenge(state, game)) enqueue(finishChallenge(state, solved, game));
    } else {
      const inspected = inspectPlanter(state, game);
      if (inspected !== state) enqueue(inspected);
      if (state.inventory.includes(item.id)) {
        enqueue(applyItem(state, item.id, targetFor(state.level, game).id, game));
      }
    }

    const phase = state.level === 'forest' ? 3 : state.won ? 2 : state.planterInspected ? 1 : 0;
    if (phase > progress) {
      progress = phase;
      path = phase === 3 ? 'stages[1].item' : phase === 2 ? 'stages[0].target.x' : 'stages[0].item';
    }
    // Sample realizable controls from each reachable standing or landing position.
    for (const direction of directions) {
      if (direction !== 0) enqueue(moveUntilGrounded(state, direction, false, game));
      enqueue(moveUntilGrounded(state, direction, true, game));
    }
  }
  return { ok: false, code: 'NO_VERIFIED_ROUTE', path, message: `Не удалось подтвердить путь до шага ${path}.` };
}

export function validateWalkGame(value: unknown): WalkValidation {
  const path = structureError(value);
  if (path) return { ok: false, code: 'INVALID_WALK_GAME', path, message: `Проверь поле ${path}.` };
  const rules = object(value).rules;
  if (rules !== undefined && !solution(rules as Parameters<typeof solution>[0]))
    return { ok: false, code: 'NO_VERIFIED_ROUTE', path: 'rules', message: 'Нет короткого пути к победе.' };
  // Table mini-games have their own rules and win conditions. Their three-stage
  // envelope exists for catalog compatibility; it is not a walk route to solve.
  if (object(value).tableGame !== undefined || object(value).projectGame !== undefined) return { ok: true, game: value as WalkGame };
  return checkRoute(value as WalkGame);
}
import { validDirector } from '../director.ts';
import { solution } from '../rules.ts';
