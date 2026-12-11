import { isSpacePhoto, terrains, type SpacePhoto, type Terrain } from './route.ts';

export const spaceHeroPresets = ['mira', 'yoda'] as const;
const sceneKinds = ['launch', 'flight', 'landing'] as const;
type SceneKind = typeof sceneKinds[number];

type Scene<K extends SceneKind> = {
  kind: K;
  title: string;
  hint: string;
  background?: SpacePhoto;
};

export type SpaceV1Game = {
  kind: 'space';
  title: string;
  goal: string;
  hero: { name: string; preset: typeof spaceHeroPresets[number] };
  stages: [Scene<'launch'>, Scene<'flight'>, Scene<'landing'> & { terrain?: Terrain }];
};

export type SpaceV1Response = { templateId: 'space-v1'; game: SpaceV1Game };

type ValidationFailure = { ok: false; path: string; message: string };
type ValidationResult = { ok: true; game: SpaceV1Game } | ValidationFailure;

const invalid = (path: string, message: string): ValidationFailure => ({ ok: false, path, message });

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
    && !/[<>\u0000-\u001f]/u.test(value);
}

export function validateSpaceGame(value: unknown): ValidationResult {
  if (!isRecord(value) || value.kind !== 'space') return invalid('kind', 'Ожидается формат space.');
  if (!isText(value.title, 64)) return invalid('title', 'Название должно содержать от 1 до 64 символов.');
  if (!isText(value.goal, 140)) return invalid('goal', 'Цель должна содержать от 1 до 140 символов.');
  if (!isRecord(value.hero)) return invalid('hero', 'Нужен один общий герой для всех сцен.');
  if (!isText(value.hero.name, 32)) return invalid('hero.name', 'Имя героя должно содержать от 1 до 32 символов.');
  if (!spaceHeroPresets.includes(value.hero.preset as typeof spaceHeroPresets[number]))
    return invalid('hero.preset', 'Ожидается один из встроенных героев: mira или yoda.');
  if (!Array.isArray(value.stages) || value.stages.length !== sceneKinds.length)
    return invalid('stages', 'Нужны ровно три сцены: старт, полёт и посадка.');

  for (const [index, kind] of sceneKinds.entries()) {
    const scene: unknown = value.stages[index];
    const path = `stages[${index}]`;
    if (!isRecord(scene) || scene.kind !== kind)
      return invalid(`${path}.kind`, `Ожидается сцена ${kind}.`);
    if (!isText(scene.title, 52)) return invalid(`${path}.title`, 'Название сцены должно содержать от 1 до 52 символов.');
    if (!isText(scene.hint, 100)) return invalid(`${path}.hint`, 'Подсказка должна содержать от 1 до 100 символов.');
    if (scene.background !== undefined && !isSpacePhoto(scene.background))
      return invalid(`${path}.background`, 'Нужен фон WebP с автором, источником и лицензией.');
    if (scene.terrain !== undefined && (kind !== 'landing' || !terrains.includes(scene.terrain as Terrain)))
      return invalid(`${path}.terrain`, 'Тип местности разрешён только при посадке: rock, ice, sand, metal или forest.');
    for (const key of Object.keys(scene)) {
      if (!['kind', 'title', 'hint', 'background', 'terrain'].includes(key))
        return invalid(`${path}.${key}`, 'Сцена принимает оформление и текст. Геометрия и герой задаются на уровне шаблона и игры.');
    }
  }
  return { ok: true, game: value as SpaceV1Game };
}
