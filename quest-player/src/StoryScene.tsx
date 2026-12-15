import {useEffect,useRef,useState} from 'react';
import type {StoryStep} from '../../shared/table-game';

export function StoryScene({play,seed,onDone}:{play:StoryStep;seed:number;onDone:()=>void}){
  const {move,item,destination,count,options}=play;
  const [picked,setPicked]=useState<number[]>([]);
  const [message,setMessage]=useState('');
  const [held,hold]=useState('');
  const [beat,tick]=useState(0);
  const [heat,setHeat]=useState(0);
  const target=useRef<HTMLButtonElement>(null);
  const [drag,setDrag]=useState<{x:number;y:number;icon:string}|null>(null);
  const [pieces]=useState(()=>{
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const pool=options.filter(v=>v!==item);
    const icons=move==='find'?Array.from({length:20},(_,i)=>i<count?item:pool[Math.floor(random()*pool.length)]||'✨'):
      move==='apply'?[item,...pool]:[...options];
    for(let i=icons.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[icons[i],icons[j]]=[icons[j],icons[i]];}
    const code=Array.from({length:Math.max(3,count)},()=>Math.floor(random()*3));
    return {icons,code};
  });
  const echo=move==='echo',showing=echo&&beat<pieces.code.length*2;
  useEffect(()=>{
    if(!showing)return;
    const id=setTimeout(()=>tick(t=>t+1),beat%2?220:750);
    return ()=>clearTimeout(id);
  },[beat,showing]);
  const timing=move==='timing';
  useEffect(()=>{
    if(!timing)return;
    const id=setInterval(()=>setHeat(t=>(t+1)%200),18);
    return ()=>clearInterval(id);
  },[timing]);
  const pos=100-Math.abs(100-heat),center=21+((seed%59+picked.length*31)%59);
  function accept(i:number,total:number){
    setMessage('');
    if(picked.length+1>=total)onDone();else setPicked([...picked,i]);
  }
  function apply(icon:string){
    if(icon===item)onDone();
    else setMessage(icon?'Попробуй другой предмет':'Сначала выбери предмет');
  }
  function choose(i:number){
    const value=pieces.icons[i];
    if(move==='apply'){hold(value);setMessage('Теперь нажми на '+destination);return;}
    if(move==='find'){
      if(value===item)accept(i,count);else setMessage('Ищи '+item);
      return;
    }
    const ok=echo?pieces.code[picked.length]===i:value===options[picked.length];
    if(ok)accept(i,echo?pieces.code.length:options.length);
    else {setMessage('Попробуй ещё раз');setPicked([]);tick(0);}
  }
  return <section className="story-scene">
    {move==='find'?<p>Найди {item} · {picked.length} / {count}</p>:
     timing?<><strong>{destination}</strong><p>Поймай момент · {picked.length} / {count}</p>
       <div className="signal-strip"><b style={{left:center+'%'}}/><i style={{left:pos+'%'}}>{item}</i></div>
       <button className="table-primary" onClick={()=>Math.abs(pos-center)<=11?accept(0,count):setMessage('Попади в золотую область')}>Сейчас!</button></>:
     echo?<p>{showing?'Запомни вспышки':'Повтори по памяти'} · {picked.length}/{pieces.code.length}</p>:
     move==='sequence'?<><strong>{destination}</strong><p>{options.map((icon,i)=><span key={i} style={{opacity:i<picked.length?0.35:1}}>{icon} </span>)}</p></>:
     <><button className="story-socket" ref={target} onClick={()=>apply(held)}>{destination}</button><p>Перенеси предмет или выбери его нажатием</p></>}
    {!timing&&<div className={'story-pieces '+move}>{pieces.icons.map((icon,i)=><button key={i}
      disabled={showing||(move==='find'&&picked.includes(i))}
      className={showing&&beat%2===0&&pieces.code[beat/2]===i?'flash':''}
      aria-pressed={held===icon}
      onPointerDown={e=>{if(move==='apply'){e.currentTarget.setPointerCapture(e.pointerId);hold(icon);}}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setDrag({x:e.clientX,y:e.clientY,icon});}}
      onPointerCancel={()=>setDrag(null)}
      onPointerUp={e=>{setDrag(null);if(move==='apply'&&target.current?.contains(document.elementFromPoint(e.clientX,e.clientY)))apply(icon);}}
      onClick={()=>choose(i)}>{icon}</button>)}</div>}
    {echo&&<button onClick={()=>{tick(0);setPicked([]);}}>Ещё раз</button>}
    {drag&&<span className="story-drag" style={{left:drag.x,top:drag.y}}>{drag.icon}</span>}
    <p role="status">{message}</p>
  </section>;
}
