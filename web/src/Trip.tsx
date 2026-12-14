import {useEffect,useRef,useState} from 'react';
import {newDrive,advanceDrive,type Expedition} from '../../shared/expedition';
const tasks={rally:"Пройди через кольцо",slalom:"Пройди через центр кольца",survey:"Подойди и сканируй",rescue:"Подойди и помоги",cargo:"Подойди и забери груз"};
const buttons={survey:"Сканировать",rescue:"Помочь",cargo:"Забрать груз",rally:"Дальше",slalom:"Дальше"};
export function Trip({game:g,back}:{game:Expedition;back:()=>void}){
 const key='trip:'+g.id;
 const [k,set]=useState(()=>{try{return Number(localStorage.getItem(key))||0}catch{return 0}});
 const [clock,time]=useState(0);
 const checkpoint=key+':point';
 const [round,reset]=useState(0);
 const [status,msg]=useState("Загрузка…"),[ready,allow]=useState(false),[waiting,wait]=useState(false);
 const [score,update]=useState({index:0,dist:0,bearing:0,speed:0});
 const [project,toggle]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),held=useRef(new Set<string>()),action=useRef(false);
 const l=g.design.chapters[k],route=g.rooms[k];
 useEffect(()=>{
   if(!l)return;
   const d=newDrive(l),keys=held.current;
   let stop=false,frame=0,last=0,cleanup=()=>{};
   let total=0;
   try{
     const save=JSON.parse(localStorage.getItem(checkpoint)??'null');
     if(save?.k===k){
       total=save.total;
       if(save.index>0&&save.index<route.length){
         d.index=save.index;const prev=route[save.index-1],next=route[save.index];
         d.x=prev.x;d.z=prev.z;d.yaw=Math.atan2(next.x-prev.x,next.z-prev.z);
       }
     }
   }catch{}
   time(total);
   const code=(c:string)=>({KeyW:'ArrowUp',KeyS:'ArrowDown',KeyA:'ArrowLeft',KeyD:'ArrowRight'} as Record<string,string>)[c]||c;
   const down=(e:KeyboardEvent)=>{
     if(e.code==='Space'){e.preventDefault();if(!e.repeat&&d.waiting)action.current=true}
     if(code(e.code).startsWith('Arrow')){e.preventDefault();keys.add(code(e.code))}
   };
   const up=(e:KeyboardEvent)=>keys.delete(code(e.code));
   const clear=()=>{last=0;keys.clear();action.current=false};
   clear();allow(false);wait(false);msg('Загружаем местность…');
   const fail=()=>{if(!stop)msg('Не удалось загрузить 3D. Нажми «Заново»')};
   import('./trip-view').then(async({view})=>{
     if(stop)return;
     const v=view(canvas.current!,g,k,d,fail);cleanup=v.dispose;
     const models=await v.ready;
     if(stop)return;
     msg('');allow(true);
     const tick=(now:number)=>{
       if(stop)return;
       const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b));
       const gas=axis('ArrowUp','ArrowDown');
       const before=d.index;
       const dt=last?Math.min(.08,(now-last)/1000):0;
       if(!document.hidden&&!d.waiting&&keys.size&&(gas||axis('ArrowRight','ArrowLeft')))total+=dt;
       advanceDrive(d,route,document.hidden?0:dt,gas,axis('ArrowRight','ArrowLeft'));
       last=now;
       if(d.waiting&&action.current){d.index++;d.waiting=false;action.current=false}
       if(d.index!==before){
         const done=d.index===route.length;
         try{localStorage.setItem(checkpoint,JSON.stringify({k:done?k+1:k,index:done?0:d.index,total}))}catch{}
         time(total)
       }
       const m=route[d.index];
       if(!m){try{localStorage.setItem(key,String(k+1))}catch{}set(k+1);return}
       wait(d.waiting);
       const dx=m.x-d.x,dz=m.z-d.z;
       update({index:d.index,dist:Math.round(Math.hypot(dx,dz)),bearing:(Math.atan2(dx,dz)-d.yaw)*180/Math.PI,speed:Math.round(Math.abs(d.speed)*3.6)});
       v.draw(models);frame=requestAnimationFrame(tick);
     };
     frame=requestAnimationFrame(tick);
   }).catch(fail);
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);
   return ()=>{stop=true;cancelAnimationFrame(frame);cleanup();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear)};
 },[g,k,l,route,round]);
 const hold=(c:string)=>({onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);held.current.add(c)},onLostPointerCapture:()=>held.current.delete(c)});
 const job=route?.[score.index]?.action??'rally';
 return <main className="studio expedition">
 <header><button onClick={back}>← Назад</button><div><small>{g.design.title}</small><b>{l?.title??'Победа!'}</b></div><button onClick={()=>toggle(!project)}>Проект</button></header>
 {project&&<aside>{l?.goal}<br/>Активное управление до последней точки · {Math.floor(clock/60)} мин {Math.floor(clock%60)} с<br/>Движение — WASD или стрелки. Действие — пробел.<br/><a href={'/api/studio/'+g.id+'.zip'} download>Скачать ZIP игры</a><br/>RobotExpressive · Tomás Laulhé и Don McCurdy · CC0. Текстуры Poly Haven. Все источники в архиве.</aside>}
 {l?<><div className="studio-field">
 <canvas ref={canvas}/>
 <div className="studio-goal">{status|| (waiting?'Нажми «'+buttons[job]+'»':tasks[job])}
 {ready&&<div><b style={{display:'inline-block',transform:'rotate('+score.bearing+'deg)',fontSize:24}}>↑</b> {score.dist} м · {score.speed} км/ч</div>}</div>
 {waiting&&<button style={{position:'absolute',bottom:20,left:'50%',transform:'translateX(-50%)',background:'#ffda79',color:'#223'}} onClick={()=>{action.current=true}}>{buttons[job]}</button>}
 </div>
 <footer><div><button {...hold('ArrowLeft')}>◀</button> <button {...hold('ArrowRight')}>▶</button></div>
 <div style={{textAlign:'center'}}><small>{k+1}/{g.rooms.length} · Цель {score.index+1}/8</small><br/><button onClick={()=>{try{localStorage.removeItem(checkpoint)}catch{}reset(x=>x+1)}}>Заново</button></div>
 <div style={{display:'grid',gap:4}}><button {...hold('ArrowUp')} style={{background:'#ffda79',color:'#213'}}>{g.design.hero==='Robot'?'Бежать':'Газ'}</button><button {...hold('ArrowDown')}>Тормоз / назад</button></div>
 </footer></>:<article><h2>{g.design.ending}</h2><p>Время управления · {Math.floor(clock/60)} мин {Math.floor(clock%60)} с</p><button onClick={()=>{localStorage.removeItem(key);localStorage.removeItem(checkpoint);set(0)}}>Сыграть заново</button></article>}
 </main>
}
