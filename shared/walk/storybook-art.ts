const terrain = /^\/quest-art\/storybook\/(desert|forest|ice|mountains|orbit)\/terrain\.webp$/;
const city = '/quest-art/storybook/city/';

const clock = /(?:^|[^\p{L}])час(?:ы|ов|ам|ах|овой|овая|овую|овн)/iu;
const railway = /вокзал|павильон|перрон|поезд/iu;

export function storybookFinaleBackground(background: string, story = ''): string {
  if (background === city + 'terrain.webp' && (clock.test(story) || railway.test(story))) return city + 'railway.webp';
  return background.replace(terrain, '/quest-art/storybook/$1/finale.webp');
}

export function usesLevelWalkway(background: string | undefined): boolean {
  return background === city + 'terrain.webp' || background === city + 'railway.webp';
}

export function storybookCrouchArt(portrait: string | undefined): string | undefined {
  const shape = portrait?.match(/^\/quest-art\/storybook\/hero\/(cat|fox|bear|rabbit|robot|owl|panda|child|frog|dragon|octopus-0)\.webp$/)?.[1];
  if (shape) return '/quest-art/storybook/hero/' + shape.replace('-0', '') + '-crouch.webp';
}

export function storybookFinaleGoal(background: string | undefined, story: string): string | undefined {
  if (!usesLevelWalkway(background)) return undefined;
  if (clock.test(story)) return city + 'clock-tower.webp';
  if (/концерт|музык|оркестр|мелоди/iu.test(story)) return city + 'music-kiosk.webp';
  if (/маяк|сигнальн/iu.test(story)) return city + 'signal-tower.webp';
  if (railway.test(story)) return city + 'station-pavilion.webp';
}
