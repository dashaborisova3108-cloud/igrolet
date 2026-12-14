import {targetMs} from './pacing.mjs';
import Ajv from 'ajv';
import {createHash} from 'node:crypto';
import {object} from '../codex/plan.mjs';
import {model,floors} from './compiler.mjs';
import {jobs,track,maxSpeed,radius} from '../../shared/expedition.ts';
export const wantsTrip=idea=>!/2[ -]?[dд]|двумерн|вид сбоку|платформер/iu.test(idea)&&/робот|марсоход|машин|гонк|гонщ|ралли|авто|багги|экспедиц|поездк|вездеход|водител|ехать|вожден|rover|racing|driv(e|ing)/iu.test(idea);
const text={type:'string',minLength:3,maxLength:85,pattern:'^[^<>\\n]+$'};
const leg=object({title:text,goal:text,floor:{type:'string',enum:floors},relic:{type:'string',enum:['Robot','Lantern','WaterBottle']},
mission:{type:'string',enum:jobs},heading:{type:'integer',minimum:-180,maximum:180},turn:{type:'integer',minimum:15,maximum:80},distance:{type:'integer',minimum:260,maximum:400}});
export const tripSchema=object({title:text,ending:text,hero:{type:'string',enum:['Robot','ToyCar']},dimension:{type:'string',enum:['3d']},style:{type:'string',enum:['realistic','illustrated']},chapters:{type:'array',items:leg,minItems:6,maxItems:16}});
const valid=new Ajv().compile(tripSchema);
export function compileTrip(design,idea){
 if(!valid(design))throw Error('schema '+valid.errors[0].instancePath);
 if(!/мульт|рисован|пиксель|иллюстра|аниме|комикс|стилиз|акварел|cartoon|low.poly/iu.test(idea))design.style='realistic';
 if(new Set(design.chapters.map(c=>c.title.toLowerCase())).size!==design.chapters.length||new Set(design.chapters.map(c=>c.mission)).size<4)throw Error('У глав должны быть разные названия и минимум четыре вида заданий');
 const rooms=design.chapters.map(track);
 let distance=0;
 for(const markers of rooms){
   let x=0,z=0;
   for(const p of markers){
     distance+=Math.max(0,Math.hypot(p.x-x,p.z-z)-2*radius); x=p.x;z=p.z;
   }
 }
 const minimumMs=Math.floor(distance/maxSpeed*1000);
 if(minimumMs<targetMs)throw Error('Маршрут слишком короток');
 const id=createHash('sha256').update('trip-1:'+JSON.stringify(design)).digest('hex');
 return {id,kind:'expedition',design,rooms,minimumMs,model,status:'needs_playtest'};
}
