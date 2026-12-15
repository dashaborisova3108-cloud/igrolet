import {useEffect,useRef,useState,type PointerEvent} from "react";
import {iconCode,type Arcade,type Mission} from "../../shared/arcade";
import {advance,blockSlot,beginMotion,drift,lane,required,stir} from "../../shared/motion";
import "./arcade.css";

function Icon({value}:{value:string}) {
  const [failed,setFailed]=useState("");
  return failed===value ? <>{value}</> : <img alt={value} draggable={false} referrerPolicy="no-referrer"
    src={"https://cdn.jsdelivr.net/npm/openmoji@16.0.0/color/svg/"+iconCode(value)+".svg"}
    onError={()=>setFailed(value)}/>;
}
const pos=(x:number,y:number)=>({left:x+"%",top:y+"%"});
const props={city:"🏙️",grove:"🌳",sea:"🪸",kitchen:"🪴",snow:"🌲",space:"🪐",desert:"🌵"};

function Board({plan,s,finish}:{plan:Arcade;s:Mission;finish:()=>void}){
  const [m]=useState(()=>beginMotion(s));
  const [,draw]=useState(0);
  const [used]=useState(()=>new Set<number>());
  const [drag,setDrag]=useState<{i:number;x:number;y:number}|null>(null);
  const keys=useRef(new Set<string>());
  const field=useRef<HTMLDivElement>(null);
  const total=required(s), kind=s.kind;
  const driving=kind==="drive", catching=kind==="catch";
  const complete=m.progress>=total;
  const building=kind==="build";
  const {x:targetX,y:targetY}=building?blockSlot(m.progress,total):{x:50,y:40};
  const idx=Math.min(m.progress,s.items.length);
  const goalX=[74,26,69,32,63,38][idx]!,goalY=[33,62,69,30,45,64][idx]!;
  useEffect(()=>{
    if(complete){const timer=setTimeout(finish,650);return ()=>clearTimeout(timer);}
    if(!catching && !driving)return;
    const held=keys.current;
    const down=(e:KeyboardEvent)=>{
      if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyW","KeyS","KeyA","KeyD"].includes(e.code)){
        e.preventDefault();held.add(e.code);
      }
    };
    const up=(e:KeyboardEvent)=>held.delete(e.code),clear=()=>held.clear();
    window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",clear);
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      const pressed=(...codes:string[])=>codes.some(c=>held.has(c));
      const axis=driving?Number(pressed("ArrowDown","KeyS"))-Number(pressed("ArrowUp","KeyW")):
        Number(pressed("ArrowRight","KeyD"))-Number(pressed("ArrowLeft","KeyA"));
      advance(s,m,(now-last)/1000,pressed("Space","KeyD","ArrowRight"),axis);
      last=now;draw(n=>n+1);frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);clear();window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",clear)};
  },[complete,driving,catching,s,m,finish]);
  function move(e:PointerEvent<HTMLDivElement>){
    const el=e.currentTarget;
    if(complete || (!e.isPrimary && !driving) || !el.hasPointerCapture(e.pointerId))return;
    const box=el.getBoundingClientRect();
    const x=(e.clientX-box.left)*100/box.width,y=(e.clientY-box.top)*100/box.height;
    if(catching)m.x=Math.min(94,Math.max(6,x));
    if(driving)m.y=Math.min(85,Math.max(40,y));
    if(kind==="stir")stir(m,x-50,y-50);
    if(kind==="navigate"){
      m.x=Math.min(94,Math.max(6,x));m.y=Math.min(90,Math.max(9,y));
      if(Math.hypot(m.x-goalX,m.y-goalY)<12)m.progress++;
    }
    if(drag){
      setDrag({...drag,x,y});
      if(e.type==="pointerup"){
        if(Math.hypot(x-targetX,y-targetY)<(building?12:21) && (building || !used.has(drag.i))){
          used.add(drag.i);m.progress++;
        }
        setDrag(null);
      }
    }
    draw(n=>n+1);
  }
  function hold(code:string){return {
    onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(code)},
    onLostPointerCapture:()=>keys.current.delete(code),
  }}
  return <>
    <div className="arc-guide"><strong>{s.instruction}</strong><b>{m.progress} / {total}</b></div>
    <div className={"arc-field "+kind} ref={field}
      onPointerDown={e=>{
        if((!e.isPrimary && !driving) || complete || kind==="tap")return;
        e.currentTarget.setPointerCapture(e.pointerId);
        m.angle=NaN;
        if(kind!=="deliver" && !building)move(e);
      }}
      onPointerMove={move} onPointerUp={move} onPointerCancel={()=>setDrag(null)}>
      <div className="arc-background" aria-hidden="true">{[0,1,2,3,4,5].map(i=><i key={i} style={{left:(i*22-(driving?m.t*22:0))+"%"}}><Icon value={props[plan.world]}/></i>)}</div>
      {!driving && !catching && kind!=="navigate" && <i style={pos(14,18)}><Icon value={plan.hero}/></i>}
      {driving && <>
        <div className="arc-road" style={{backgroundPositionX:-m.t*160+"px"}}/>
        <i className="vehicle" style={pos(19,m.y)}><Icon value={s.actor}/></i>
        {!complete && <i className="barrier" style={pos(100-100*m.t,lane(m.round))}><Icon value={s.items[m.round%s.items.length]!}/></i>}
        {(complete || m.progress===total-1)&& <i style={pos(complete?38:123-m.t*70,21)}><Icon value={s.target}/></i>}
        {m.hit>0 && <strong className="arc-bump">Объедь преграду</strong>}
      </>}
      {catching && <>
        {[23,73,46,16,83,60,35].map((x,i)=><i key={i} className="fruit" style={pos(x,10+i%2*10)}><Icon value={s.target}/></i>)}
        {!complete && <i className="falling" style={pos(drift(m.round),21+m.t*79)}><Icon value={s.items[m.round%s.items.length]!}/></i>}
        <i className="catcher" style={pos(m.x,88)}><Icon value={s.actor}/></i>
      </>}
      {kind==="navigate" && <>
        <i className="arc-glow" style={pos(goalX,goalY)}><Icon value={s.items[idx]??s.target}/></i>
        <i style={pos(m.x,m.y)}><Icon value={s.actor}/></i>
      </>}

      {building && <>
        {Array.from({length:total},(_,i)=>{
          const {x,y}=blockSlot(i,total);
          return <i key={i} className={"block "+(i===m.progress?"next":"")} style={{...pos(x,y),opacity:i>m.progress ? .24 : 1}}>
            <Icon value={s.items[i%s.items.length]!}/></i>
        })}
        {!complete && <button className="ingredient" style={pos(50,84)}
          onPointerDown={e=>{if(e.isPrimary)setDrag({i:m.progress%s.items.length,x:50,y:84})}}
          onClick={e=>{if(e.detail===0){m.progress++;draw(n=>n+1)}}}>
          <Icon value={s.items[m.progress%s.items.length]!}/></button>}
        {drag && <i className="arc-glow" style={pos(drag.x,drag.y)}><Icon value={s.items[drag.i]!}/></i>}
      </>}
      {kind==="deliver" && <>
        <i className="arc-bowl" style={pos(targetX,targetY)}><Icon value={s.target}/></i>
        {s.items.map((item,i)=>used.has(i)?
          <i className="placed" key={i} style={pos(50+(i-(total-1)/2)*7,37)}><Icon value={item}/></i>:
          <button key={i} className="ingredient" style={pos((i+.5)*100/total,80)}
            onPointerDown={e=>{if(e.isPrimary)setDrag({i,x:(i+.5)*100/total,y:80})}}
            onClick={e=>{if(e.detail===0 && !used.has(i)){used.add(i);m.progress++;draw(n=>n+1)}}}>
            <Icon value={item}/>
          </button>)}
        {drag && <i className="arc-glow" style={pos(drag.x,drag.y)}><Icon value={s.items[drag.i]!}/></i>}
      </>}
      {kind==="stir" && <>
        <div className="arc-ring"/>
        <i className="arc-bowl" style={pos(50,50)}><Icon value={s.target}/></i>
        <i style={pos(50+25*Math.cos(m.angle||0),50+25*Math.sin(m.angle||0))}><Icon value={s.actor}/></i>
      </>}
      {kind==="tap" && !complete && <button className="arc-tap" key={m.progress} style={pos(drift(m.progress),[42,66,33][m.progress%3]!)}
        onClick={()=>{m.progress++;draw(n=>n+1)}}><Icon value={s.items[m.progress%s.items.length]!}/></button>}
      {kind==="tap" && Array.from({length:m.progress},(_,i)=><i key={i} className="placed" style={pos((i+.5)*100/total,89)}><Icon value={s.target}/></i>)}
      {complete && <div className="arc-pass">✓</div>}
    </div>
    {driving && <div className="arc-controls"><button {...hold("ArrowUp")}>↑</button><button {...hold("ArrowDown")}>↓</button><button {...hold("Space")}>Газ</button></div>}
    <small>{driving?"Держи «Газ» или пробел · Рули пальцем или ↑ ↓":catching?"Води пальцем по полю или нажимай ← →":kind==="stir"?"Веди по пунктиру без отрыва":kind==="navigate"?"Веди героя пальцем или мышью":""}</small>
  </>;
}

export function ArcadePlayer({plan,back}:{plan:Arcade;back:()=>void}){
  const [stage,setStage]=useState(0);
  const [round,reset]=useState(0);
  const s=plan.stages[stage];
  const restart=()=>{setStage(0);reset(n=>n+1)};
  return <main className={"arcade "+plan.world}><section>
    <header><button onClick={back} aria-label="Назад">←</button><div>
      <small>{s?"Шаг "+(stage+1)+" из "+plan.stages.length:"Финиш"}</small>
      <h2>{plan.title}</h2></div><button aria-label="Заново" onClick={restart}>↻</button></header>
    {s ? <Board key={round+"-"+stage} s={s} plan={plan} finish={()=>setStage(stage+1)}/> :
      <div className="arc-win" role="status"><Icon value={plan.prize}/><h2>Победа!</h2><p>{plan.ending}</p><button onClick={restart}>Сыграть ещё</button></div>}
    <footer>Графика · <a target="_blank" rel="noreferrer" href="https://openmoji.org/">OpenMoji</a> · <a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></footer>
  </section></main>
}
