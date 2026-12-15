export const cubeTrials = Object.freeze([
  Object.freeze({hero:"fox",place:"forest",goal:"key",id:"fox",title:"Ключ за ручьём"}),
  Object.freeze({hero:"robot",place:"space",goal:"star",id:"robot",title:"Звёздный луч"}),
  Object.freeze({hero:"octopus",place:"sea",goal:"flower",id:"sea",title:"Цветок на рифе"}),
]);
const storageKey = "igrolet.cube-playtest.v1";

export const cubeGameFor = ({hero, place, goal}) =>
  cubeTrials.find(t=>t.hero===hero && t.place===place && t.goal===goal) ?? null;
const known = new Set(cubeTrials.map(({id})=>id));
const isSeed = value => Number.isInteger(value) && value>=0 && value<=0xffffffff;
export function newCubeSession(game, previous, draw = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]) {
  const seed = draw();
  return {version:1,game,seed:previous?.game===game && previous.seed===seed ? (seed+1)>>>0 : seed};
}
export function readCubeSession(storage) {
  try {
    const value=JSON.parse((storage ?? globalThis.localStorage).getItem(storageKey) ?? "null");
    return value?.version===1 && known.has(value.game) && isSeed(value.seed)
      ? {version:1,game:value.game,seed:value.seed} : null;
  } catch { return null; }
}
export function saveCubeSession(session, storage) {
  try { (storage ?? globalThis.localStorage).setItem(storageKey,JSON.stringify(session)); return true; }
  catch { return false; }
}
