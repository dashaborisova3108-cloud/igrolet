import {targetMs} from './pacing.mjs';
import {createHash} from "node:crypto";
import Ajv from 'ajv';
import {generateRoom,solve,stepMs,modes} from '../../shared/studio.ts';
import {object} from '../codex/plan.mjs';
export const model="gpt-6.3-astra";
export const floors=['aerial_grass_rock','rocky_terrain_02','brown_mud_03','snow_02','sand_01','cobblestone_floor_01'];
export const models=['Fox','ToyCar','BarramundiFish','Lantern','WaterBottle','Avocado'];
const str={type:'string',minLength:3,maxLength:85,pattern:'^[^<>\\n]+$'};
const chapter=object({title:str,goal:str,floor:{type:'string',enum:floors},relic:{type:'string',enum:models},
  rules:{type:'array',items:{type:'string',enum:modes},minItems:2,maxItems:6},
  size:{type:'integer',minimum:5,maximum:9},density:{type:'integer',minimum:8,maximum:55}});
export const schema=object({title:str,hero:{type:'string',enum:['Fox','ToyCar','BarramundiFish','first-person']},dimension:{type:'string',enum:['3d','2d']},style:{type:'string',enum:['realistic','illustrated']},ending:str,
 chapters:{type:'array',items:chapter,minItems:10,maxItems:18}});
const valid=new Ajv().compile(schema);
export function compile(design,idea=''){
  if(!valid(design))throw Error('schema '+valid.errors[0].instancePath);
  const two=/(?:^|[^а-яa-z0-9])(?:2[ -]?[dд]|двумерн|плоская игра|вид сбоку|платформер)/iu.test(idea);
  const three=/3[ -]?[dд]|тр[её]хмерн/iu.test(idea);
  design.dimension=!three&&(two||(/сайд[ -]?скролл|плоско[ейм]|match.?3|три в ряд|пазл|настольн/iu.test(idea)&&design.dimension==='2d'))?'2d':'3d';
  if(!/мульт|рисован|пиксель|иллюстра|аниме|комикс|стилиз|акварел|cartoon|low.poly/iu.test(idea))design.style='realistic';
  for(const ch of design.chapters){
    const sentence=ch.goal.match(/^[^.!?]+[.!?]/u);
    if(sentence)ch.goal=sentence[0];
    else if(/(?:\s[а-яa-z]{1,2}|[:,])$/iu.test(ch.goal))ch.goal=ch.title;
  }
  const id=createHash('sha256').update("studio-2:"+JSON.stringify(design)).digest('hex');
  if(new Set(design.chapters.map(c=>c.title.trim().toLowerCase())).size!==design.chapters.length ||
    new Set(design.chapters.flatMap(c=>c.rules)).size<4)throw Error('Недостаточно разнообразия');
  const rooms=[];
  let minimumMs=0;
  for(const [chapter,c] of design.chapters.entries()){
    for(const rule of c.rules){
      let solved=false;
      for(let attempt=0;attempt<12;attempt++){
        const seed=parseInt(id.slice(0,8),16)+rooms.length*101+attempt;
        const room=generateRoom(c,chapter,rule,seed);
        try{
          const path=solve(room);
          minimumMs+=path.length*stepMs;
          rooms.push(room);solved=true;break;
        }catch{}
      }
      if(!solved)throw Error('Не удалось построить проходимую карту');
    }
  }
  if(minimumMs<targetMs)throw Error('Кратчайший путь '+Math.floor(minimumMs/1000)+' с. Переработай главы и задачи до '+targetMs/1000+' с.');
  return {design,id,model,rooms,minimumMs,status:'needs_playtest'};
}
