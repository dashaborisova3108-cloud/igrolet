export const worlds = ['forest','garden','space','sea','city','ice','desert','mountains'] as const;
export const actions = ['search','collect','deliver','activate','visit','align','time'] as const;
export const terrains = ['plains','rolling_hills','mountain_ridge','river_valley','coastal_cliffs','canyon','island_chain','city_rooftops','dense_forest','cave'] as const;
export const landmarks = ['tower','bridge','waterfall','cave_entrance','giant_tree','ruins','floating_island','lighthouse','windmill','observatory','village','shipwreck','crystal_cavern','watermill','camp'] as const;
export type DirectorWorld = typeof worlds[number];
export type DirectorAction = typeof actions[number];
export type DirectorTerrain = typeof terrains[number];
export type DirectorLandmark = typeof landmarks[number];
export type DirectorPlan = {
  format: 'director-v1' | 'director-flat-v1' | 'director-v2' | 'director-flat-v2';
  genre?: GameGenre;
  heroAsset?: CharacterId;
  textureId?: TextureId;
  title: string;
  goal: string;
  hero: { name: string; shape: 'cat'|'fox'|'bear'|'rabbit'|'raccoon'|'robot'|'owl'|'panda'|'child'|'frog'|'dragon'|'octopus'; fur: string; accent: string };
  world: DirectorWorld;
  scenes?: {terrain:DirectorTerrain; landmark:DirectorLandmark}[];
  chapters: { title: string; tasks: { kind: DirectorAction; name: string; hint: string }[] }[];
  win: string;
};

// Each chapter uses a reachable waypoint route. Coordinates are engine-owned.
export function directorSeed(plan: Pick<DirectorPlan,'title'|'world'>) {
  let seed=2166136261;
  for(const ch of plan.world+plan.title) seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
  return seed;
}
export function waypoint(index: number, plan?: Pick<DirectorPlan,'title'|'world'>, chapter=0) {
  const layouts = [
    [[-12,-8],[11,-9],[-8,9],[12,7]],
    [[10,8],[-11,4],[-8,-10],[10,-8]],
    [[-10,7],[-13,-7],[2,-10],[12,1]],
    [[8,-6],[-11,-8],[0,6],[12,-2]]
  ];
  const seed=plan?(directorSeed(plan)+chapter*5)>>>0:0;
  const [x,z]=layouts[seed%layouts.length][index];
  return { x: x*((seed&4)?-1:1), z };
}
export function directorWaypoint(index:number,plan:DirectorPlan,chapter=0) {
  const terrain=plan.scenes?.[chapter]?.terrain;
  const routes:Partial<Record<DirectorTerrain,readonly [number,number][]>>={
    mountain_ridge:[[0,10],[-5,4],[5,-3],[0,-12]],
    river_valley:[[0,10],[-8,4],[8,-3],[0,-12]],
    coastal_cliffs:[[-8,10],[-10,3],[6,-4],[10,-12]],
    canyon:[[0,10],[6,4],[-6,-3],[0,-12]],
    island_chain:[[0,10],[-2,5],[0,0],[2,-5]],
    city_rooftops:[[-7,10],[7,4],[-7,-3],[7,-12]],
    rolling_hills:[[-7,10],[7,4],[-7,-3],[7,-12]],
    dense_forest:[[0,10],[-9,4],[8,-3],[0,-12]],
    cave:[[0,10],[7,4],[-7,-3],[0,-12]],
    plains:[[0,10],[8,4],[-8,-3],[0,-12]]
  };
  if(terrain) {const [x,z]=routes[terrain]![index];return {x,z};}
  const story=[plan.title,plan.goal,...plan.chapters.flatMap(c=>[c.title,...c.tasks.flatMap(t=>[t.name,t.hint])])].join(' ');
  if(/вокзал|перрон|станци[яи]|поезд|железн.{0,10}дорог|час(?:ы|ов|ам|ах)/iu.test(story)) {
    const routes=[
      [[0,10],[4,4],[-4,-3],[0,-11]],
      [[0,10],[-4,5],[4,-2],[0,-11]],
      [[-4,10],[4,4],[-4,-3],[0,-11]]
    ];
    return {x:routes[(directorSeed(plan)+chapter)%routes.length][index][0],z:routes[(directorSeed(plan)+chapter)%routes.length][index][1]};
  }
  if(/гонк|машин|ехать|скорост|заезд/iu.test(story)) {
    const route=[[0,8],[-7,1],[7,-6],[0,-13]][index];
    return {x:route[0]+(chapter%2?2:-2),z:route[1]};
  }
  if(/бабоч|пыльц|цвет|собира.{0,12}(?:ягод|фрукт|урожа)/iu.test(story)) {
    const routes=[[[9,7],[-9,2],[8,-5],[-7,-12]],[[-8,7],[9,1],[-8,-5],[7,-12]],[[0,8],[10,0],[-10,-2],[0,-12]]];
    const route=routes[(directorSeed(plan)+chapter)%routes.length][index];
    return {x:route[0],z:route[1]};
  }
  if(/платформ|паркур|прыг|перепрыг|карабк/iu.test(story)) {
    const route=[[-9,8],[9,3],[-8,-5],[8,-12]][index];
    return {x:route[0]+(chapter%2?1.5:-1.5),z:route[1]};
  }
  return waypoint(index,plan,chapter);
}
export function validDirector(value: unknown): value is DirectorPlan {
  if (!value || typeof value !== 'object') return false;
  const p = value as DirectorPlan;
  const str = (v: unknown, n: number) => typeof v === 'string' && !!v.trim() && v.length <= n &&
    !/[<>\u0000-\u001f]|https?:|www\.|t\.me\/|@|казино|порно|наркот|убий|суицид/iu.test(v);
  if (['director-v2','director-flat-v2'].includes(p.format) &&
      (!p.genre || !genres.includes(p.genre) || !validAssetSelection(p.heroAsset,p.textureId))) return false;
  if(p.scenes!==undefined && (!Array.isArray(p.scenes)||p.scenes.length!==3||p.scenes.some(s=>
    !s||!terrains.includes(s.terrain)||!landmarks.includes(s.landmark)))) return false;
  if (!['director-v1','director-flat-v1','director-v2','director-flat-v2'].includes(p.format) || !str(p.title,60) || !str(p.goal,120) || !str(p.win,120) ||
      !worlds.includes(p.world) || !p.hero || !str(p.hero.name,30) ||
      !['cat','fox','bear','rabbit','raccoon','robot','owl','panda','child','frog','dragon','octopus'].includes(p.hero.shape) ||
      !/^#[0-9a-f]{6}$/i.test(p.hero.fur) || !/^#[0-9a-f]{6}$/i.test(p.hero.accent) ||
      !Array.isArray(p.chapters) || p.chapters.length !== 3) return false;
  return p.chapters.every(c => {
    if (!c || !str(c.title,60) || !Array.isArray(c.tasks) || c.tasks.length !== 4) return false;
    let carrying = false;
    for (const t of c.tasks) {
      if (!t || !actions.includes(t.kind) || !str(t.name,40) || !str(t.hint,100)) return false;
      if (t.kind === 'collect') { if (carrying) return false; carrying = true; }
      if (t.kind === 'deliver') { if (!carrying) return false; carrying = false; }
    }
    return !carrying;
  });
}
import { genres, validAssetSelection, type GameGenre, type CharacterId, type TextureId } from './asset-library.ts';
