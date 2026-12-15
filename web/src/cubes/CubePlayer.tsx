import { useEffect, useRef, useState } from "react";
import { fox } from "./fox.mjs";
import { robot } from "./robot.mjs";
import { sea } from "./sea.mjs";
import type { CubeRuntime } from "./runtime-types";
import type { CubeSession } from "./session.mjs";
import "./cube-player.css";

const factories = {fox,robot,sea};
const titles = {fox:"Ключ за ручьём",robot:"Звёздный луч",sea:"Цветок на рифе"};
const arrows = [["ArrowLeft","←","Влево"],["ArrowUp","↑","Вверх"],["ArrowDown","↓","Вниз"],["ArrowRight","→","Вправо"]] as const;
const keyboard = new Set<string>([...arrows.map(([key])=>key)," ","Enter"]);

export function CubePlayer({session,back}:{session:CubeSession;back:()=>void}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const runtime=useRef<CubeRuntime|null>(null);
  const keys=useRef(new Set<string>());
  const finished=useRef(false);
  const [stage,setStage]=useState("");
  const [message,setMessage]=useState("");
  const [help,setHelp]=useState("");
  const [result,setResult]=useState("");
  const [revision,setRevision]=useState(0);
  const {game,seed}=session;
  useEffect(()=>{
    const element=canvas.current!;
    const ctx=element.getContext("2d");
    if(!ctx){setMessage("Браузер не смог открыть игровое поле.");return;}
    keys.current.clear();
    finished.current=false;
    setResult("");
    const player=factories[game]({
      keys:keys.current, message:setMessage,
      stage:(current,total)=>setStage(`Этап ${current} из ${total}`),
      finish:text=>{finished.current=true;keys.current.clear();setResult(text);},
    },seed);
    runtime.current=player;
    setHelp(player.help());
    let last=0,id=0;
    function frame(now:number){
      const dt=last ? Math.min(.045,(now-last)/1000) : 0;
      last=now;
      if(!finished.current)player.update(dt);
      ctx!.save(); player.draw(ctx!); ctx!.restore();
      if(!finished.current)id=requestAnimationFrame(frame);
    }
    const clear=()=>keys.current.clear();
    window.addEventListener("blur",clear);
    document.addEventListener("visibilitychange",clear);
    id=requestAnimationFrame(frame);
    return ()=>{
      cancelAnimationFrame(id);
      window.removeEventListener("blur",clear);
      document.removeEventListener("visibilitychange",clear);
      clear();
      runtime.current=null;
    };
  },[game,seed,revision]);
  function press(key:string){ if(!finished.current)runtime.current?.key(key); }
  return <main className="cube-playtest">
    <header>
      <button type="button" onClick={back}>← К кубикам</button>
      <div><small>Пробная версия · уровень из кубиков</small><h1>{titles[game]}</h1></div>
      <button type="button" onClick={()=>setRevision(n=>n+1)}>Заново</button>
    </header>
    <div className="cube-playtest-field">
      <canvas ref={canvas} width={900} height={540} tabIndex={0} aria-label="Игровое поле"
        onPointerUp={event=>{
          if(finished.current)return;
          const el=event.currentTarget,r=el.getBoundingClientRect();
          if(r.width && r.height)runtime.current?.pointer((event.clientX-r.left)*900/r.width,(event.clientY-r.top)*540/r.height);
          if(event.pointerType==="mouse")el.focus({preventScroll:true});
        }}
        onKeyDown={event=>{
          const key=event.key;
          if(!keyboard.has(key))return;
          event.preventDefault();
          keys.current.add(key);
          if(!event.repeat||key.startsWith("Arrow"))press(key);
        }}
        onKeyUp={e=>keys.current.delete(e.key)} onBlur={()=>keys.current.clear()} />
      {result && <div className="cube-playtest-won" role="status">{result}</div>}
    </div>
    <footer>
      <strong>{stage}</strong><p role="status">{message}</p>
      <div className="cube-playtest-pad" aria-label="Управление">
        {[...arrows,...(game==="fox"?[]:[["Enter",game==="robot"?"Повернуть":"Толкнуть","Действие"]])].map(([key,label,aria])=>
          <button type="button" key={key} aria-label={aria}
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.current.add(key);press(key);}}
            onPointerUp={()=>keys.current.delete(key)} onPointerCancel={()=>keys.current.delete(key)}
            onLostPointerCapture={()=>keys.current.delete(key)}
            onClick={e=>{if(e.detail===0)press(key);}}>{label}</button>)}
      </div>
      <small>{help}</small>
    </footer>
  </main>;
}
