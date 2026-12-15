import {useEffect,useRef,useState} from 'react';
import {createGameVM,type Generated} from '../../shared/studio-director';
import {DirectorClock,DirectorControls,keyboardControl,stickInput,type Control} from './director-controls';
import './studio.css';
import DirectorProjectPanel from './DirectorProjectPanel';
export default function Director({game:g,back,update}:{game:Generated;back:()=>void;update?:(game:Generated)=>void}){
 const changeHero=update?(next:Generated)=>{toggle(false);update(next);}:undefined;
 const key='director:'+g.id;
 const [level,set]=useState(()=>{try{return Number(localStorage.getItem(key))||0}catch{return 0}});
 const [round,reset]=useState(0),[details,toggle]=useState(false),[paused,pause]=useState(false);
 const [fallbacks,setFallbacks]=useState<string[]>([]);
 const [message,msg]=useState(''),[progress,score]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null),input=useRef(new DirectorControls()),clock=useRef(new DirectorClock()),stopped=useRef(false);
 const plan=g.design;
 const stick=useRef<HTMLDivElement>(null);
 const pointer=useRef<number|null>(null),settleView=useRef(()=>{});
 const goal=plan.goals?.[level];
 const estimated=Math.round((g.report.simulatedMs??g.report.activeSteps*100)/1000);
 const instructions=goal&&matchMedia('(pointer:coarse)').matches?plan.controls.replace(/Стрелки/g,'Джойстик'):plan.controls;
 const [started,begin]=useState(false);
 const cardinal=plan.visual?.movement==='grid';
 const art=g.report.sceneArt;
 const texture=art?.texture;
 const linkedTexture=texture&&/^https:\/\//i.test(texture.source);
 function moveStick(e:React.PointerEvent<HTMLDivElement>){
   if(pointer.current!==e.pointerId||stopped.current)return;
   const box=e.currentTarget.getBoundingClientRect();
   const x=(e.clientX-box.left)/box.width*2-1,y=(e.clientY-box.top)/box.height*2-1;
   const next=stickInput(x,y,cardinal);
   input.current.set('stick',next.controls);
   if(stick.current)stick.current.style.transform='translate('+next.x*130+'%, '+next.y*130+'%)';
 }
 function releaseStick(){
   pointer.current=null;input.current.set('stick',[]);if(!input.current.hasHeldMotion())settleView.current();
   if(stick.current)stick.current.style.transform='';
 }
 function clear(){releaseStick();input.current.clear();clock.current.reset()}
 useEffect(()=>{
   if(level>=plan.chapters.length)return;
   let closed=false,id=0,cleanup=()=>{},hadInput=false,interactStarted=false;
   clear();begin(false);pause(false);stopped.current=false;score(0);msg("Загружаем мир…");
   const down=(e:KeyboardEvent)=>{
     const control=keyboardControl(e.code);
     if(!control||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
     if(e.target instanceof HTMLElement&&(e.target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||e.code==='Space'&&e.target.tagName==='BUTTON'&&!e.target.hasAttribute('data-director-control')))return;
     if(stopped.current)return;
     e.preventDefault();
     if(!e.repeat)input.current.set('keyboard:'+e.code,[control]);
   };
   const up=(e:KeyboardEvent)=>{if(keyboardControl(e.code)){input.current.set('keyboard:'+e.code,[]);if(!input.current.hasHeldMotion())settleView.current();}};
   const blur=()=>{clear();hadInput=false;stopped.current=true;pause(true)};
   const visibility=()=>{if(document.hidden)blur()};
   const fail=(e:unknown)=>{if(!closed){console.error(e);msg("Не удалось запустить эту главу. Нажми «Заново»")}};
   Promise.all([import('quickjs-emscripten').then(m=>m.getQuickJS()),import('./director-view')]).then(async([engine,{directorView}])=>{
     if(closed)return;
     const el=canvas.current!,view=directorView(el,g);
     cleanup=view.dispose;
     await view.ready;
     if(closed)return;
     setFallbacks(view.fallbacks());
     const vm=createGameVM(engine,plan,level,plan.meshes ? 1.6 : el.clientWidth/el.clientHeight);
     cleanup=()=>{vm.dispose();view.dispose()};
     let current=vm.frame(),previous=current,visualStart=0,visualLength=0,shortened=false,wasMoving=false;
     view.draw(current,current,1);msg('');
     settleView.current=()=>{if(closed)return;previous=current;visualLength=0;wasMoving=false;view.draw(current,current,1);};
     const tick=(now:number)=>{
       if(closed)return;
       try{
         if(!stopped.current&&!document.hidden){
           const pending=input.current.hasInput();
           if(clock.current.tick(now,pending&&!hadInput)){
             const u=input.current.take(cardinal),moving=!!(u.x||u.y);
             const n=vm.step(u.x,u.y,u.a);
             if(!interactStarted&&(moving||u.a)){interactStarted=true;begin(true)}
             hadInput=!!(moving||u.a);
             score(Math.floor(n*1000)/10);
             if(n===1){try{localStorage.setItem(key,String(level+1))}catch{}set(level+1);return}
             previous=current;current=vm.frame();
             visualStart=now;visualLength=moving&&!wasMoving?65:100;
             wasMoving=moving;shortened=false;
           }
           // On release show the committed state immediately. Never predict another step.
           if(wasMoving&&!input.current.hasHeldMotion()){
             previous=current;visualLength=0;wasMoving=false;shortened=true;
           }
           view.draw(current,previous,visualLength?Math.min(1,(now-visualStart)/visualLength):1);
         }
         id=requestAnimationFrame(tick);
       }catch(e){fail(e)}
     };
     id=requestAnimationFrame(tick)
   }).catch(fail);
   document.addEventListener('visibilitychange',visibility);window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
   return ()=>{closed=true;settleView.current=()=>{};cancelAnimationFrame(id);cleanup();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)};
 },[level,g,round]);
 const control=(code:Control)=>{
   const release=(e:React.PointerEvent<HTMLButtonElement>)=>{input.current.set('touch:'+e.pointerId,[]);if(!input.current.hasHeldMotion())settleView.current();};
   return {'data-director-control':code,onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{
     if(stopped.current||e.button!==0)return;
     e.currentTarget.setPointerCapture(e.pointerId);
     input.current.set('touch:'+e.pointerId,[code]);
   },onPointerUp:release,onPointerCancel:release,onLostPointerCapture:release};
 };
 return <main className="studio director">
 <header><button onClick={back}>← Назад</button><div><small>{plan.title}</small><b>{plan.chapters[level]??'Победа!'}</b></div>
 <button onClick={()=>{toggle(!details);stopped.current=!details;pause(!details);clear()}}>{update?'Редактировать / поделиться':'Проект'}</button></header>
 {details&&<aside>{goal&&<p>{goal}</p>}{instructions}<br/>Проверка управления · {Math.floor(estimated/60)} мин {estimated%60} с в симуляции{update&&<><br/><a href={'/api/studio/'+g.id+'.zip'} download>Скачать ZIP игры</a></>}<br/>{update?'Авторы и лицензии графики в licenses.json':null}
 {g.assetCredits&&Object.keys(g.assetCredits).length>0&&<details><summary>Авторы и лицензии графики</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(g.assetCredits,null,2)}</pre></details>}
 {texture&&<p>Материал сцены: {linkedTexture?<a href={texture.source} target="_blank" rel="noopener noreferrer">{texture.label}</a>:texture.label} · {texture.license}</p>}
 {!!g.report.assets?.length&&<p>Модели: {g.report.assets.join(', ')}</p>}
 {!!fallbacks.length&&<p>Не загрузились материалы: {fallbacks.join(', ')}. Показаны условные силуэты.</p>}
 {!!art?.fallbacks?.length&&<p>Запасной вариант: {art.fallbacks.join(' ')}</p>}
 {changeHero&&<DirectorProjectPanel key={g.id} game={g} update={changeHero}/>}
 </aside>}
 {level<plan.chapters.length?<><div className="studio-field">
 <canvas ref={canvas}/><div className="studio-goal">{message||goal||plan.controls} · {progress.toLocaleString('ru-RU')}%{goal&&!message&&!started&&<small className="director-instructions">{instructions}</small>}</div>
 {paused&&!details&&<button style={{position:'absolute',top:'50%',left:'40%'}} onClick={()=>{clear();pause(false);stopped.current=false}}>Продолжить</button>}</div>
 <footer>{goal&&<div className="director-stick" aria-label="Джойстик" onPointerDown={e=>{
    if(pointer.current!==null||stopped.current||e.button!==0)return;
    pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);moveStick(e);
   }} onPointerMove={moveStick} onPointerUp={e=>{if(e.pointerId===pointer.current)releaseStick()}} onPointerCancel={e=>{if(e.pointerId===pointer.current)releaseStick()}} onLostPointerCapture={e=>{if(e.pointerId===pointer.current)releaseStick()}}><div ref={stick}/></div>}<div className="studio-pad">{(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'] as const).map((a,i)=><button key={a} {...control(a)}>{'↑←↓→'[i]}</button>)}</div>
 <div><small>{level+1}/{plan.chapters.length}</small><br/><button onClick={()=>reset(x=>x+1)}>Заново</button></div>
 <button {...control('Space')} style={{background:'#ffda79',color:'#17343c',maxWidth:'38%',overflowWrap:'anywhere'}}>{plan.action}{goal&&<small className="director-key">Пробел</small>}</button></footer></>:<article><h2>{plan.ending}</h2><button onClick={()=>{localStorage.removeItem(key);set(0)}}>Ещё раз</button></article>}
 </main>
}
