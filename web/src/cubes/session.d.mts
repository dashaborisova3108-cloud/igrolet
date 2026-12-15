export type CubeSelection = {hero:string; place:string; goal:string};
export type CubeGame = "fox" | "robot" | "sea";
export type CubeSession = {version:1; game:CubeGame; seed:number};
export const cubeTrials:readonly Readonly<CubeSelection & {id:CubeGame;title:string}>[];
export function cubeGameFor(selection:CubeSelection): {id:CubeGame; title:string} | null;
export function newCubeSession(game:CubeGame, previous?:CubeSession | null, draw?:()=>number):CubeSession;
export function readCubeSession(storage?:Storage):CubeSession | null;
export function saveCubeSession(session:CubeSession, storage?:Storage):boolean;
