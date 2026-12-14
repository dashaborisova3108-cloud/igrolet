import {GameHud} from '../../quest-player/src/GameHud';
import {HintText} from '../../quest-player/src/HintText';
import {useEffect,useRef,useState} from 'react';
import {createGameVM,type Generated} from '../../shared/director';
import './studio.css';
export default function Director({game:g,back}:{game:Generated;back:()=>void}){
 const key='director:'+g.id;
 const [level,set]=useState(()=>{try{return Number(localStorage.getItem(key))||0}catch{return 0}});
 const [round,reset]=useState(0),[details,toggle]=useState(false),[paused,pause]=useState(false);
 const [message,msg]=useState(''),[progress,score]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null),hold=useRef(new Set<string>()),tap=useRef(new Set<string>()),stopped=useRef(false);
 const plan=g.design;
 const stick=useRef<HTMLDivElement>(null);
 const pointer=useRef<number|null>(null);
 const goal=plan.goals?.[level];
 const estimated=Math.round((g.report.simulatedMs??g.report.activeSteps*100)/1000);
 const instructions=goal&&matchMedia('(pointer:coarse)').matches?plan.controls.replace(/Стрелки/g,'Джойстик'):plan.controls;
 const [started,begin]=useState(false);
 const stickKeys=useRef(new Set<string>());
 function moveStick(e:React.PointerEvent<HTMLDivElement>){
   if(pointer.current!==e.pointerId||stopped.current)return;
   const box=e.currentTarget.getBoundingClientRect();
   const x=(e.clientX-box.left)/box.width*2-1,y=(e.clientY-box.top)/box.height*2-1;
   const scale=1/Math.max(1,Math.hypot(x,y));
   const keys=new Set<string>();
   if(Math.abs(x*scale)>.34)keys.add(x>0?'ArrowRight':'ArrowLeft');
   if(Math.abs(y*scale)>.34)keys.add(y>0?'ArrowDown':'ArrowUp');
   for(const k of keys)if(!stickKeys.current.has(k))tap.current.add(k);
   stickKeys.current=keys;
   if(stick.current)stick.current.style.transform='translate('+x*scale*130+'%, '+y*scale*130+'%)';
 }
 function releaseStick(){
   pointer.current=null;stickKeys.current.clear();
   if(stick.current)stick.current.style.transform='';
 }
 function start(code:string){if(stopped.current)return;hold.current.add(code);tap.current.add(code)}
 function clear(){releaseStick();hold.current.clear();tap.current.clear()}
 useEffect(()=>{
   if(level>=plan.chapters.length)return;
   let closed=false,id=0,cleanup=()=>{},last=0,elapsed=0;
   clear();begin(false);pause(false);stopped.current=false;score(0);msg("Загружаем мир…");
   const dir=(e:KeyboardEvent)=>({KeyW:'ArrowUp',KeyS:'ArrowDown',KeyA:'ArrowLeft',KeyD:'ArrowRight'} as Record<string,string>)[e.code]||e.code;
   const down=(e:KeyboardEvent)=>{if(dir(e).startsWith('Arrow')||e.code==='Space'){e.preventDefault();if(!e.repeat)start(dir(e))}};
   const up=(e:KeyboardEvent)=>hold.current.delete(dir(e));
   const blur=()=>{last=0;clear();stopped.current=true;pause(true)};
   const fail=(e:unknown)=>{if(!closed){console.error(e);msg("Не удалось запустить эту главу. Нажми «Заново»")}};
   Promise.all([import('quickjs-emscripten').then(m=>m.getQuickJS()),import('./director-view')]).then(async([engine,{directorView}])=>{
     if(closed)return;
     const el=canvas.current!,view=directorView(el,g);
     cleanup=view.dispose;
     await view.ready;
     if(closed)return;
     const vm=createGameVM(engine,plan,level,plan.meshes ? 1.6 : el.clientWidth/el.clientHeight);
     cleanup=()=>{vm.dispose();view.dispose()};
     let current=vm.frame(),previous=current;
     view.draw(current,current,1);msg('');
     const tick=(now:number)=>{
       if(closed)return;
       try{
         if(!stopped.current&&!document.hidden){
           elapsed+=last?Math.min(now-last,100):100;
           const pressed=(k:string)=>Number(hold.current.has(k)||stickKeys.current.has(k)||tap.current.has(k));
           if(elapsed>=100){
             elapsed-=100;
             const n=vm.step(pressed('ArrowRight')-pressed('ArrowLeft'),pressed('ArrowUp')-pressed('ArrowDown'),!!pressed('Space'));
             if(tap.current.size)begin(true);
             tap.current.clear();score(Math.floor(n*1000)/10);
             if(n===1){try{localStorage.setItem(key,String(level+1))}catch{}set(level+1);return}
             previous=current;current=vm.frame();
           }
           view.draw(current,previous,Math.min(1,elapsed/100));
         }
         last=now;id=requestAnimationFrame(tick);
       }catch(e){fail(e)}
     };
     id=requestAnimationFrame(tick)
   }).catch(fail);
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
   return ()=>{closed=true;cancelAnimationFrame(id);cleanup();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)};
 },[level,g,round]);
 const control=(code:string)=>({onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);start(code)},onLostPointerCapture:()=>hold.current.delete(code)});
 if(plan.style&&level<plan.chapters.length)return <main className="direct-game">
 <canvas ref={canvas}/>
 <GameHud stage={level+1} stageCount={plan.chapters.length} title={plan.chapters[level]} onBack={back}
 onRestart={()=>{toggle(false);reset(x=>x+1)}} fullscreen={!!document.fullscreenElement}
 onFullscreen={document.fullscreenEnabled?()=>{void (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>msg('Полный экран недоступен'))}:undefined}
 hint={<HintText text={goal||plan.title}/>} status={<button className="dg-pill" onClick={()=>{toggle(!details);stopped.current=!details;pause(!details);clear()}}>{Math.floor(progress)}% · Проект</button>}/>
 {details?<aside>{plan.title}<p>{instructions}</p><a download href={'/api/studio/'+g.id+'.zip'}>Скачать ZIP игры</a></aside>:paused?<button className="dg-resume" onClick={()=>{clear();pause(false);stopped.current=false}}>Продолжить</button>:null}
 <div className="dg-stick" aria-label="Джойстик" onPointerDown={e=>{
    if(pointer.current!==null||stopped.current)return;
    pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);moveStick(e);
 }} onPointerMove={moveStick} onLostPointerCapture={e=>{if(e.pointerId===pointer.current)releaseStick()}}><div ref={stick}/></div>
 {(message||!started)&&<div className="dg-help"><HintText text={message||instructions}/></div>}
 <button className="dg-action" {...control('Space')}>{plan.action}</button>
 </main>
 return <main className="studio director">
 <header><button onClick={back}>← Назад</button><div><small>{plan.title}</small><b>{plan.chapters[level]??'Победа!'}</b></div>
 <button onClick={()=>{toggle(!details);stopped.current=!details;pause(!details);clear()}}>Проект</button></header>
 {details&&<aside>{goal&&<p>{goal}</p>}{instructions}<br/>Проверка управления · {Math.floor(estimated/60)} мин {estimated%60} с в симуляции<br/><a href={'/api/studio/'+g.id+'.zip'} download>Скачать ZIP игры</a><br/>Авторы и лицензии графики в licenses.json</aside>}
 {level<plan.chapters.length?<><div className="studio-field">
 <canvas ref={canvas}/><div className="studio-goal">{message||goal||plan.controls} · {progress.toLocaleString('ru-RU')}%{goal&&!message&&!started&&<small className="director-instructions">{instructions}</small>}</div>
 {paused&&!details&&<button style={{position:'absolute',top:'50%',left:'40%'}} onClick={()=>{clear();pause(false);stopped.current=false}}>Продолжить</button>}</div>
 <footer>{goal&&<div className="director-stick" aria-label="Джойстик" onPointerDown={e=>{
    if(pointer.current!==null||stopped.current)return;
    pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);moveStick(e);
   }} onPointerMove={moveStick} onLostPointerCapture={e=>{if(e.pointerId===pointer.current)releaseStick()}}><div ref={stick}/></div>}<div className="studio-pad">{['Up','Left','Down','Right'].map((a,i)=><button key={a} {...control('Arrow'+a)}>{'↑←↓→'[i]}</button>)}</div>
 <div><small>{level+1}/{plan.chapters.length}</small><br/><button onClick={()=>reset(x=>x+1)}>Заново</button></div>
 <button {...control('Space')} style={{background:'#ffda79',color:'#17343c',maxWidth:'38%',overflowWrap:'anywhere'}}>{plan.action}{goal&&<small className="director-key">Пробел</small>}</button></footer></>:<article><h2>{plan.ending}</h2><button onClick={()=>{localStorage.removeItem(key);set(0)}}>Ещё раз</button></article>}
 </main>
}
