import type {Frame} from '../../shared/director';
export function linkFrameObjects(now:Frame,previous:Frame):(Frame['objects'][number]|undefined)[];
export function turnBetween(a:number,b:number,t:number):number;
export function cameraClearance(frame:Frame,hero:string|undefined,priority:Set<string>):number;
