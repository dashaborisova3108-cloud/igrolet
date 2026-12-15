import {readFileSync} from 'node:fs';
import {storybookCrouchArt, storybookFinaleBackground} from '../../shared/walk/storybook-art.ts';

const artRoot = '/quest-art/storybook';
const asset = (scenery, name) => `${artRoot}/${scenery}/${name}.webp`;
export const sceneryNames = ['reef', 'forest', 'orbit', 'mountains', 'desert', 'city', 'ice'];
const cachedImages = new Map();

export function embeddedArt(url) {
  if (!cachedImages.has(url)) {
    const bytes = readFileSync(new URL(`../../web/public${url}`, import.meta.url));
    const mime = url.endsWith('.png') ? 'image/png' : url.endsWith('.jpg') || url.endsWith('.jpeg') ? 'image/jpeg' : 'image/webp';
    cachedImages.set(url, `data:${mime};base64,` + bytes.toString('base64'));
  }
  return cachedImages.get(url);
}

export function sceneryArt(scenery, index, story) {
  if (scenery === 'reef') {
    return {
      background: asset('reef', `scene-${index}`),
      platform: asset('reef', index === 0 ? 'shell' : 'ledge-near'),
      bridgeArt: asset('reef', 'ledge-near'),
      alternateBridgeArt: asset('reef', 'ledge-far'),
    };
  }
  const ledge = asset(scenery, 'ledge');
  return {
    background: index === 2 ? storybookFinaleBackground(asset(scenery, 'terrain'), story) : asset(scenery, 'terrain'),
    platform: ledge,
    bridgeArt: ledge,
    ...(index === 1 && { artMirror: true }),
  };
}

export function reefItem(scenery, name) {
  if (scenery !== 'reef') return undefined;
  if (/жемчуж|перламутр/iu.test(name)) return asset('reef', 'pearl');
  if (/греб[её]н|гребн/iu.test(name)) return asset('reef', 'comb');
}

export function reefTarget(scenery, name) {
  if (scenery !== 'reef') return undefined;
  if (/ворот|арк/iu.test(name)) return {closed:asset('reef','gate-closed'),open:asset('reef','gate-open')};
  if (/паз|камень|пьедестал/iu.test(name)) {
    const pedestal = asset('reef','pedestal');
    return {closed:pedestal,open:pedestal};
  }
}

export function reefBeacon(scenery, objective) {
  return scenery === 'reef' && /маяк/iu.test(objective) ? asset('reef','lighthouse') : undefined;
}

export function storybookHero({name, shape, accent}, svg, heroAsset) {
  const octopus = shape === 'octopus';
  const portrait = heroAsset==='raccoon' ? '/director3d/mint--cartoon-raccoon.png' : asset('hero', octopus ? 'octopus-0' : shape);
  const raster = embeddedArt(portrait);
  const image = (url, width=100, height=100) => `<image href="${url}" width="${width}" height="${height}"/>`;
  const poses = octopus
    ? [0,1,2,3].map(i => image(embeddedArt(asset('hero', `octopus-${i}`))))
    : [
      '<use href="#portrait"/>',
      '<use href="#portrait" transform="rotate(-3 50 96) translate(2 -1)"/>',
      '<use href="#portrait" transform="rotate(3 50 96) translate(-2 -2)"/>',
      '<use href="#portrait" transform="translate(1 1) rotate(-6 50 96)"/>',
    ];
  const definitions = octopus ? '' : `<defs><g id="portrait">${image(raster)}</g></defs>`;
  const sheet = poses.map((pose,i) => `<g transform="translate(${i%2*100} ${Math.floor(i/2)*100})">${pose}</g>`).join('');
  return {
    name, portrait, walkSheet:svg(definitions+sheet,200),
    crouchPose:storybookCrouchArt(portrait),
    happyPose:svg(image(raster)+`<path d="M77 21L80 12L83 21L92 24L83 27L80 36L77 27L68 24Z" fill="${accent}" stroke="#fff0c8" stroke-width="1"/>`),
  };
}
