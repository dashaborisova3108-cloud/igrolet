export const yodaRouteTheme = 'yoda-route';
export const terrains = ['rock', 'ice', 'sand', 'metal', 'forest'] as const;
export type Terrain = typeof terrains[number];

export type SpacePhoto = {
  image: string;
  source: string;
  author: string;
  title: string;
  license: string;
};

type SpaceRouteBase = {
  kind: 'yoda-route';
  title: string;
  goal: string;
  destination: string;
  terrain?: Terrain;
};

export type SpaceRoute = SpaceRouteBase & (
  { artMode?: undefined; orbit: SpacePhoto; landing: SpacePhoto } |
  { artMode: 'illustrated'; orbit?: undefined; landing?: undefined }
);

export function routeTerrain(route?: Pick<SpaceRoute, 'destination' | 'terrain'>): Terrain {
  if (route?.terrain) return route.terrain;
  const destination = route?.destination ?? '';
  if (/л[её]д|ледн|энцелад|европ[аыеу]|ледян/i.test(destination)) return 'ice';
  if (/станци|корабл|ангар|порт|завод/i.test(destination)) return 'metal';
  if (/дюн|песк|песчан|пустын/i.test(destination)) return 'sand';
  if (/лес|джунгл|заросл/i.test(destination)) return 'forest';
  return 'rock';
}

export function routeGaps(terrain: Terrain, destination = 'Лунная долина'): readonly (readonly [number, number])[] {
  // The lunar panorama already contains two painted recesses at these exact spans.
  if (terrain === 'rock') return [[280, 367], [561, 665]];
  const shift = [...destination].reduce((sum, char) => sum + char.codePointAt(0)!, 0) % 25 - 12;
  const spans: Record<Exclude<Terrain, 'rock'>, readonly (readonly [number, number])[]> = {
    ice: [[320, 392], [601, 690]],
    sand: [[281, 386], [505, 587]],
    metal: [[268, 361], [572, 650]],
    forest: [[311, 399], [523, 616]],
  };
  return spans[terrain].map(([start, end]) => [start + shift, end + shift] as const);
}

export function isSpacePhoto(value: unknown): value is SpacePhoto {
  if (!value || typeof value !== 'object') return false;
  const photo = value as Record<keyof SpacePhoto, unknown>;
  return typeof photo.image === 'string' && photo.image.length <= 112_024 &&
    /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo.image) &&
    typeof photo.source === 'string' && /^https:\/\/commons\.wikimedia\.org\/\?curid=\d+$/.test(photo.source) &&
    typeof photo.license === 'string' &&
    /^https:\/\/creativecommons\.org\/(?:licenses\/by\/(?:2\.0|2\.5|3\.0|4\.0)|publicdomain\/(?:zero|mark)\/1\.0)\/$/.test(photo.license) &&
    typeof photo.title === 'string' && photo.title.length > 0 && photo.title.length <= 220 &&
    typeof photo.author === 'string' && photo.author.length > 0 && photo.author.length <= 240;
}

export function isSpaceRoute(value: unknown): value is SpaceRoute {
  if (!value || typeof value !== 'object') return false;
  const route = value as Record<keyof SpaceRoute, unknown>;
  return route.kind === 'yoda-route' && typeof route.title === 'string' && route.title.startsWith('Йода') &&
    typeof route.goal === 'string' && route.goal.length <= 140 && typeof route.destination === 'string' &&
    route.destination.length > 0 && route.destination.length <= 52 &&
    (route.terrain === undefined || terrains.includes(route.terrain as Terrain)) &&
    (route.artMode === 'illustrated' ? route.orbit === undefined && route.landing === undefined :
      route.artMode === undefined && isSpacePhoto(route.orbit) && isSpacePhoto(route.landing) &&
      route.orbit.source !== route.landing.source && route.orbit.image !== route.landing.image);
}
