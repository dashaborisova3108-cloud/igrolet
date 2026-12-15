export const stepMs = 380;
export const modes = ['survey','relay','order','choice','lights','pairs'] as const;
export type Rule = (typeof modes)[number];
export type Chapter = {title:string; goal:string; floor:string; relic:string; rules:Rule[]; size:number; density:number};
export type Design = {title:string; hero:string; dimension:'2d'|'3d'; style:'realistic'|'illustrated'; ending:string; chapters:Chapter[]};
export type Room = {width:number; cells:string; start:number; exit:number; points:number[]; rule:Rule; chapter:number};
export type State = {at:number; mask:number; cargo:number};
export type Campaign = {id:string; design:Design; rooms:Room[]; minimumMs:number; model:string; status:'needs_playtest'};
export const begin=(room:Room):State=>({at:room.start,mask:0,cargo:0});
export const bits=(m:number)=>m.toString(2).split('1').length-1;
export const need=(r:Room)=>r.points.length-Number(r.rule==='choice');
export const ready=(r:Room,s:State)=>bits(s.mask)>=need(r)&&!s.cargo;
export const won=(r:Room,s:State)=>ready(r,s)&&s.at===r.exit;
export function move(r:Room,s:State,d:number):State {
  const at=s.at+d;
  if(![1,-1,r.width,-r.width].includes(d)||r.cells[at]!=='.')return s;
  let {mask,cargo}=s;
  const i=r.points.indexOf(at);
  if(r.rule==='relay'&&at===r.exit&&cargo){mask|=cargo;cargo=0}
  if(i>=0){
    const bit=1<<i;
    if(r.rule==='lights')mask^=bit;
    else if(r.rule==='relay'){if(!cargo&&!(mask&bit))cargo=bit}
    else if(r.rule==='order'){if(i===bits(mask))mask|=bit}
    else if(r.rule==='pairs'){if(i%2===0||(mask&(bit>>1)))mask|=bit}
    else mask|=bit;
  }
  return {at,mask,cargo};
}
// Breadth-first search over gameplay states, including carried objects and switches.
export function solve(r:Room,initial=begin(r)){
  const key=(s:State)=>(s.at*64+s.mask)*64+s.cargo;
  const queue=[initial],parent=[-1],seen=new Set([key(initial)]);
  for(let i=0;i<queue.length;i++){
    const s=queue[i];
    if(won(r,s)){
      const path:number[]=[];
      for(let j=i;j>0;j=parent[j])path.push(queue[j].at-queue[parent[j]].at);
      return path.reverse();
    }
    for(const d of [1,-1,r.width,-r.width]){
      const next=move(r,s,d),k=key(next);
      if(!seen.has(k)){seen.add(k);queue.push(next);parent.push(i)}
    }
  }
  throw Error("Нет пути к финалу");
}
export function generateRoom(c:Chapter,chapter:number,rule:Rule,seed:number):Room{
  let n=seed>>>0;
  const random=(max:number)=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return Math.floor(n/4294967296*max)};
  const width=c.size*2+1, cells=Array(width*width).fill('#'),start=width+1;
  const stack=[start],open=[start];
  cells[start]='.';
  while(stack.length){
    const p=stack[stack.length-1];
    const ds=[1,-1,width,-width].filter(d=>cells[p+2*d]==='#'&&p+2*d>width&&p+2*d<cells.length-width&&Math.abs((p+2*d)%width-p%width)<=2);
    if(!ds.length){stack.pop();continue}
    const d=ds[random(ds.length)];
    cells[p+d]=cells[p+2*d]='.';open.push(p+2*d);stack.push(p+2*d);
  }
  for(let i=width+1;i<cells.length-width;i++){
    if(i%width===0||i%width===width-1||cells[i]!== '#')continue;
    if(((cells[i-1]==='.'&&cells[i+1]==='.')||(cells[i-width]==='.'&&cells[i+width]==='.'))&&random(100)<c.density)cells[i]='.';
  }
  // Chambers allow shortcuts. Straight galleries connect distant areas.
  if(rule==='choice'||rule==='survey'){
    for(let i=0;i<Math.ceil(c.size/2);i++){
      const anchor=open[random(open.length)];
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const p=anchor+y*width+x;
        if(p>width&&p<cells.length-width&&p%width>0&&p%width<width-1)cells[p]='.';
      }
    }
  }else if(rule==='pairs'){
    const mid=2*Math.floor(c.size/2)+1;
    for(let i=1;i<width-1;i++){cells[mid*width+i]='.';cells[i*width+mid]='.'}
  }
  const exit=width*width-width-2;
  const choices=open.filter(x=>x!==start&&x!==exit);
  const points=Array.from({length:rule==='pairs'?6:4},()=>choices.splice(random(choices.length),1)[0]);
  return {width,cells:cells.join(''),start,exit,points,rule,chapter};
}
