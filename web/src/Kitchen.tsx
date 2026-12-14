import { useRef, useState } from "react";
import type { Intent } from "../../shared/intent";
import { step, won, type State } from "../../shared/rules";
import "./kitchen.css";

const foods: Record<string,string> = {
  муку:"🌾", тесто:"🥟", сахар:"🧊", мёд:"🍯", молоко:"🥛", яйца:"🥚", масло:"🧈",
  воду:"💧", бульон:"🍲", соль:"🧂", свёклу:"🫜", картофель:"🥔", морковь:"🥕",
  грибы:"🍄", курицу:"🍗", рыбу:"🐟", капусту:"🥬", лук:"🧅", зелень:"🌿", укроп:"🌿",
  шоколад:"🍫", имбирь:"🫚", яблоки:"🍎", рис:"🍚", сыр:"🧀", банан:"🍌", хлеб:"🍞",
};

export function Kitchen({rules,state,note,play}: {
  rules:Intent; state:State; note:string; play:(next:State,result:string)=>void
}) {
  const bowl = useRef<HTMLDivElement>(null);
  const [drag,setDrag] = useState<{x:number;y:number;icon:string}|null>(null);
  const origin = useRef({x:0,y:0,moved:false});
  const last = rules.actions.length-1;
  const done = won(rules,state);
  const ready = !!step(rules,state,last);
  const hero = /мишк|медве/i.test(rules.title) ? <img src="/quest-art/white-bear.png" alt="Мишка"/> :
    /кот/i.test(rules.title) ? "🐱" : /лис/i.test(rules.title) ? "🦊" : "👩‍🍳";
  const meal = /пряник|печень/i.test(rules.title) ? "🍪🍪🍪" : /пирог|торт/i.test(rules.title) ? "🥧" : "🍲";
  const ingredients = rules.actions.slice(0,last).map(a=>a.label.slice(9));
  return <div className="kitchen">
    <div className="counter" aria-hidden="true">
      {hero}
      <div className="mix" ref={bowl}>
        {done ? <b>{meal}</b> : <>
          <div>{ingredients.map((item,i)=>state.values[i] ? <b key={i}>{foods[item] ?? "🥄"}</b> : null)}</div>
          <strong>{state.values.slice(0,last).filter(Boolean).length} / {last}</strong>
        </>}
      </div>
    </div>
    <p role="status">{done ? "🏆 Победа! " + rules.ending : ready ? "Всё в миске! Пора готовить" : state.at ? note : "Перетащи продукты в миску или нажми на них"}</p>
    {!done && <div className="pantry">{rules.actions.map((a,i)=>{
      const next = step(rules,state,i);
      const add = () => { if(next) play(next,a.result); };
      const icon = foods[ingredients[i]] ?? "🥄";
      return <button key={i} className="do" disabled={!next}
        onPointerDown={e=>{
          if(i===last || !next || !e.isPrimary || e.button!==0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          origin.current={x:e.clientX,y:e.clientY,moved:false};
        }}
        onPointerMove={e=>{
          if(!e.currentTarget.hasPointerCapture(e.pointerId) || i===last) return;
          if(Math.hypot(e.clientX-origin.current.x,e.clientY-origin.current.y)>6) {
            origin.current.moved=true;
            setDrag({x:e.clientX,y:e.clientY,icon});
          }
        }}
        onPointerCancel={()=>setDrag(null)}
        onPointerUp={e=>{
          setDrag(null);
          const box=bowl.current?.getBoundingClientRect();
          if(i!==last && origin.current.moved && box && e.clientX>=box.left && e.clientX<=box.right && e.clientY>=box.top && e.clientY<=box.bottom) add();
        }}
        onClick={e=>{if(i===last || !e.detail || !origin.current.moved) add()}}>
        {i!==last && <span aria-hidden="true">{state.values[i]?"✓":icon}</span>}{a.label}
      </button>;
    })}</div>}
    {drag && <div className="floating-food" style={{left:drag.x,top:drag.y}}>{drag.icon}</div>}
  </div>;
}
