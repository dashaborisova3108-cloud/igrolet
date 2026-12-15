import {useEffect,useState} from 'react';
import type {TablePlan} from '../../shared/table-game';

type Props={plan:TablePlan;round:number;onDone:()=>void};
function generator(seed:number){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const turn=(v:number)=>((v<<1)&15)|(v>>3);
function neighbor(i:number,d:number,n:number){
  const j=i+[-n,1,n,-1][d];
  return j<0||j>=n*n||Math.abs(i%n-j%n)>1?-1:j;
}
// A spanning tree makes every delivery reachable and supplies a solved circuit.
function layout(n:number,seed:number,circuit:boolean,round:number,amount=round+2){
  const random=generator(seed),cells=Array<number>(n*n).fill(0),stack=[0],order=[0];
  while(stack.length){
    const i=stack[stack.length-1];
    const dirs=[0,1,2,3].filter(d=>cells[neighbor(i,d,n)]===0);
    if(!dirs.length){stack.pop();continue;}
    const d=dirs[Math.floor(random()*dirs.length)],j=neighbor(i,d,n);
    cells[i]|=1<<d;cells[j]|=1<<((d+2)%4);stack.push(j);order.push(j);
  }
  if(circuit){
    for(let i=1;i<cells.length;i++)for(let k=Math.floor(random()*4);k;k--)cells[i]=turn(cells[i]);
    while(power(cells,n).size===cells.length)cells[0]=turn(cells[0]);
  }
  const cargo=Array.from({length:amount},(_,i)=>order[Math.floor((i+1)*(order.length-1)/(amount+1))]);
  return {cells,cargo,pos:0,exit:order[order.length-1]};
}
function power(cells:number[],n:number){
  const lit=new Set([0]);
  for(const i of lit)for(let d=0;d<4;d++){
    const j=neighbor(i,d,n);
    if(j>=0&&(cells[i]&(1<<d))&&(cells[j]&(1<<((d+2)%4))))lit.add(j);
  }
  return lit;
}
function useArrows(move:(d:number)=>void){
  useEffect(()=>{
    function key(e:KeyboardEvent){
      const d=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','KeyW','KeyD','KeyS','KeyA'].indexOf(e.code);
      if(d<0||e.ctrlKey||e.altKey||e.metaKey)return;
      e.preventDefault();move(d%4);
    }
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  },[move]);
}
export function Network({plan,round,onDone}:Props){
  const play=plan.rounds[round]?.play;
  const destination=play?.destination??'🏁';
  const circuit=(play?.move??plan.kind)==='circuit',n=(circuit?3:5)+Math.min(round,2);
  const [board,set]=useState(()=>layout(n,(plan.seed??1)+round,circuit,round,play?.count));
  const {cells,pos,cargo,exit}=board,lit=power(cells,n);
  function move(d:number){
    if(circuit||!(cells[pos]&(1<<d)))return;
    const j=neighbor(pos,d,n);
    if(j===exit&&!cargo.length){onDone();return;}
    set({...board,pos:j,cargo:cargo.filter(x=>x!==j)});
  }
  useArrows(move);
  function choose(i:number){
    if(!circuit){const d=[0,1,2,3].find(d=>neighbor(pos,d,n)===i);if(d!==undefined)move(d);return;}
    const next=cells.slice();next[i]=turn(next[i]);
    set({...board,cells:next});
    if(power(next,n).size===cells.length)onDone();
  }
  return <><p>{circuit?'Поворачивай плитки · горят '+lit.size+' из '+cells.length:
    cargo.length?'Собери '+plan.targetIcon+' · осталось '+cargo.length:'Вези груз к '+destination}
    {!circuit&&<> · <span className="input-touch">Касайся соседних клеток</span><span className="input-desktop">WASD или стрелки</span></>}
    </p>
    <div className={'path-board '+(circuit?'wire':'maze')} style={{gridTemplateColumns:'repeat('+n+',1fr)'}}>
      {cells.map((v,i)=><button key={i} onClick={()=>choose(i)} aria-label={'Клетка '+(i+1)}
        className={circuit&&lit.has(i)?'powered':''}
        style={circuit?{}:{borderWidth:[1,2,4,8].map(bit=>v&bit?'0':'2px').join(' ')}}>
        {circuit?<svg viewBox="0 0 60 60">
          {[0,1,2,3].map(d=>v&(1<<d)?<path key={d} d="M30 30V0" transform={'rotate('+90*d+' 30 30)'} stroke="currentColor" strokeWidth="7"/>:null)}
          <circle cx="30" cy="30" r={i?7:13} fill="currentColor" stroke="#fff" strokeWidth="2"/>
        </svg>:pos===i?plan.actorIcon:cargo.includes(i)?plan.targetIcon:exit===i?destination:''}
      </button>)}
    </div>
    {!circuit&&<div className="action-pad">{[3,0,2,1].map(d=><button key={d} onClick={()=>move(d)}>{'↑→↓←'[d]}</button>)}</div>}</>;
}

export function Race({plan,round,onDone}:Props){
  const [lane,setLane]=useState(1),[tick,setTick]=useState(0),[hit,setHit]=useState(false);
  const [barriers]=useState(()=>{
    const rnd=generator((plan.seed??1)+round);
    return Array.from({length:10+round*4},()=>Math.floor(rnd()*3));
  });
  const row=Math.floor(tick/30),phase=tick%30;
  useArrows(d=>{if(d===1||d===3)setLane(l=>Math.max(0,Math.min(2,l+(d===1?1:-1))));});
  useEffect(()=>{
    if(hit)return;
    if(row>=barriers.length){onDone();return;}
    if(phase===25&&lane===barriers[row]){setHit(true);return;}
    const timer=setInterval(()=>{if(!document.hidden)setTick(t=>t+1);},48-round*7);
    return ()=>clearInterval(timer);
  },[tick,hit,lane,row,phase,barriers,round,onDone]);
  return <><p>Объезжай преграды · <span className="input-desktop">A/D или стрелки</span>
    <span className="input-touch">Коснись нужной полосы</span> · {row}/{barriers.length}</p>
    <div className="speedway">{[0,1,2].map(i=><button key={i} aria-label={'Полоса '+(i+1)} onClick={()=>setLane(i)}>
      {barriers[row]===i&&<span style={{top:phase*3.2+'%'}}>🚧</span>}</button>)}
      <b style={{left:(lane+.5)*100/3+'%'}}>{plan.actorIcon}</b>
      {hit&&<button className="table-primary retry-road" onClick={()=>{setTick(Math.max(0,row-2)*30);setHit(false);}}>К контрольной точке</button>}
    </div></>;
}

export function Kitchen({plan,round,onDone}:Props){
  const [step,set]=useState(0),[miss,warn]=useState(false),[heat,warm]=useState(0);
  const [items]=useState(()=>{
    const food=plan.targetIcon==='🍲'||plan.targetIcon==='🍕'?['🍅','🥕','🧅','🧀','🌽','🍄']:['🥚','🥛','🌾','🍯','🍓','🧈'];
    const rnd=generator((plan.seed??1)+round),order=food.slice();
    for(let i=5;i>0;i--){const j=Math.floor(rnd()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    return {food,order:order.slice(0,3+round)};
  });
  const count=items.order.length,cooking=step>=count+5;
  useEffect(()=>{
    if(!cooking)return;
    const timer=setInterval(()=>warm(t=>(t+1)%100),32-round*5);
    return ()=>clearInterval(timer);
  },[cooking,round]);
  return <div className="recipe-board"><strong>{plan.targetIcon}</strong>
    {step<count?<><p>Добавь по порядку</p>{items.order.map((v,i)=><b key={v} style={{opacity:i<step ? .28 : 1}}>{v}</b>)}
      <div>{items.food.map(v=><button key={v} onClick={()=>{const ok=v===items.order[step];warn(!ok);if(ok)set(step+1);}}>{v}</button>)}</div></>:
      !cooking?<button onClick={()=>set(step+1)}>🥣 Перемешать · {step-count}/5</button>:
      <><p>Сними с огня в золотой зоне</p><div className="heat-track"><i style={{left:heat+'%'}}/></div>
      <button onClick={()=>heat>=38&&heat<=62?onDone():warn(true)}>Снять с огня</button></>}
    {miss&&<p>Попробуй ещё раз</p>}</div>;
}
