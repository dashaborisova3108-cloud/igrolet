import {validTablePlan} from '../../shared/table-game.ts';
import {checkShape} from './blueprint.mjs';
import {assembleDirector} from './director.mjs';
import {flatFallback} from './flat-fallback.mjs';
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const str=maxLength=>({type:'string',minLength:1,maxLength});
const choice=values=>({type:'string',enum:[...values]});
export function tableSchema(kind,world) {
  const round=obj({title:str(50),hint:str(100),...(kind==='words'||kind==='crossword'?{word:{type:'string',pattern:'^[А-ЯЁ]{3,8}$'}}:{})});
  return obj({format:choice(['table-v1']),kind:choice([kind]),world:choice([world]),
    title:str(60),goal:str(120),rounds:{type:'array',minItems:3,maxItems:3,items:round}});
}
export function tablePrompt(job,kind,world,design) {
  const namedTarget=kind==='catch'&&/(булоч|пирож|печень|конфет|бабоч|светляч|мяч|шарик|рыб|яблок|фрукт|зв[её]зд)/iu.test(job.idea);
  return 'Создай оригинальную настольную мини-игру по идее ребёнка. Идея: '+JSON.stringify(job.idea)+
    '. Обязательное ТЗ от первого этапа: '+JSON.stringify(design??null)+
    '. Следуй описанным в ТЗ действиям, препятствиям и условиям победы; не подменяй механику другой игрой.'+
    '. Тип: '+kind+', мир: '+world+'. Верни JSON по схеме table-v1. Персонаж и бродилка не нужны. '+
    'stack — ставить движущиеся блоки в башню; match3 — менять соседние фишки и собирать линии из трёх; '+
    'words — собирать слова из перемешанных букв. crossword — три разных ответа на одну сетку: выбери горизонтальное слово, два других пересекают его на несоседних буквах. hint — определение ответа. '+
    'catch — управление героем и ловля именно движущегося объекта, который назвал ребёнок; цель 3, 4 и 5 попаданий по этапам. Не заменяй объект общими целями. '+
    'circuit — вращать плитки до соединения всей сети. courier — собрать предметы в лабиринте и дойти до флага. race — перестраиваться между тремя полосами и обходить препятствия до финиша. recipe — выбрать продукты по образцу, размешать и остановить нагрев в золотой зоне. '+ 
    'Сохрани конкретную цель. Не обещай других действий. Придумай новые названия и сюжет для варианта '+job.id+'. '+ 
    'Дай три коротких этапа с названиями и подсказками. '+
    (namedTarget?'Вся игра должна явно показывать и называть объект из идеи игрока; ловить нужно именно его. ':'')+
    (kind==='words'||kind==='crossword'?'Для word каждого этапа выбери отдельное подходящее русское слово из 3–8 букв заглавными буквами. ':'')+
    'В режиме words подсказка должна однозначно объяснять значение этого слова, не называя его. '+
    'Сохрани необычные детали идеи, без ссылок, контактов и опасного содержания.';
}
export function checkTable(plan,schema) {
  checkShape(plan,schema);
  if(!validTablePlan(plan)) throw Error('Invalid table game');
}
export function assembleTable(plan) {
  if(!validTablePlan(plan)) throw Error('Invalid table game');
  // The legacy envelope remains readable by older clients.
  const game=assembleDirector(flatFallback({idea:'Сад светлячков'}));
  delete game.director;
  game.title=plan.title;game.goal=plan.goal;game.tableGame=plan;
  return game;
}
