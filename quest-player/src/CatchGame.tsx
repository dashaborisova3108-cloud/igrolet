import {useEffect,useRef,useState} from 'react';
import type {TablePlan} from '../../shared/table-game';

const clamp=(n:number)=>Math.min(94,Math.max(6,n));
export function CatchGame({plan,round,onDone}:{plan:TablePlan;round:number;onDone:()=>void}) {
  const needed=plan.rounds[round].play?.count??3+round;
  const isBakery=['булочки','пирожки','печенье','конфеты','яблоки'].includes(plan.targetName??'');
  const offset=((plan.seed??0)%1000)/159;
  const state=useRef({x:50,y:80,tx:50,ty:80,time:0,hits:0,misses:0,dx:0,dy:0,lastCatchAt:0});
  const [frame,setFrame]=useState({x:50,y:80,moving:false,px:25,py:30,hits:0,misses:0});
  const onWin=useRef(onDone);onWin.current=onDone;
  useEffect(()=>{
    const s=state.current;
    const keys=new Set<string>();
    const controls=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS']);
    const press=(e:KeyboardEvent)=>{
      const key=e.key.toLowerCase();
      if(controls.has(e.code)||['ф','в','ц','ы'].includes(key)){e.preventDefault();keys.add(e.code||key);}
    };
    const release=(e:KeyboardEvent)=>{keys.delete(e.code);keys.delete(e.key.toLowerCase());};
    window.addEventListener('keydown',press);window.addEventListener('keyup',release);
    let last=performance.now();
    const timer=window.setInterval(()=>{
      if(document.hidden)return;
      const now=performance.now(),dt=Math.min(.06,(now-last)/1000);last=now;s.time+=dt;
      if(keys.size){
        const right=keys.has('ArrowRight')||keys.has('KeyD')||keys.has('в');
        const left=keys.has('ArrowLeft')||keys.has('KeyA')||keys.has('ф');
        const down=keys.has('ArrowDown')||keys.has('KeyS')||keys.has('ы');
        const up=keys.has('ArrowUp')||keys.has('KeyW')||keys.has('ц');
        const keyStep=38*dt;
        s.tx=clamp(s.tx+keyStep*(Number(right)-Number(left)));
        s.ty=isBakery?82:clamp(s.ty+keyStep*(Number(down)-Number(up)));
      }
      if(isBakery)s.ty=82;
      const dx=s.tx-s.x,dy=s.ty-s.y,dist=Math.hypot(dx,dy),ratio=Math.min(1,dt*62/(dist||1));
      s.x+=dx*ratio;s.y+=dy*ratio;
      const phase=isBakery?(s.time*(.32+round*.045)+s.hits+s.misses)%1:s.time*(.75+round*.14)+s.hits*2.7+offset;
      const px=isBakery?18+64*(.5+.5*Math.sin(offset+s.time*.68+s.hits*1.13+s.misses*.7)):50+34*Math.sin(phase);
      const py=isBakery?14+phase*76:40+24*Math.sin(phase*1.6+.7);
      if(now-s.lastCatchAt>650 && (isBakery?py>73&&Math.abs(s.x-px)<13:Math.hypot(s.x-px,s.y-py)<8)){
        s.lastCatchAt=now;
        s.hits++;
        if(s.hits===needed){clearInterval(timer);onWin.current();return;}
      } else if(isBakery&&py>88&&now-s.lastCatchAt>650) {
        s.lastCatchAt=now;s.misses++;
      }
      setFrame({moving:dist>.1,x:s.x,y:isBakery?82:s.y,px,py,hits:s.hits,misses:s.misses});
    },33);
    return ()=>{clearInterval(timer);window.removeEventListener('keydown',press);window.removeEventListener('keyup',release);};
  },[round,needed]);
  function move(e:React.PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect();
    state.current.tx=clamp((e.clientX-box.left)*100/box.width);
    state.current.ty=isBakery?82:clamp((e.clientY-box.top)*100/box.height);
  }
  const target=plan.targetName||'движущуюся цель';
  return <><p>{isBakery?'Лови '+target:`Веди ${plan.actorIcon||'героя'} по полю и лови ${target}`}
      {' · '}<span className="input-touch">Веди пальцем по полю</span>
      <span className="input-desktop">{isBakery?'A/D или стрелки':'WASD или стрелки'}</span></p>
    <div className="catch-key-guide" aria-label={isBakery?'Управление: A и D или стрелки влево и вправо':'Управление: WASD или стрелки'}>
      {(isBakery?['A','D']:['W','A','S','D']).map(k=><kbd key={k}>{k}</kbd>)}<span>или</span><kbd>←</kbd><kbd>→</kbd>
    </div>
    <strong>Поймано {frame.hits} / {needed} · пропущено {frame.misses}</strong>
    <div className={'catch-field'+(plan.targetName==='булочки'?' catch-bakery':'')} tabIndex={0} aria-label={'Поле ловли: '+target} onPointerDown={e=>{
      e.currentTarget.setPointerCapture(e.pointerId);move(e);
    }} onPointerMove={e=>{if(e.buttons)move(e);}}>
      <span className="catch-target" style={{left:frame.px+'%',top:frame.py+'%'}}>{plan.targetIcon || '🦋'}</span>
      <span className={frame.moving?"catch-moving":"catch-idle"} style={{left:frame.x+'%',top:frame.y+'%'}}>{plan.actorIcon || '🐈'}</span>
    </div></>;
}
