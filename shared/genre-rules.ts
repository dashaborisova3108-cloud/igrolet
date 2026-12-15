import type { DirectorWorld } from './director.ts';
export type CombatState = {hp:number; enemy:number; potions:number; guarding:boolean};
export function combatTurn(state:CombatState, action:'attack'|'guard'|'heal'):CombatState {
  if(state.hp<=0 || state.enemy<=0) return state;
  const next={...state,guarding:action==='guard'};
  if(action==='attack') next.enemy=Math.max(0,next.enemy-30);
  if(action==='heal' && next.potions>0) {next.hp=Math.min(100,next.hp+35);next.potions--;}
  else if(action==='heal') return state;
  if(next.enemy>0) next.hp=Math.max(0,next.hp-(next.guarding?7:19));
  return next;
}
export const worldWords:Record<DirectorWorld,readonly string[]> = {
  forest:['ЛЕС','ЛИСТ','СОВА','ТРОПА'],garden:['ЦВЕТОК','САД','ПЧЕЛА','СЕМЯ'],
  space:['МАРС','ЗВЕЗДА','ОРБИТА','ЛУНА'],sea:['РИФ','МОРЕ','МАЯК','ВОЛНА'],
  city:['ГОРОД','МОСТ','ЧАСЫ','ПОЕЗД'],ice:['ЛЁД','СНЕГ','ЛЬДИНА','СЕВЕР'],
  desert:['ПЕСОК','ДЮНА','ОАЗИС','СКАЛА'],mountains:['ГОРА','ВЕРШИНА','СКАЛА','РЕКА']
};
export function wordFor(world:DirectorWorld, chapter:number, step:number) {
  const words=worldWords[world];return words[(chapter+step)%words.length];
}
export function scrambled(word:string) {
  const a=[...word];return [...a.slice(1),a[0]].reverse();
}
// A small voxel blueprint. Each material can be mined, crafted and placed.
export const blockTypes=['wood','stone','crystal'] as const;
export type BlockType=typeof blockTypes[number];
export function voxelBlueprint(seed:number):(BlockType|null)[] {
  const patterns=[
    [null,'crystal',null,'wood','stone','wood','stone','stone','stone'],
    ['crystal','wood','crystal','stone','wood','stone','stone','stone','stone'],
    [null,'wood',null,'crystal','stone','crystal','wood','stone','wood']
  ] as const;
  return [...patterns[seed%patterns.length]];
}
