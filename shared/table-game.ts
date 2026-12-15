import {worlds, type DirectorWorld} from './director.ts';

import {crosswordLayout} from './crossword.ts';
export const tableKinds=['stack','match3','words','crossword','catch','circuit','courier','race','recipe'] as const;
export const storyMoves=['find','apply','sequence','echo','timing','catch','courier','circuit','race','stack','match3'] as const;
export type StoryStep={move:typeof storyMoves[number];item:string;destination:string;options:string[];result:string;count:number};
export type TableKind=typeof tableKinds[number];
export type TablePlan={
  format:'table-v1'; kind:TableKind|'story'; title:string; goal:string; world:DirectorWorld;
  rounds:{title:string; hint:string; word?:string;play?:StoryStep}[];
  seed?:number;
  actorIcon?:string; targetIcon?:string; targetName?:string;
};
export function tableKind(idea:string):TableKind|null {
  if(/кроссворд|сканворд|пересекающ.{0,12}слов/iu.test(idea))return 'crossword';
  if(/ловит|ловить|пойма|поймать|ловлю|догоня/iu.test(idea) ||
    (/(?:собра|собир|собер|пойма|лов)\S*/iu.test(idea) && /булоч|пирож|печень|конфет|бабоч|светляч|мяч|шарик|рыб|падающ.{0,8}(?:фрукт|яблок|зв[её]зд)/iu.test(idea)))return 'catch';
  if(/(?:меня|менив|меняй|менять|перестав).{0,55}(?:лини|ряд)|(?:лини|ряд).{0,55}соседн/iu.test(idea))return 'match3';
  if(/букв/iu.test(idea))return 'words';
  if(/пирамидк|стопоч|stacking|(?:собра|собир|постро|слож|стро|став).{0,24}(?:пирамид|башн|стопк)|(?:пирамид|башн).{0,24}(?:собра|стро|слож|став)|^\s*(?:пирамида|башня)\s*$/iu.test(idea))return 'stack';
  if(/три\s*[-– ]\s*в\s*[-– ]\s*ряд|3\s*в\s*ряд|match.?3|матч.?3/iu.test(idea))return 'match3';
  if(/кроссворд|вордл|wordle|анаграм|словесн|(?:собра|собир|собер|состав|угад)\S*\s+слов|(?<!\p{L})слов(?:а|о)(?!\p{L})|из\s+букв/iu.test(idea))return 'words';
  if(/гонк|гоня[еют]|заезд|за рул[её]м|обгон|ездить на|управля[а-яё]* машин/iu.test(idea))return 'race';
  if(/готови[тм].{0,16}(?:ед|ужин|обед|завтрак|торт|пирог|булоч|пряник|пицц|суп|печень|блин|салат)|приготов|испеч|испеки|печ[её]т|выпек|замес|сварить/iu.test(idea))return 'recipe';
  if(/(?:достав|разнес|перенос|разнос|курьер|собира.{0,15}письм|лабиринт)/iu.test(idea))return 'courier';
  if(/(?:чинит|почин|восстан|настро|настраив|подключ|зажеч|верну.{0,6}свет).{0,35}(?:маяк|свет|провод|энерг|станци|электр|полив|фонар|цепь)/iu.test(idea))return 'circuit';
  return null;
}
export function validTablePlan(v:unknown):v is TablePlan {
  if(!v || typeof v!=='object')return false;
  const p=v as TablePlan;
  const safe=(s:unknown,n:number)=>typeof s==='string' && !!s.trim() && s.length<=n &&
    !/[<>\u0000-\u001f]|https?:|www\.|@|казино|порно|наркот|убий|суицид/iu.test(s);
  if(p.seed!==undefined && (!Number.isSafeInteger(p.seed)||p.seed<0||p.seed>4294967295))return false;
  if(p.kind==='story'){
    const icon=(s:unknown)=>safe(s,12)&&/\p{Extended_Pictographic}/u.test(String(s));
    return p.format==='table-v1' && worlds.includes(p.world) && safe(p.title,60) && safe(p.goal,120) &&
      icon(p.actorIcon) && Array.isArray(p.rounds) && p.rounds.length>=2 && p.rounds.length<=5 &&
      p.rounds.every(r=>{
        const a=r?.play;
        return !!a && safe(r.title,50)&&safe(r.hint,100)&&storyMoves.includes(a.move)&&icon(a.item)&&icon(a.destination)&&
          Array.isArray(a.options)&&a.options.length===3&&a.options.every(icon)&&safe(a.result,100)&&
          Number.isInteger(a.count)&&a.count>=1&&a.count<=6;
      });
  }
  return p.format==='table-v1' && tableKinds.includes(p.kind) && worlds.includes(p.world) &&
    safe(p.title,60) && safe(p.goal,120) && Array.isArray(p.rounds) && p.rounds.length===3 &&
    p.rounds.every(r=>r && safe(r.title,50) && safe(r.hint,100) &&
      (['words','crossword'].includes(p.kind) ? typeof r.word==='string' && /^[А-ЯЁ]{3,8}$/u.test(r.word) : r.word===undefined)) &&
    (p.kind!=='crossword' || !!crosswordLayout(p.rounds.map(r=>r.word!))) &&
    [p.actorIcon,p.targetIcon].every(icon=>icon===undefined || safe(icon,12));
}
export function tableFallback(kind:TableKind,world:DirectorWorld):TablePlan {
  const words:Record<DirectorWorld,string[]>={forest:['ЛЕС','ЛИСТ','СОВА'],garden:['САД','ПЧЕЛА','ЦВЕТОК'],
    space:['МАРС','ЛУНА','ЗВЕЗДА'],sea:['МОРЕ','РИФ','МАЯК'],city:['ГОРОД','МОСТ','ПОЕЗД'],
    ice:['ЛЁД','СНЕГ','ЗИМА'],desert:['ДЮНА','ПЕСОК','ОАЗИС'],mountains:['ГОРА','СКАЛА','ВЕРШИНА']};
  const labels={
    circuit:['Искра','Поворачивай плитки, пока вся сеть не засветится'],
    courier:['Курьер','Забери все посылки и доставь их к флагу'],
    race:['Скоростная трасса','Объезжай препятствия и доберись до финиша'],
    recipe:['Мастерская вкуса','Выбери продукты, перемешай и поймай момент готовности'],
    stack:['Башня из блоков','Поставь каждый блок ровно на предыдущий'],
    match3:['Три в ряд','Меняй соседние фишки и собирай линии из трёх'],
    crossword:['Кроссворд','Заполни все пересекающиеся слова по подсказкам'],
    catch:['Погоня','Поймай движущиеся цели'],words:['Словесные мозаики','Собирай слова из перемешанных букв']};
  if(kind==='crossword')return {format:'table-v1',kind,world,title:'Лесной кроссворд',goal:labels.crossword[1],
    rounds:[['СОСНА','Хвойное дерево с длинными иголками'],['СОВА','Ночная птица с большими глазами'],['ЛИСА','Рыжая лесная плутовка']].map(([word,hint])=>({title:'Лес',word,hint}))};
  return {format:'table-v1',kind,world,title:labels[kind][0],goal:labels[kind][1],
    rounds:words[world].map((word,i)=>({title:'Этап '+(i+1),hint:kind==='words'?'Первая буква — '+word[0]:labels[kind][1],
      ...(kind==='words'?{word}:{})}))};
}

