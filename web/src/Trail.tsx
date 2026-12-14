import {GameHud,GameBackpack} from '../../quest-player/src/GameHud';
import {HintText} from '../../quest-player/src/HintText';
import {FlyingKeyboardLesson} from '../../quest-player/src/FlyingKeyboardLesson';
import {readStick} from '../../shared/walk/walk-game';
import type {PointerEvent} from 'react';
import {useEffect,useRef,useState} from 'react';
import {random,type TrailGame,type Chapter} from '../../shared/trail';
import {gameScene,getArt} from './trail-scene';
import './trail.css';

const types=['memory','pairs','rhythm','order'] as const;
const prompts={memory:'Повтори, как загорались огоньки',pairs:'Открой все одинаковые пары',rhythm:'Нажми, когда искра в зелёной зоне',order:'Нажимай числа от меньшего к большему'};
function Challenge({chapter,n,level,solve}:{chapter:Chapter;n:number;level:number;solve:()=>void}){
 const kind=types[(types.indexOf(chapter.challenge)+n-1)%4];
 const [round,next]=useState(0),[picked,choose]=useState<number[]>([]),[info,say]=useState('');
 const [lit,light]=useState(-1),[show,watch]=useState(kind==='memory'),[replay,again]=useState(0);
 const [miss,mismatch]=useState(false);
 const marker=useRef<HTMLSpanElement>(null),pos=useRef(0);
 const [data]=useState(()=>{
   const rand=random((level+1)*193+n*73);
   const count=level<4?8:12;
   const deck=Array.from({length:count},(_,i)=>kind==='pairs'?i% (count/2):i+1);
   for(let i=deck.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
   return {deck,sequence:Array.from({length:5},()=>Array.from({length:7},()=>Math.floor(rand()*4)))};
 });
 const seq=data.sequence[round].slice(0,3+round+Number(level>4));
 useEffect(()=>{
   if(kind!=='memory'||!show)return;
   let i=0;
   const id=setInterval(()=>{
     if(i>=seq.length*2){watch(false);clearInterval(id);return}
     light(i%2?-1:seq[Math.floor(i/2)]);i++;
   },340);
   return ()=>clearInterval(id);
 },[show,round,replay]);
 useEffect(()=>{
   if(kind!=='rhythm')return;
   let id=0;
   function tick(now:number){
     pos.current=50+47*Math.sin(now*(.002+level*.00009));
     if(marker.current)marker.current.style.left=pos.current+'%';
     id=requestAnimationFrame(tick);
   }
   tick(performance.now());return ()=>cancelAnimationFrame(id);
 },[kind,level]);
 useEffect(()=>{
   if(!miss)return;
   const id=setTimeout(()=>{choose(a=>a.slice(0,-2));mismatch(false)},650);
   return ()=>clearTimeout(id);
 },[miss]);
 function pick(i:number){
   if(show||miss)return;
   say('');
   const a=[...picked,i];
   if(kind==='memory'){
     if(i!==seq[picked.length]){choose([]);watch(true);say('Попробуй ещё раз');return}
     if(a.length===seq.length){
       if(round===2)return solve();
       next(round+1);choose([]);watch(true);return;
     }
   }else if(kind==='order'){
     if(data.deck[i]!==a.length){say('Ищи число '+a.length);return}
     if(a.length===data.deck.length)return solve();
   }else if(kind==='pairs'&&a.length%2===0){
     if(data.deck[i]!==data.deck[picked[picked.length-1]])mismatch(true);
     else if(a.length===data.deck.length)return solve();
   }
   choose(a);
 }
 const target=[33,62,46,74,25][round];
 const icons=['🌙','🌟','🦋','🍓','💎','🌈'];
 return <div className="tr-shade"><section className="tr-card" role="dialog" aria-label="Мини-игра">
 <small>Задание {n} из 3</small><h2>{prompts[kind]}</h2>
 {kind==='rhythm'?<>
   <div className="tr-meter"><i style={{left:target-13+'%'}}/><span ref={marker}/></div>
   <button onClick={()=>{if(Math.abs(pos.current-target)>13){say('Ещё чуть-чуть!');return}say('Точно!');if(round===4)solve();else next(round+1)}}>Поймать · {round}/5</button>
 </>:<div className="tr-grid">
 {(kind==='memory'?[0,1,2,3]:data.deck).map((value,i)=><button key={i} className={lit===i?'shine':''} disabled={show||miss||(kind!=='memory'&&picked.includes(i))} onClick={()=>pick(i)}>
 {kind==='order'?value:kind==='pairs'&&!picked.includes(i)?'?' :icons[value]}</button>)}
 </div>}
 <p aria-live="polite">{info||(kind==='memory'?(show?'Смотри внимательно':'Твой ход')+' · '+(round+1)+'/3 · '+picked.length+'/'+seq.length:'')}</p>
 {kind==='memory'&&<button disabled={show} onClick={()=>{watch(true);again(replay+1);choose([]);say('')}}>Показать ещё раз</button>}
 </section></div>
}
function Prize({name}:{name:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{getArt().then(art=>{
   const a=art.get(name),ctx=ref.current?.getContext('2d');
   if(a&&ctx)ctx.drawImage(a.image,a.x,a.y,a.w,a.h,0,0,96,96);
 })},[name]);
 return <canvas aria-label="Награда" ref={ref} width={96} height={96}/>;
}
export default function Trail({game,back}:{game:TrailGame;back:()=>void}){
 const plan=game.design,key='trail:'+game.id;
 const [level,setLevel]=useState(()=>{try{return Number(localStorage.getItem(key))||0}catch{return 0}});
 const [reset,restart]=useState(0),[gate,ask]=useState(0),[count,score]=useState(0);
 const [finished,finish]=useState(false),[hint,tell]=useState('Загружаем мир…');
 const canvas=useRef<HTMLCanvasElement>(null),scene=useRef<ReturnType<typeof gameScene>|null>(null);
 const keys=useRef(new Set<string>()).current,blocked=useRef(false);
 const chapter=plan.chapters[level];
 const world=useRef<HTMLElement>(null),knob=useRef<HTMLSpanElement>(null);
 const stick=useRef({id:-1,up:false});
 const [full,setFull]=useState(false);
 const [duck,setDuck]=useState(false);
 useEffect(()=>{
   const change=()=>setFull(!!document.fullscreenElement);
   document.addEventListener('fullscreenchange',change);
   return ()=>document.removeEventListener('fullscreenchange',change);
 },[]);
 function stopStick(){
   stick.current={id:-1,up:false};keys.clear();setDuck(false);
   if(knob.current){knob.current.style.left='0';knob.current.style.top='0'}
 }
 function steer(e:PointerEvent<HTMLButtonElement>){
   if(e.type==='pointerdown'&&!blocked.current&&stick.current.id===-1){
     e.currentTarget.setPointerCapture(e.pointerId);stick.current.id=e.pointerId;
   }
   if(e.pointerId!==stick.current.id)return;
   if(e.type!=='pointerdown'&&e.type!=='pointermove')return stopStick();
   const b=e.currentTarget.getBoundingClientRect();
   const dx=(e.clientX-b.left-b.width/2)/(b.width*.34);
   const dy=(e.clientY-b.top-b.height/2)/(b.height*.34);
   const side=matchMedia('(orientation:portrait) and (pointer:coarse)').matches;
   const input=readStick(side?dy:dx,side?-dx:dy,stick.current.up);
   stick.current.up=input.up;
   for(const k of ['left','right','down','up'])keys.delete(k);
   if(input.direction)keys.add(input.direction>0?'right':'left');
   if(input.up)keys.add('up');
   if(input.jump)keys.add('jump');
   if(input.y>.52)keys.add('down');
   setDuck(input.y>.52);
   if(knob.current){
     knob.current.style.left=input.direction*22+'%';
     knob.current.style.top=input.y*22+'%';
   }
 }
 function pause(){stopStick();blocked.current=true}
 function resume(){ask(0);blocked.current=false}
 function begin(i:number){
   try{localStorage.setItem(key,String(i))}catch{}
   setLevel(i);restart(r=>r+1);resume();score(0);finish(false);keys.clear()
 }
 useEffect(()=>{
   let closed=false;
   getArt().then(art=>{
     if(closed)return;
     scene.current=gameScene(canvas.current!,art,plan,level,keys,()=>blocked.current,
       n=>{pause();ask(n)},()=>{pause();finish(true)},tell);
   }).catch(()=>tell('Не загрузились картинки. Обнови страницу'));
   const code=(e:KeyboardEvent)=>({KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',Space:'jump',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'} as Record<string,string>)[e.code];
   function down(e:KeyboardEvent){
     if(!code(e)||blocked.current)return;
     e.preventDefault();if(e.repeat)return;
     keys.add(code(e));if(code(e)==='down')setDuck(true);if(code(e)==='up')keys.add('jump')
   }
   function up(e:KeyboardEvent){if(code(e)==='down')setDuck(false);if(code(e)!=='jump')keys.delete(code(e))}
   const blur=()=>stopStick();
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
   return ()=>{closed=true;scene.current?.stop();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)};
 },[level,reset,plan]);
 const last=level===plan.chapters.length-1;
 return <main ref={world} className="trail bear-quest bear-quest-landscape space-game mira-game">
 <div className="bear-frame"><div className="bear-world space-world">
 <canvas className="tr-land" ref={canvas}/>
 <GameHud stage={level+1} stageCount={plan.chapters.length} title={chapter.title} fullscreen={full}
  onBack={back} onRestart={()=>begin(level)}
  onFullscreen={document.fullscreenEnabled?()=>{void (full?document.exitFullscreen():world.current?.requestFullscreen())?.catch(()=>tell('Полный экран недоступен'))}:undefined}
  hint={<HintText text={chapter.goal}/>}
  status={<GameBackpack slots={[0,1,2].map(i=>count>i?<Prize name={chapter.item}/>:null)}/>}/>
 <button className="bear-stick" aria-label="Джойстик" onPointerDown={steer} onPointerMove={steer}
   onPointerUp={steer} onPointerCancel={steer} onLostPointerCapture={steer}>
   <span ref={knob} className="bear-stick-knob" aria-hidden="true"/>
 </button>
 {!gate&&!finished&&level===0&&<FlyingKeyboardLesson key={reset} crouching={duck}/>}
 <p className="tr-help"><HintText text={hint}/></p>
 {gate>0&&<Challenge chapter={chapter} level={level} n={gate} solve={()=>{scene.current?.solve(gate);score(gate);resume()}}/>}
 {finished&&<div className="tr-shade"><section className="tr-card"><small>★ ★ ★</small><h2>{last?plan.ending:'Глава пройдена!'}</h2>
 <p><a download href={'/api/studio/'+game.id+'.zip'}>Скачать игру</a></p><p>{!last&&plan.chapters[level+1].title}</p><button onClick={()=>begin(last?0:level+1)}>{last?'Сыграть ещё':'Дальше →'}</button><button onClick={back}>В меню</button></section></div>}
 </div></div></main>
}
