import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {adjacent,findMatches,hasMove,randomBoard,refillBoard,swapTiles,gridSize,
  placeLayer,type Layer,type TablePlan} from '../../shared/table-game';
import {GameHud} from './GameHud';
import {touchHint} from './input-hint';
import './table-player.css';
import {Crossword} from './Crossword';
import {StoryScene} from './StoryScene';
import {Network,Race,Kitchen} from './ActionBoard';
import {CatchGame} from './CatchGame';

const colors=['#f5ba44','#42d3ab','#a884ff','#fa6c87','#54bafa'];
const gemNames=['Янтарь','Изумруд','Аметист','Рубин','Лазурит'];
const skies:Record<TablePlan['world'],[string,string]>={
  forest:['#214d49','#8aa76d'],garden:['#685193','#d48faa'],space:['#263c93','#db8eac'],
  sea:['#124b79','#50b9bf'],city:['#324775','#a87c9b'],ice:['#3374a0','#b6dded'],
  desert:['#9e583f','#e9b46b'],mountains:['#415a92','#b28ca8']
};
const gemFacets=[
  'M32 17L46 32 32 47 18 32Z','M32 15L47 24 47 40 32 49 17 40 17 24Z',
  'M32 13L44 25 40 46 24 46 20 25Z','M32 16L48 32 32 48 16 32Z',
  'M20 20H44V44H20Z'
];
function Gem({type}:{type:number}) {
  const c=colors[type];
  return <svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M19 4H45L60 19V45L45 60H19L4 45V19Z" fill={c} stroke="#282139" strokeWidth="3"/>
    <path d="M19 4H45L40 15H24ZM4 19L19 4 24 15 15 24ZM45 4L60 19 49 24 40 15Z" fill="#fff" opacity=".55"/>
    <path d="M4 45L19 60 24 49 15 40ZM45 60L60 45 49 40 40 49Z" fill="#18152c" opacity=".35"/>
    <path d="M24 15H40L49 24V40L40 49H24L15 40V24Z" fill={c} stroke="#fff" strokeOpacity=".6" strokeWidth="2"/>
    <path d={gemFacets[type]} fill="#fff" fillOpacity=".29" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5"/>
    <path d="M24 25L31 20" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".8"/>
  </svg>;
}
function Match({round,onDone}:{round:number;onDone:()=>void}) {
  const [board,setBoard]=useState(randomBoard);
  const [selected,setSelected]=useState<number|null>(null);
  const [score,setScore]=useState(0);
  const [moves,setMoves]=useState(0);
  const [message,setMessage]=useState('Выбери две соседние фишки');
  const target=30+round*9;
  function choose(i:number) {
    if(selected===null){setSelected(i);return;}
    if(selected===i){setSelected(null);return;}
    if(!adjacent(selected,i)){setSelected(i);return;}
    let next=swapTiles(board,selected,i), hits=findMatches(next), points=0;
    setSelected(null);
    if(!hits.length){setMessage('Для обмена нужна линия из трёх');return;}
    for(let chain=0;hits.length && chain<20;chain++){
      points+=hits.length;next=refillBoard(next,hits);hits=findMatches(next);
    }
    if(hits.length || !hasMove(next))next=randomBoard();
    setBoard(next);setScore(score+points);setMoves(moves+1);
    setMessage(points>3?'Каскад! +'+points:'Совпадение! +'+points);
    if(score+points>=target)onDone();
  }
  return <><p className="table-tip">{message}</p><div className="table-progress">Фишки {score} / {target} · Ходы {moves}</div>
    <div className="table-grid">{board.map((v,i)=><button key={i} aria-label={gemNames[v]+' '+(i+1)}
      aria-pressed={selected===i} onClick={()=>choose(i)}><Gem type={v}/></button>)}</div></>;
}
function Words({plan,round,onDone}:{plan:TablePlan;round:number;onDone:()=>void}) {
  const word=plan.rounds[round].word!;
  const [letters]=useState(()=>[...word].map((letter,i)=>({letter,i})).reverse());
  const [chosen,setChosen]=useState<number[]>([]);
  const chosenRef=useRef<number[]>([]), dragging=useRef(false);
  const [message,setMessage]=useState('Нажимай буквы по порядку');
  function add(i:number) {
    if(chosenRef.current.includes(i))return;
    const next=[...chosenRef.current,i];chosenRef.current=next;setChosen(next);
    if(next.length===letters.length) {
      if(next.map(n=>letters[n].letter).join('')===word)onDone();
      else {setMessage('Попробуй другой порядок');chosenRef.current=[];setChosen([]);}
    }
  }
  const pos=(i:number)=>{const a=i*Math.PI*2/letters.length-Math.PI/2;return [50+36*Math.cos(a),50+36*Math.sin(a)];};
  return <><p className="table-tip">{plan.rounds[round].hint}</p><p className="table-tip">{message}</p><div className="word-answer">
    {Array.from(word).map((_,i)=><span key={i}>{chosen[i]===undefined?'·':letters[chosen[i]].letter}</span>)}</div>
    <div className="word-ring" onPointerMove={e=>{
      if(!dragging.current)return;
      const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-letter]');
      if(el && e.currentTarget.contains(el)) add(Number(el.dataset.letter));
    }} onPointerUp={()=>{dragging.current=false;}} onPointerCancel={()=>{dragging.current=false;}}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="36" fill="none" stroke="#a078d9" strokeWidth="6"/>
      {chosen.length>1 && <polyline points={chosen.map(i=>pos(i).join(',')).join(' ')} fill="none" stroke="#ffda71" strokeWidth="3"/>}
    </svg>{letters.map(({letter},i)=>{const [x,y]=pos(i);return <button key={i} data-letter={i} aria-pressed={chosen.includes(i)}
      style={{left:x+'%',top:y+'%'}} onPointerDown={e=>{dragging.current=true;e.currentTarget.parentElement?.setPointerCapture(e.pointerId);add(i);}}
      onClick={e=>{if(e.detail===0)add(i);}}>{letter}</button>;})}</div>
    <button className="table-secondary" onClick={()=>{chosenRef.current=[];setChosen([]);}}>Сбросить</button></>;
}
function Stack({round,world,onDone}:{round:number;world:TablePlan['world'];onDone:()=>void}) {
  const goal=5+round*2;
  const [layers,setLayers]=useState<Layer[]>([{x:.5,w:.62}]);
  const [message,setMessage]=useState('Поставь блок над основанием');
  const moving=useRef(.5), movingEl=useRef<SVGGElement>(null), start=useRef(performance.now());
  const base=layers[layers.length-1];
  useEffect(()=>{
    let frame=0;
    const tick=(t:number)=>{
      const direction=layers.length%2?1:-1;
      moving.current=.5+Math.sin((t-start.current)/1000*(1.9+layers.length*.09))* .38*direction;
      if(movingEl.current) movingEl.current.setAttribute('transform','translate('+((moving.current-.5)*270)+' 0)');
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
  },[layers.length]);
  function drop() {
    const placed=placeLayer(base,{x:moving.current,w:base.w});
    if(!placed){setMessage('Блок промахнулся. Попробуй ещё раз');start.current=performance.now();return;}
    const next=[...layers,placed];setLayers(next);start.current=performance.now();
    setMessage(placed.w===base.w?'Отличное совпадение!':'Блок установлен');
    if(next.length>=goal+1)onDone();
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.code==='Space'&&!e.repeat){e.preventDefault();drop();}};
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  function slab(x:number,y:number,w:number,index:number,key:number) {
    const cx=180+(x-.5)*270, half=w*92, depth=half*.48, h=15;
    const c=colors[index%colors.length];
    return <g key={key} stroke="#261d39" strokeOpacity=".25" strokeLinejoin="round">
      <path d={'M '+(cx-half)+' '+y+' L '+cx+' '+(y+depth)+' V '+(y+depth+h)+' L '+(cx-half)+' '+(y+h)+' Z'} fill={c}/>
      <path d={'M '+cx+' '+(y+depth)+' L '+(cx+half)+' '+y+' V '+(y+h)+' L '+cx+' '+(y+depth+h)+' Z'} fill="#292340"/>
      <path d={'M '+cx+' '+(y-depth)+' L '+(cx+half)+' '+y+' '+cx+' '+(y+depth)+' '+(cx-half)+' '+y+' Z'} fill={c}/>
      <path d={'M '+cx+' '+(y-depth)+' L '+(cx+half)+' '+y+' '+cx+' '+(y+depth)+' '+(cx-half)+' '+y+' Z'} fill="#fff" opacity=".18"/>
    </g>;
  }
  const y=330-(layers.length-1)*23;
  return <><p className="table-tip">{message}</p><div className="table-progress">Блоки {layers.length-1} / {goal}</div>
    <svg className="stack-scene" viewBox="0 0 360 390" aria-label="Башня из движущихся блоков">
      <defs><linearGradient id="stackSky" x2="0" y2="1"><stop stopColor={skies[world][0]}/><stop offset="1" stopColor={skies[world][1]}/></linearGradient>
        <pattern id="stackStars" width="57" height="49" patternUnits="userSpaceOnUse"><circle cx="9" cy="13" r="1.5" fill="#fff" opacity=".6"/><path d="M42 32h6m-3-3v6" stroke="#ffdc8d" opacity=".7"/></pattern></defs>
      <rect width="360" height="390" rx="18" fill="url(#stackSky)"/><rect width="360" height="390" fill="url(#stackStars)"/>
      {layers.map((l,i)=>slab(l.x,330-i*23,l.w,i,i))}
      <g ref={movingEl}>{slab(.5,y-63,base.w,layers.length,99)}</g>
    </svg><button className="table-primary" onClick={drop}>Поставить блок</button></>;
}
type TableNavigation={plan:TablePlan;onBack:()=>void;onHome:()=>void};
function HomeButton({onHome}:{onHome:()=>void}) {
  return <button type="button" onClick={onHome}>Вернуться в Игролёт</button>;
}
export function TablePlayer({plan,onBack,onHome}:TableNavigation) {
  const [round,setRound]=useState(0),[done,setDone]=useState(false),[won,setWon]=useState(false);
  const [restart,reset]=useState(0);
  const [fullscreen,setFullscreen]=useState(false);
  const root=useRef<HTMLElement>(null);
  useEffect(()=>{const update=()=>setFullscreen(document.fullscreenElement===root.current);
    document.addEventListener('fullscreenchange',update);return ()=>document.removeEventListener('fullscreenchange',update);},[]);
  async function toggleFullscreen(){
    try {if(document.fullscreenElement) await document.exitFullscreen();else await root.current?.requestFullscreen();} catch {}
  }
  const play=plan.kind==='story'?plan.rounds[round].play:undefined;
  const current=play?{...plan,targetIcon:play.item,targetName:play.item}:plan;
  const worldArt=plan.world==='space'?'orbit':plan.world==='garden'?'forest':plan.world;
  const art=plan.world==='sea'?'reef/scene-'+round%3:worldArt+'/terrain';
  const finish=()=>{setDone(true);if(round===plan.rounds.length-1 || plan.kind==='crossword')setWon(true);};
  const next=()=>{if(won){setRound(0);setWon(false);}else setRound(r=>r+1);setDone(false);};
  return <section ref={root} className={'table-player table-'+plan.kind} style={{'--table-sky':skies[plan.world][0],'--table-horizon':skies[plan.world][1]} as CSSProperties}>
    <GameHud title={plan.title} stage={round+1} stageCount={plan.kind==='crossword'?1:plan.rounds.length}
      hint={plan.rounds[round].hint} mobileHint={touchHint(plan.rounds[round].hint,plan.rounds[round].title+' · Касайся игрового поля')}
      compactHint status={<span className="table-home-wrap"><HomeButton onHome={onHome}/></span>}
      onBack={onBack} onRestart={()=>{reset(r=>r+1);setRound(0);setDone(false);setWon(false);}}
      onFullscreen={toggleFullscreen} fullscreen={fullscreen}/>
    <main style={play?{backgroundImage:'linear-gradient(#12163377,#101533cc),url(/quest-art/storybook/'+art+'.webp)',backgroundSize:'cover',backgroundPosition:'center',minHeight:'100dvh'}:{}} key={restart} className="table-board"><h2>{play&&plan.actorIcon} {plan.rounds[round].title}</h2>
      {done?<div className="table-result"><h2>{won?'Победа!':'Этап завершён!'}</h2><p>{play?.result??plan.goal}</p>
      <button className="table-primary" onClick={next}>{won?'Играть снова':'Следующий этап'}</button></div>:
       play?(
         play.move==='race'?<Race plan={current} round={Math.min(round,2)} onDone={finish}/>:
         play.move==='circuit'||play.move==='courier'?<Network plan={current} round={round} onDone={finish}/>:
         play.move==='catch'?<CatchGame plan={current} round={round} onDone={finish}/>:
         play.move==='match3'?<Match round={round} onDone={finish}/>:
         play.move==='stack'?<Stack round={Math.min(round,2)} world={plan.world} onDone={finish}/>:
         <StoryScene play={play} seed={((plan.seed??0)+round*43)>>>0} onDone={finish}/>
       ):
       plan.kind==='race'?<Race plan={plan} round={round} onDone={finish}/>:
       plan.kind==='recipe'?<Kitchen plan={plan} round={round} onDone={finish}/>:
       plan.kind==='circuit'||plan.kind==='courier'?<Network plan={plan} round={round} onDone={finish}/>:
       plan.kind==='crossword'?<Crossword plan={plan} onDone={finish}/>:
       plan.kind==='catch'?<CatchGame key={round} plan={plan} round={round} onDone={finish}/>:
       plan.kind==='match3'?<Match key={round} round={round} onDone={finish}/>:
       plan.kind==='words'?<Words key={round} plan={plan} round={round} onDone={finish}/>:
       <Stack key={round} round={round} world={plan.world} onDone={finish}/>}
    </main>
  </section>;
}
export function TableIntro({plan,onBack,onHome,onPlay,image}:TableNavigation & {image?:string;onPlay:()=>void}) {
  return <section className={'table-player table-'+plan.kind} style={{'--table-sky':skies[plan.world][0],'--table-horizon':skies[plan.world][1]} as CSSProperties}>
    <header><button onClick={onBack}>← Назад</button><HomeButton onHome={onHome}/></header>
    <main className="table-board"><div className="table-cover">
      {image?<img src={image} alt=""/>:plan.kind==='match3'?colors.map((_,i)=><span key={i}><Gem type={i}/></span>):
       plan.kind==='story'?<span>{plan.actorIcon}　{plan.rounds[0].play?.item}　{plan.rounds.at(-1)?.play?.destination}</span>:
       ['race','recipe','circuit','courier'].includes(plan.kind)?<span>{plan.kind==='circuit'?'⚡':plan.kind==='recipe'?plan.targetIcon:plan.actorIcon}</span>:
       plan.kind==='catch'?<><span>{plan.actorIcon||'🧺'}　{plan.targetIcon||'✨'}</span><b>Лови {plan.targetName||'цель'}</b></>:
       plan.kind==='words'||plan.kind==='crossword'?['С','Л','О','В','А'].map(l=><b key={l}>{l}</b>):
       <svg className="cover-tower" viewBox="0 0 220 130" aria-hidden="true">
         {[0,1,2,3,4].map((i)=>{const w=77-i*8,y=94-i*18,c=colors[i];return <g key={i}>
           <path d={'M '+(110-w)+' '+y+' L 110 '+(y+22)+' V '+(y+36)+' L '+(110-w)+' '+(y+14)+' Z'} fill={c}/>
           <path d={'M 110 '+(y+22)+' L '+(110+w)+' '+y+' V '+(y+14)+' L 110 '+(y+36)+' Z'} fill="#53426f"/>
           <path d={'M 110 '+(y-22)+' L '+(110+w)+' '+y+' L 110 '+(y+22)+' L '+(110-w)+' '+y+' Z'} fill={c} stroke="#ffffff55"/>
         </g>;})}
       </svg>}
    </div><h1>{plan.title}</h1><p>{plan.goal}</p><button className="table-primary" onClick={onPlay}>Играть</button></main>
  </section>;
}