export const gridSize=6;
export const tileKinds=5;
export type Layer={x:number;w:number};
export function placeLayer(base:Layer,moving:Layer):Layer|null {
  const left=Math.max(base.x-base.w/2,moving.x-moving.w/2);
  const right=Math.min(base.x+base.w/2,moving.x+moving.w/2);
  if(right-left<.06)return null;
  if(Math.abs(base.x-moving.x)<.025)return {...base};
  return {x:(left+right)/2,w:right-left};
}
export function findMatches(board:number[]):number[] {
  const hits=new Set<number>(),n=gridSize;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
    const i=r*n+c,v=board[i];if(v<0)continue;
    if(c+2<n && v===board[i+1] && v===board[i+2]){hits.add(i);hits.add(i+1);hits.add(i+2);}
    if(r+2<n && v===board[i+n] && v===board[i+2*n]){hits.add(i);hits.add(i+n);hits.add(i+2*n);}
  }
  return [...hits];
}
export function adjacent(a:number,b:number) {
  return Math.abs(Math.floor(a/gridSize)-Math.floor(b/gridSize))+Math.abs(a%gridSize-b%gridSize)===1;
}
export function swapTiles(board:number[],a:number,b:number) {
  const next=[...board];[next[a],next[b]]=[next[b],next[a]];return next;
}
export function hasMove(board:number[]) {
  return board.some((_,a)=>[a+1,a+gridSize].some(b=>b<board.length && adjacent(a,b) &&
    findMatches(swapTiles(board,a,b)).length>0));
}
export function randomBoard(random:()=>number=Math.random):number[] {
  for(let attempt=0;attempt<100;attempt++){
    const board:number[]=[];
    for(let i=0;i<gridSize**2;i++){
      const options=Array.from({length:tileKinds},(_,j)=>j).filter(v=>
        !(i%gridSize>=2 && board[i-1]===v && board[i-2]===v) &&
        !(i>=gridSize*2 && board[i-gridSize]===v && board[i-gridSize*2]===v));
      board.push(options[Math.min(options.length-1,Math.floor(random()*options.length))]);
    }
    if(hasMove(board))return board;
  }
  return [0,1,0,2,3,4,1,0,2,3,4,0,2,3,4,0,1,2,3,4,0,1,2,3,4,0,1,2,3,4,0,1,2,3,4,0];
}
export function refillBoard(board:number[],hits:number[],random:()=>number=Math.random) {
  const next=[...board];for(const i of hits)next[i]=-1;
  for(let c=0;c<gridSize;c++){
    const values=next.filter((v,i)=>i%gridSize===c && v>=0);
    for(let r=gridSize-1;r>=0;r--)next[r*gridSize+c]=values.length?values.pop()!:Math.floor(random()*tileKinds);
  }
  return next;
}
