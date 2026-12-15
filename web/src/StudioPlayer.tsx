import {useEffect,useRef,useState} from 'react';
import {begin,bits,move,need,ready,solve,stepMs,won,type Campaign} from '../../shared/studio';
import './studio.css';

const instructions={
 survey:'Собери все предметы',relay:'Относи по одному предмету к выходу',
 lights:'Зажги все огни. Повторный шаг гасит огонь',
 pairs:'В каждой паре сначала нечётный номер, затем следующий чётный',
 order:'Пройди точки по порядку номеров',choice:'Выбери любые три точки из четырёх'
};
const arrows=['↑','←','↓','→'];
export default function StudioPlayer({game,back}:{game:Campaign;back:()=>void}){
 const key='igrolet:studio:'+game.id;
 const read=()=>{try{return JSON.parse(localStorage.getItem(key)??'{}')??{}}catch{return {}}};
 const [level,setLevel]=useState(()=>Math.max(0,Math.min(game.rooms.length,Number(read().level)||0)));
 const trace=useRef<string[]>(read().trace??[]);
 const active=useRef(trace.current.join('').length*stepMs);
 const [round,reset]=useState(0);
 const [info,update]=useState({mask:0,cargo:0,at:0});
 const [err,error]=useState(false);
 const [hint,show]=useState('');
 const [loaded,setLoaded]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null);
 const input=useRef(-1),queued=useRef(-1);
 const r=game.rooms[level],ch=r&&game.design.chapters[r.chapter];
 const start=(i:number)=>{input.current=i;queued.current=i;show('')};
 const stop=()=>{input.current=-1};
 const restart=()=>{show('');reset(x=>x+1)};
 useEffect(()=>{
   if(!r)return;
   let moves="";
   let running=true,frame=0,last=0,elapsed=0,d=0,state=begin(r),stage:ReturnType<typeof import('./studio-render').render>|undefined;
   const dirs=[-r.width,-1,r.width,1];
   const index=(e:KeyboardEvent)=>['ArrowUp','ArrowLeft','ArrowDown','ArrowRight','KeyW','KeyA','KeyS','KeyD'].indexOf(e.code)%4;
   const down=(e:KeyboardEvent)=>{if(index(e)>=0){e.preventDefault();if(!e.repeat)start(index(e))}};
   const up=(e:KeyboardEvent)=>{if(index(e)===input.current)stop()};
   const pause=()=>{last=0;stop();queued.current=-1};
   pause();update(state);show('');error(false);setLoaded(false);
   const draw=(now:number)=>{
     if(!running||!stage)return;
     const dt=last?Math.max(0,Math.min(75,now-last)):0;last=now;
     if(!d){
       const dir=dirs[queued.current>=0?queued.current:input.current];queued.current=-1;
       if(dir&&move(r,state,dir)!==state)d=dir;
     }
     if(d&&!document.hidden){
       elapsed+=dt;
       if(elapsed>=stepMs){
         moves+=dirs.indexOf(d);
         state=move(r,state,d);update(state);
         elapsed=0;d=0;
         if(won(r,state)){
           trace.current[level]=moves;active.current=trace.current.join('').length*stepMs;
           try{localStorage.setItem(key,JSON.stringify({level:level+1,trace:trace.current}))}catch{}
           setLevel(level+1);return;
         }
       }
     }
     stage.draw(state,d,elapsed/stepMs);
     frame=requestAnimationFrame(draw);
   };
   import('./studio-render').then(({render})=>{
     if(!running)return;
     stage=render(canvas.current!,game,level,()=>{if(running)error(true)});
     frame=requestAnimationFrame(draw);setLoaded(true);
   }).catch(()=>{if(running)error(true)});
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);
   window.addEventListener('blur',pause);document.addEventListener('visibilitychange',pause);
   return ()=>{running=false;cancelAnimationFrame(frame);stage?.dispose();
     window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);
     window.removeEventListener('blur',pause);document.removeEventListener('visibilitychange',pause)};
 },[level,round,game]);
 const [credits,setCredits]=useState(false);
 const instruction=r&&(ready(r,info)?'Иди к выходу':info.cargo?'Отнеси предмет к выходу':instructions[r.rule]);
 return <main className="studio">
 <header><button onClick={back}>← Назад</button><div><small>{game.design.title}</small><b>{ch?.title??'Победа!'}</b></div>
 <button onClick={()=>setCredits(!credits)}>Проект</button></header>
 {credits&&<aside>{ch&&<p>{ch.goal}</p>}Пробная версия · {game.model} · Babylon.js<br/>
 {game.design.dimension.toUpperCase()} · {game.rooms.length} карт · расчёт от {Math.floor(game.minimumMs/60000)} мин<br/>
 Пройдено в движении {Math.floor(active.current/60000)} мин · нужна проверка<br/>
 <a href={'/api/studio/'+game.id+'.zip'} download>Скачать ZIP игры</a><br/>
 Текстуры Poly Haven CC0. Модели Khronos glTF Samples. Fox — PixelMannen, tomkranis, @AsoboStudio и @scurest, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Все авторы в licenses.json.</aside>}
 {r?<><div className="studio-field" key={level}>
 <canvas ref={canvas}/>
 {r.points.map((_,i)=><span className="studio-pin" key={i}>{i+1}</span>)}<span className="studio-pin end">Выход</span>
 <div className="studio-goal">{err?'Ошибка загрузки 3D или ресурсов':!loaded?'Загружаем мир…':instruction} · {bits(info.mask)}/{need(r)}</div>
 <svg viewBox={'0 0 '+r.width+' '+r.width} aria-label="Карта">
 {Array.from(r.cells,(cell,i)=>cell==='.'?<rect key={i} x={i%r.width} y={Math.floor(i/r.width)} width="1" height="1" fill="#728c97"/>:null)}
 {[...r.points,r.exit,info.at||r.start].map((p,i)=><circle key={i} cx={p%r.width+.5} cy={Math.floor(p/r.width)+.5} r={i>r.points.length?1:.75}
 fill={i>r.points.length?'#4ef':i===r.points.length?'#71ffa8':info.mask&(1<<i)?'#283':'#ffce46'}/>)}
 </svg></div>
 <footer><div><small>Карта {level+1} / {game.rooms.length} · WASD</small><br/>
 <button onClick={restart}>Сначала</button> <button onClick={()=>{
 const delta=solve(r,info.at?info:begin(r))[0];show(arrows[[-r.width,-1,r.width,1].indexOf(delta)]??'');
 }}>Подсказка {hint}</button></div>
 <div className="studio-pad">{arrows.map((a,i)=><button key={a} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);start(i)}} onLostPointerCapture={stop}>{a}</button>)}</div>
 </footer></>:<article><h2>{game.design.ending}</h2><p>Активное движение · {Math.floor(active.current/60000)} мин</p><a download="playtest.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({id:game.id,trace:trace.current}))}>Сохранить прохождение</a> <button onClick={()=>{trace.current=[];active.current=0;localStorage.removeItem(key);setLevel(0)}}>Сыграть заново</button></article>}
 </main>
}
