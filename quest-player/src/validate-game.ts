import { advanceAction, canChoose, chooseAction, isVisible, startGame, type Game, type Progress } from './game.ts';

type IssueCode = 'INVALID_GAME' | 'NO_REACHABLE_END' | 'DEAD_END' | 'STATE_LIMIT';

export type GameValidation =
  | { ok: true; game: Game; exploredStates: number }
  | { ok: false; code: IssueCode; message: string; exploredStates: number };

const stateLimit = 10_000;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function optionalText(value: unknown): boolean {
  return value === undefined || text(value);
}

function coordinate(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

function positionedImage(value: unknown): value is Record<string, unknown> {
  return record(value) && coordinate(value.x) && coordinate(value.y)
    && (value.width === undefined || (coordinate(value.width) && value.width !== 0))
    && optionalText(value.image);
}

function structureError(value: unknown): string | undefined {
  if (!record(value) || !text(value.title) || !text(value.startScene)
    || !record(value.items) || !record(value.scenes)) {
    return 'Нужны название игры, начальная сцена, список предметов и список сцен.';
  }

  const { items, scenes, startScene, itemImages } = value;
  if (!Object.hasOwn(scenes, startScene)) return `Начальной сцены «${startScene}» нет в списке сцен.`;
  if (!Object.entries(items).every(([id, name]) => text(id) && text(name))) {
    return 'У каждого предмета должны быть идентификатор и название.';
  }
  if (itemImages !== undefined && (!record(itemImages)
    || !Object.entries(itemImages).every(([id, image]) => Object.hasOwn(items, id) && text(image)))) {
    return 'Изображения предметов должны ссылаться на существующие предметы и иметь адрес.';
  }

  for (const [id, scene] of Object.entries(scenes)) {
    if (!text(id) || !record(scene) || !text(scene.title) || !text(scene.text)
      || !optionalText(scene.litText) || !Array.isArray(scene.actions)) {
      return `Сцена «${id}» должна содержать заголовок, текст и список действий.`;
    }
    const art = scene.art;
    if (art !== undefined && (!record(art) || !text(art.background) || !optionalText(art.lightFlag)
      || (art.decoration !== undefined && (!positionedImage(art.decoration)
        || !text(art.decoration.image) || art.decoration.width === undefined)))) {
      return `В сцене «${id}» неверно задано изображение или его положение.`;
    }

    const labels = new Set<string>();
    for (const action of scene.actions) {
      if (!record(action) || !text(action.label) || !text(action.nextScene)
        || !optionalText(action.requiresFlag) || !optionalText(action.setsFlag)
        || !optionalText(action.consequence) || !optionalText(action.unavailableText)
        || (action.hotspot !== undefined && !positionedImage(action.hotspot))) {
        return `В сцене «${id}» неверно описано действие.`;
      }
      if (labels.has(action.label.trim())) return `В сцене «${id}» повторяется действие «${action.label}».`;
      labels.add(action.label.trim());
      if (!Object.hasOwn(scenes, action.nextScene)) {
        return `Действие «${action.label}» ведёт в несуществующую сцену «${action.nextScene}».`;
      }
      const effect = action.itemEffect;
      if (effect !== undefined && (!record(effect) || (effect.type !== 'take' && effect.type !== 'use')
        || !text(effect.itemId) || !Object.hasOwn(items, effect.itemId))) {
        return `Для действия «${action.label}» указан неизвестный предмет или неподдерживаемая операция.`;
      }
    }
  }

  if (!(scenes[startScene] as Game['scenes'][string]).actions.length) {
    return 'В начальной сцене должно быть хотя бы одно действие.';
  }
}

function stateKey(progress: Progress): string {
  return JSON.stringify([progress.sceneId, [...progress.inventory].sort(), [...progress.flags].sort()]);
}

export function validateGame(input: unknown): GameValidation {
  const error = structureError(input);
  if (error) return { ok: false, code: 'INVALID_GAME', message: error, exploredStates: 0 };

  const game = input as Game;
  const start = startGame(game);
  const states = [start];
  const predecessors = new Map<string, Set<string>>([[stateKey(start), new Set()]]);
  const endings: string[] = [];
  const reachablePickups = new Set<string>();
  const blockedUses = new Map<string, string>();

  for (const progress of states) {
    const key = stateKey(progress);
    const scene = game.scenes[progress.sceneId];
    if (!scene.actions.length) endings.push(key);

    for (const action of scene.actions) {
      const effect = action.itemEffect;
      if (!canChoose(action, progress)) {
        if (effect?.type === 'use' && isVisible(action, progress)) blockedUses.set(effect.itemId, action.label);
        continue;
      }
      if (effect?.type === 'take') reachablePickups.add(effect.itemId);

      const next = advanceAction(chooseAction(progress, action));
      const nextKey = stateKey(next);
      if (!predecessors.has(nextKey)) {
        if (states.length >= stateLimit) {
          return { ok: false, code: 'STATE_LIMIT', message: 'Слишком много состояний для проверки. Упростите ветвление квеста.', exploredStates: states.length };
        }
        predecessors.set(nextKey, new Set());
        states.push(next);
      }
      predecessors.get(nextKey)!.add(key);
    }
  }

  if (!endings.length) {
    const missing = [...blockedUses].find(([id]) => !reachablePickups.has(id));
    const message = missing
      ? `Финал недостижим. Действие «${missing[1]}» требует предмет «${game.items[missing[0]]}», но получить его из доступных сцен невозможно.`
      : 'Финал недостижим ни одним доступным маршрутом.';
    return { ok: false, code: 'NO_REACHABLE_END', message, exploredStates: states.length };
  }

  const canFinish = new Set(endings);
  for (const key of endings) {
    for (const previous of predecessors.get(key)!) {
      if (canFinish.has(previous)) continue;
      canFinish.add(previous);
      endings.push(previous);
    }
  }

  const trap = states.find((progress) => !canFinish.has(stateKey(progress)));
  if (trap) {
    return {
      ok: false, code: 'DEAD_END', exploredStates: states.length,
      message: `В сцене «${game.scenes[trap.sceneId].title}» возможна ситуация, из которой нельзя завершить игру. Добавьте путь назад или другой выход.`,
    };
  }
  return { ok: true, game, exploredStates: states.length };
}
