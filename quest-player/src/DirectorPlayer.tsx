import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { waypoint, directorWaypoint, directorSeed, type DirectorPlan, type DirectorWorld, type DirectorTerrain, type DirectorLandmark } from '../../shared/director';
import { moveAroundSolids, type SolidRect } from '../../shared/solid-motion';
import { characters, textureLibrary, genreLabels } from '../../shared/asset-library';
import { GenrePanel, initialGenreProgress } from './GenrePanel';
import { touchHint } from './input-hint';
import { Crossword } from './Crossword';
import { crosswordLayout } from '../../shared/crossword';
import type { TablePlan } from '../../shared/table-game';
import type { WalkGame } from '../../shared/contracts/game';
import './director-player.css';
import './table-player.css';

const palettes: Record<DirectorWorld, [string,string,string]> = {
  forest:['#a8d8dd','#628d56','#355b42'], garden:['#f5cbdb','#80aa64','#49734c'],
  space:['#181c39','#535778','#272e46'], sea:['#127e98','#38a6a0','#186c79'],
  city:['#b9d1e5','#777c8b','#424f65'], ice:['#b5e5f8','#89b9d0','#477f9f'],
  desert:['#f5c69b','#c79356','#93633d'], mountains:['#abcde8','#789577','#4d6970']
};
const decor: Record<DirectorWorld,string[]> = {
  forest:['nature-kit--tree-oak','nature-kit--plant-bush','nature-kit--rock-largea','nature-kit--mushroom-red','poly-pizza--rock-boulder'],
  garden:['nature-kit--tree-oak','nature-kit--flower-yellowa','nature-kit--flower-purplea','nature-kit--plant-bush','fantasy-town-kit--fountain-round'],
  space:['space-kit--rock-crystals','space-kit--satellitedish','space-kit--gate-simple'],
  sea:['nature-kit--plant-bush','nature-kit--rock-largea','watercraft-kit--boat-row-small','poly-pizza--rock-boulder'],
  city:['kaykit--building_A','kaykit--streetlight','kaykit--car_taxi','kaykit--bench','kaykit--bush','kaykit--firehydrant'],
  ice:['nature-kit--rock-largea','space-kit--rock-crystals','nature-kit--grass','poly-pizza--rock-crystal'],
  desert:['nature-kit--rock-largea','nature-kit--plant-bush','nature-kit--grass','poly-pizza--rock-stone','poly-pizza--rock-boulder'],
  mountains:['nature-kit--rock-largea','nature-kit--tree-oak','nature-kit--grass','poly-pizza--rock-boulder','poly-pizza--rock-medium','poly-pizza--rock-stone']
};
const asset = (name:string) => name.startsWith('kaykit--')
  ? '/director3d/kaykit-city/'+name.slice('kaykit--'.length)+'.gltf'
  : name.startsWith('poly-pizza--')
  ? '/director3d/poly-pizza/'+name.slice('poly-pizza--'.length)+'.glb'
  : '/director3d/'+name+'.glb';
const sidePoints = [4,13,22,32];
const obstacles = [8,17,27];
const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(b,n));
function terrainHeight(kind:DirectorTerrain,x:number,z:number) {
  const hill=Math.sin(x*.29+z*.13)*.38+Math.sin(z*.34-x*.08)*.24;
  switch(kind) {
    case 'rolling_hills':return .35+Math.sin(x*.24)*.72+Math.sin(z*.22+x*.12)*.55;
    case 'mountain_ridge':return clamp((13-z)/26,0,1)*3.2+1.55*Math.exp(-Math.pow((x-Math.sin(z*.12)*3)/11,2))+hill*.42;
    case 'river_valley':{
      const bank=Math.sin(z*.18)*5;
      if(Math.abs(z)<1.3&&Math.abs(x)<3.35)return .22;
      return .25-1.05*Math.exp(-Math.pow((x-bank)/2.75,2))+hill*.18;
    }
    case 'coastal_cliffs':return .26-clamp((x+2)*.105,-.2,2.1)+Math.sin(z*.28)*.16;
    case 'canyon':return .12+Math.max(0,Math.abs(x)-4.5)*.24+Math.sin(z*.28)*.3;
    case 'island_chain':{
      const islands=[[0,10],[-2,5],[0,0],[2,-5],[0,-12]] as const;
      const land=islands.reduce((h,[ix,iz])=>Math.max(h,1.3-clamp(Math.hypot(x-ix,z-iz)/5.7,0,1)*2.1),-1.25);
      return land+hill*.09;
    }
    case 'city_rooftops':return clamp((13-z)/26,0,1)*1.8+Math.max(0,Math.abs(x)-6)*.09;
    case 'dense_forest':return .25+hill*.85+Math.sin(x*.11-z*.16)*.28;
    case 'cave':return -.22+hill*.28+Math.sin(x*.12)*.14;
    default:return hill*.14;
  }
}
function terrainWater(kind:DirectorTerrain,x:number,z:number) {
  if(kind==='river_valley')return Math.abs(x-Math.sin(z*.18)*5)<2.1;
  if(kind==='coastal_cliffs')return x>5.5;
  if(kind==='island_chain')return terrainHeight(kind,x,z)<-.15;
  return false;
}
function chapterTerrain(plan:DirectorPlan,chapter:number):DirectorTerrain {
  return plan.scenes?.[chapter]?.terrain??(['dense_forest','river_valley','mountain_ridge'] as const)[chapter%3];
}
function chapterLandmark(plan:DirectorPlan,chapter:number):DirectorLandmark {
  return plan.scenes?.[chapter]?.landmark??(['giant_tree','bridge','tower'] as const)[chapter%3];
}
function chapterDecor(world:DirectorWorld,terrain:DirectorTerrain):string[] {
  if(terrain==='city_rooftops')return decor.city;
  if(terrain==='mountain_ridge'||terrain==='canyon')return decor.mountains;
  if(terrain==='coastal_cliffs'||terrain==='island_chain')return decor.sea;
  if(terrain==='river_valley')return [...decor.forest,'watercraft-kit--boat-row-small'];
  if(terrain==='cave')return [...decor.mountains,'space-kit--rock-crystals'];
  if(terrain==='rolling_hills')return decor.garden;
  if(terrain==='dense_forest')return decor.forest;
  return decor[world];
}
type Motion = {chapter:number; step:number; x:number; z:number; vx:number;vz:number; sideX:number; y:number; vy:number;
  mode:'3d'|'2d'; paused:boolean; won:boolean; facing:number; heading:number; coins:Set<number>;
  keys:Set<string>; stick:{x:number;y:number}; jump:boolean};

function fresh(flat=false): Motion {
  return {chapter:0,step:0,x:0,z:13,vx:0,vz:0,sideX:0,y:0,vy:0,mode:flat?'2d':'3d',paused:false,won:false,
    facing:1,heading:Math.PI,coins:new Set(),keys:new Set(),stick:{x:0,y:0},jump:false};
}
const heroAsset: Record<DirectorPlan['hero']['shape'],string> = {
  cat:'cube-pets--animal-cat',fox:'quaternius--fox',bear:'cube-pets--animal-polar',raccoon:'mint--cartoon-raccoon',
  rabbit:'cube-pets--animal-bunny',panda:'cube-pets--animal-panda',robot:'quaternius--robot',
  child:'animated-characters-protagonists--adventurer',owl:'cube-pets--animal-penguin',
  frog:'quaternius--frog',dragon:'quaternius--dragon',octopus:'mint--cartoon-octopus'
};
const coins3d = [[-5,-10],[3,0],[-13,3],[8,12]] as const;
const coins2d = [6,15,24,35];
// Average neighbouring vertices across UV seams on organic scenery only.
function softenScenery(root:THREE.Object3D) {
  root.traverse(mesh=>{
    if(!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.SkinnedMesh)return;
    const g=mesh.geometry as THREE.BufferGeometry;
    if(g.userData.softened)return;
    g.userData.softened=true;
    const pos=g.getAttribute('position'),normal=g.getAttribute('normal');
    if(!pos||!normal||pos.count>40000)return;
    const groups=new Map<string,THREE.Vector3>();
    const vertices=Array.from({length:pos.count},(_,i)=>{
      const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(n=>Math.round(n*10000)).join('/');
      const v=groups.get(key)??new THREE.Vector3();
      groups.set(key,v);
      v.add(new THREE.Vector3().fromBufferAttribute(normal,i));
      return v;
    });
    vertices.forEach((sum,i)=>{
      const n=new THREE.Vector3().fromBufferAttribute(normal,i).lerp(sum.normalize(),.68).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    });
    normal.needsUpdate=true;
  });
}
function fitModel(source: THREE.Object3D, height:number) {
  const model=clone(source);
  const box=new THREE.Box3().setFromObject(model);
  const size=box.getSize(new THREE.Vector3());
  const center=box.getCenter(new THREE.Vector3());
  // Flat fountains and terrain pieces can be much wider than their height.
  const scale=Math.min(height/Math.max(size.y,0.001),height*1.35/Math.max(size.x,size.z,0.001));
  model.scale.multiplyScalar(scale);
  model.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
  const group=new THREE.Group();
  group.add(model);
  group.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true;}});
  return group;
}
function rng(seed:number) {
  let n=seed|0;
  return () => {n=(Math.imul(n,1664525)+1013904223)|0; return (n>>>0)/4294967296;};
}
const actionLabel = {search:'Осмотреть',collect:'Взять',deliver:'Передать',activate:'Включить',visit:'Прибыть',
  align:'Настроить',time:'Поймать момент'};

// Older saved games sometimes put crossword answers in the scene hints.
function savedCrossword(plan:DirectorPlan, chapter:number):TablePlan|null {
  const tasks=plan.chapters[chapter].tasks;
  const rounds=tasks.flatMap(t=>{
    const word=t.hint.match(/(?<![А-ЯЁ])[А-ЯЁ]{3,8}(?![А-ЯЁ])/u)?.[0];
    if(!word)return [];
    const clue=t.hint.match(/^[^.!?]*\?/u)?.[0]??t.name;
    return [{title:t.name,hint:clue,word}];
  });
  if(rounds.length!==3||!crosswordLayout(rounds.map(r=>r.word)))return null;
  return {format:'table-v1',kind:'crossword',world:plan.world,title:plan.chapters[chapter].title,
    goal:'Заполни пересекающиеся слова',rounds};
}

function SignalPuzzle({seed,onSolved}:{seed:number;onSolved:()=>void}){
  const [pattern]=useState(()=>{const random=rng(seed);return Array.from({length:3+seed%3},()=>Math.floor(random()*4));});
  const [beat,show]=useState(0),[index,advance]=useState(0);
  const ready=beat>=pattern.length*2;
  useEffect(()=>{
    if(ready)return;
    const timer=setTimeout(()=>show(t=>t+1),beat%2?190:680);
    return ()=>clearTimeout(timer);
  },[beat,ready]);
  function replay(){show(0);advance(0);}
  return <><p>{ready?'Повтори сигнал · '+index+' / '+pattern.length:'Запомни порядок вспышек'}</p>
    <div>{['☀','☾','✦','☁'].map((s,i)=><button key={i} disabled={!ready}
      style={{fontSize:24,margin:3,background:!ready&&beat%2===0&&pattern[beat/2]===i?'#ffcd49':'#443d68',color:'white',opacity:1}}
      onClick={()=>{if(i!==pattern[index])replay();else if(index+1===pattern.length)onSolved();else advance(index+1);}}>{s}</button>)}</div>
    <button onClick={replay}>Повторить сигнал</button></>;
}
function PuzzlePanel({kind,title,hint,onSolved,onClose,seed}: {seed:number;kind:'align'|'time'|'search';title:string;hint:string;onSolved:()=>void;onClose:()=>void}) {
  const [turn,setTurn]=useState(1+seed%3);
  const [miss,setMiss]=useState(false);
  const [phase,setPhase]=useState(0);
  const phaseRef=useRef(0);
  useEffect(()=>{
    if(kind!=='time') return;
    let frame=0;const start=performance.now();
    const tick=(now:number)=>{
      const t=((now-start)%2200)/1100;
      const p=t<=1?t:2-t;
      phaseRef.current=p;setPhase(p);frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
  },[kind]);
  function check() {
    if(kind==='align'?turn===0:phaseRef.current>=.4 && phaseRef.current<=.65) onSolved();
    else setMiss(true);
  }
  return <div className="director-overlay"><div className="director-puzzle" role="dialog" aria-modal="true"
    aria-label={kind==='search'?'Сигнал':kind==='align'?'Настройка механизма':'Точное время'}>
    <h2>{title || (kind==='align'?'Совмести метки':'Поймай момент')}</h2>
    {kind==='search'?<SignalPuzzle seed={seed} onSolved={onSolved}/>:kind==='align' ? <>
      <p>{hint || 'Поворачивай стрелку, пока она не укажет на нужную метку'}</p>
      <div className="director-dial" aria-hidden="true"><i style={{transform:`rotate(${turn*90}deg)`}}/></div>
      <button onClick={()=>{setTurn(t=>(t+1)%4);setMiss(false);}}>Повернуть</button>
      <button onClick={check}>Проверить</button>
    </> : <>
      <p>{hint || 'Останови маятник в золотой зоне, чтобы продолжить'}</p>
      <div className="director-meter"><i style={{left:`${phase*100}%`}}/></div>
      <button onClick={check}>Остановить</button>
    </>}
    {miss && <p role="status">Попробуй ещё раз</p>}
    <button onClick={onClose}>Назад</button>
  </div></div>;
}

export function DirectorPlayer({game,onBack,onHome}: {game:WalkGame; onBack:()=>void; onHome?:()=>void}) {
  const plan=game.director as DirectorPlan;
  const storySummary=[plan.title,plan.goal,plan.win,...plan.chapters.flatMap(c=>[c.title,...c.tasks.flatMap(t=>[t.name,t.hint])])].join(' ');
  const stationScene=/вокзал|перрон|станци[яи]|поезд|железн.{0,10}дорог|час(?:ы|ов|ам|ах)/iu.test(storySummary);
  const threeCanvas=useRef<HTMLCanvasElement>(null);
  const sideCanvas=useRef<HTMLCanvasElement>(null);
  const flatFormat=plan.format==='director-flat-v1'||plan.format==='director-flat-v2';
  const motion=useRef<Motion>(fresh(flatFormat));
  const [view,setView]=useState({chapter:0,step:0,mode:(flatFormat?'2d':'3d') as '3d'|'2d',near:false,paused:false,won:false,
    coins:0,carrying:false,distance:0,angle:0});
  const [stick,setStick]=useState({x:0,y:0});
  const [puzzle,setPuzzle]=useState<'align'|'time'|'search'|null>(null);
  const puzzleRef=useRef<'align'|'time'|'search'|null>(null);
  const [genreOpen,setGenreOpen]=useState(false);
  const genreOpenRef=useRef(false);
  const [crossword,setCrossword]=useState<TablePlan|null>(null);
  const crosswordRef=useRef(false);
  const [genreProgress,setGenreProgress]=useState(initialGenreProgress);
  const stickId=useRef<number|null>(null);
  const orbitYaw=useRef(0),orbitPitch=useRef(.5),orbitPointer=useRef<number|null>(null);
  const orbitLast=useRef({x:0,y:0});
  const sync=()=>{
    const m=motion.current;
    const target=m.mode==='3d'?directorWaypoint(Math.min(m.step,3),plan,m.chapter):null;
    const near=m.mode==='3d' ? Math.hypot(m.x-target!.x,m.z-target!.z)<2.1
      : Math.abs(m.sideX-sidePoints[Math.min(m.step,3)])<1.6 && m.y<1.6;
    const dx=m.mode==='3d'?target!.x-m.x:sidePoints[Math.min(m.step,3)]-m.sideX;
    const dz=m.mode==='3d'?target!.z-m.z:0;
    const next={chapter:m.chapter,step:m.step,mode:m.mode,near,paused:m.paused,won:m.won,
      coins:m.coins.size,carrying:plan.chapters[m.chapter].tasks.slice(0,m.step).reduce((held,t)=>
        t.kind==='collect'?true:t.kind==='deliver'?false:held,false),
      distance:Math.round(Math.hypot(dx,dz)),angle:Math.round((Math.atan2(dx,-dz)+orbitYaw.current)*12/Math.PI)*15};
    setView(prev=>Object.keys(next).every(k=>prev[k as keyof typeof prev]===next[k as keyof typeof next])?prev:next);
  };
  function interact() {
    const m=motion.current;
    if(m.paused || m.won || puzzleRef.current || genreOpenRef.current || crosswordRef.current) return;
    const p=directorWaypoint(m.step,plan,m.chapter);
    const near=m.mode==='3d'?Math.hypot(m.x-p.x,m.z-p.z)<2.1:
      Math.abs(m.sideX-sidePoints[m.step])<1.6 && m.y<1.6;
    if(!near) return;
    const saved=m.step>0?savedCrossword(plan,m.chapter):null;
    if(saved){crosswordRef.current=true;setCrossword(saved);return;}
    const kind=plan.chapters[m.chapter].tasks[m.step].kind;
    // Timing/alignment tasks are the actual interaction for clock stories, not a generic genre panel.
    if(m.mode==='2d'&&(kind==='align'||kind==='time'||(kind==='search'&&plan.genre==='explore'))) {puzzleRef.current=kind;setPuzzle(kind);return;}
    if(plan.genre && plan.genre!=='explore' && (plan.genre!=='rpg' || m.step===3)) {
      genreOpenRef.current=true;setGenreOpen(true);return;
    }
    finishInteraction();
  }
  function finishInteraction() {
    const m=motion.current;
    puzzleRef.current=null;setPuzzle(null);genreOpenRef.current=false;setGenreOpen(false);
    if(m.step===3) {m.paused=true; if(m.chapter===2) m.won=true;}
    else m.step++;
    sync();
  }
  const interactRef=useRef(interact);
  interactRef.current=interact;
  function nextChapter() {
    const m=motion.current;
    if(m.won) {const mode=m.mode; motion.current={...fresh(),mode};setGenreProgress(initialGenreProgress());}
    else {m.chapter++;m.step=0;m.x=0;m.z=13;m.vx=0;m.vz=0;m.sideX=0;m.y=0;m.vy=0;m.paused=false;}
    sync();
  }
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{
      if(genreOpenRef.current || puzzleRef.current || crosswordRef.current) return;
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','w','a','s','d','e','ц','ф','ы','в','у'].includes(e.key)) e.preventDefault();
      const key=e.key.toLowerCase();
      motion.current.keys.add(key);
      if(!e.repeat && (key==='e'||key==='у')) interactRef.current();
      if(!e.repeat && key===' ') motion.current.jump=true;
    };
    const up=(e:KeyboardEvent)=>motion.current.keys.delete(e.key.toLowerCase());
    const blur=()=>{motion.current.keys.clear();motion.current.stick={x:0,y:0};setStick({x:0,y:0});};
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
    return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);};
  },[]);
  useEffect(()=>{
    const canvas=threeCanvas.current!, flat=sideCanvas.current!;
    let renderer:THREE.WebGLRenderer|undefined, scene:THREE.Scene|undefined, camera:THREE.PerspectiveCamera|undefined;
    let hero:THREE.Group|undefined, beacon:THREE.Group|undefined, goalProp:THREE.Group|undefined, alive=true, frame=0, previous=0;
    let mixer:THREE.AnimationMixer|undefined, activeClip:THREE.AnimationAction|undefined;
    const clips:Record<string,THREE.AnimationAction>={};
    const findClip=(names:string[])=>names.map(n=>Object.entries(clips).find(([key])=>key===n||key.endsWith('_'+n))?.[1]).find(Boolean);
    let walk:THREE.AnimationAction|undefined,idle:THREE.AnimationAction|undefined,jump:THREE.AnimationAction|undefined;
    let propStep=-1, stride=0, pace=0, landing=0, airborne=false, travelled=0;
    const coinMeshes:THREE.Mesh[]=[];
    const solids:SolidRect[]=[];
    const goalSolids:SolidRect[]=[];
    let loadedModels=false, loadTimeout=0, slowSeconds=0, slowFrames=0;
    let owned:THREE.BufferGeometry[]=[];
    const mats:THREE.Material[]=[];
    const textures:THREE.Texture[]=[];
    const background=new Image(), portrait=new Image(), sheet=new Image(), platformArt=new Image();
    const hasCoins=/монет|coin/iu.test(storySummary);
    const landscape=chapterTerrain(plan,view.chapter),landmark=chapterLandmark(plan,view.chapter);
    background.src=game.stages[0].background;
    if(game.hero.portrait) portrait.src=game.hero.portrait;
    sheet.src=game.hero.walkSheet;
    if(game.stages[0].platform) platformArt.src=game.stages[0].platform.image;
    const [sky,ground,dark]=palettes[plan.world];
    const fallback=()=>{motion.current.mode='2d';sync();};
    const lostContext=(e:Event)=>{e.preventDefault();fallback();};
    canvas.addEventListener('webglcontextlost',lostContext);
    try {
      if(flatFormat) throw Error('2D selected');
      renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.2;
      scene=new THREE.Scene();
      scene.background=new THREE.Color(sky);
      scene.fog=plan.world==='sea'?new THREE.FogExp2('#1689a7',.041):new THREE.Fog(sky,landscape==='cave'?20:35,landscape==='cave'?52:78);
      camera=new THREE.PerspectiveCamera(42,1,0.1,100);
      scene.add(new THREE.HemisphereLight('#fff0d6','#66849b',2.2));
      const sun=new THREE.DirectionalLight('#fff1d2',3);
      sun.position.set(-12,23,10);sun.castShadow=true;
      sun.shadow.mapSize.set(1024,1024);
      Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:65});
      sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.035;scene.add(sun);
      const mesh=(g:THREE.BufferGeometry,c:string)=>{
        owned.push(g);const mat=new THREE.MeshStandardMaterial({color:c,roughness:.88});mats.push(mat);
        const o=new THREE.Mesh(g,mat);o.receiveShadow=true;return o;
      };
      const surround=mesh(new THREE.PlaneGeometry(180,180),landscape==='island_chain'?'#146b83':dark);
      surround.rotation.x=-Math.PI/2;surround.position.y=-.8;scene.add(surround);
      const floor=mesh(new THREE.BoxGeometry(44,3.8,44),dark);floor.position.y=-2.7;scene.add(floor);
      const tile=document.createElement('canvas');tile.width=256;tile.height=256;
      const paint=tile.getContext('2d');
      if(paint) {
        paint.fillStyle=ground;paint.fillRect(0,0,256,256);
        const noise=rng(43);
        for(let i=0;i<12000;i++) {
          paint.fillStyle=i%3===0?dark:sky;paint.globalAlpha=.05+noise()*.13;
          paint.fillRect(noise()*256,noise()*256,1+noise()*3,1+noise()*2);
        }
        const texture=new THREE.CanvasTexture(tile);textures.push(texture);
        texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
        texture.repeat.set(7,6);
        const segments=48,positions:number[]=[],indices:number[]=[];
        for(let iz=0;iz<=segments;iz++) for(let ix=0;ix<=segments;ix++) {
          const x=-20+ix*40/segments,z=-20+iz*40/segments;
          positions.push(x,terrainHeight(landscape,x,z),z);
          if(ix<segments&&iz<segments){const a=iz*(segments+1)+ix;indices.push(a,a+segments+1,a+1,a+1,a+segments+1,a+segments+2);}
        }
        const terrainGeo=new THREE.BufferGeometry();terrainGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
        terrainGeo.setIndex(indices);terrainGeo.computeVertexNormals();owned.push(terrainGeo);
        const surface=mesh(terrainGeo,'#ffffff');
        (surface.material as THREE.MeshStandardMaterial).map=texture;
        scene.add(surface);
        if(plan.textureId) {
          const entry=textureLibrary[plan.textureId], loader=new THREE.TextureLoader();
          const apply=(kind:'color'|'normal'|'roughness',file:string)=>{
            const map=loader.load('/director3d/textures/'+file,loaded=>{
              if(!alive) {loaded.dispose();return;}
              loaded.wrapS=loaded.wrapT=THREE.RepeatWrapping;loaded.repeat.set(8,8);
              loaded.anisotropy=Math.min(4,renderer?.capabilities.getMaxAnisotropy()??1);
              const material=surface.material as THREE.MeshStandardMaterial;
              if(kind==='color') {loaded.colorSpace=THREE.SRGBColorSpace;material.map=loaded;if(plan.world==='sea')material.color.set('#60dce7');}
              else if(kind==='normal') {material.normalMap=loaded;material.normalScale.set(.42,.42);}
              else material.roughnessMap=loaded;
              material.needsUpdate=true;
            },undefined,()=>{});
            textures.push(map);
          };
          apply('color',entry.color);apply('normal',entry.normal);
          if('roughness' in entry && typeof entry.roughness==='string')apply('roughness',entry.roughness);
        }
      }
      // Fine, seeded surface flecks and a winding path keep the ground readable at a distance.
      const random=rng(219);
      for(let i=0;i<110;i++){
        const x=random()*39-19.5,z=random()*33-16.5;
        const dot=mesh(new THREE.CircleGeometry(.025+random()*.085,5),i%2?dark:ground);
        dot.rotation.x=-Math.PI/2;dot.position.set(x,terrainHeight(landscape,x,z)+.018,z);scene.add(dot);
      }
      const waterMat=new THREE.MeshStandardMaterial({color:landscape==='island_chain'?'#36c1d5':'#3aaebb',roughness:.2,metalness:.18,transparent:true,opacity:.82,emissive:'#0b5767',emissiveIntensity:.18,side:THREE.DoubleSide});mats.push(waterMat);
      const addWater=(geometry:THREE.BufferGeometry)=>{owned.push(geometry);const water=new THREE.Mesh(geometry,waterMat);water.receiveShadow=true;scene!.add(water);};
      if(landscape==='river_valley') {
        const verts:number[]=[],faces:number[]=[];for(let i=0;i<=80;i++){const z=-20+i*.5,cx=Math.sin(z*.18)*5;verts.push(cx-2.08,-.42,z,cx+2.08,-.42,z);if(i<80){const a=i*2;faces.push(a,a+2,a+1,a+1,a+2,a+3);}}
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(faces);geo.computeVertexNormals();addWater(geo);
      } else if(landscape==='coastal_cliffs'||landscape==='island_chain') {
        const water=new THREE.Mesh(new THREE.PlaneGeometry(42,42),waterMat);owned.push(water.geometry);
        water.rotation.x=-Math.PI/2;water.position.set(landscape==='coastal_cliffs'?15:-1,-.82,0);scene.add(water);
      }
      const landmarkGroup=new THREE.Group();
      const stone=plan.world==='ice'?'#9ac7d9':plan.world==='sea'?'#587984':plan.world==='desert'?'#bb8259':'#786d69';
      const wood='#8b5636',gold='#ffd46d';
      const part=(geo:THREE.BufferGeometry,color:string,x:number,y:number,z:number,emissive?:string)=>{
        const o=mesh(geo,color);o.position.set(x,y,z);if(emissive){const mat=o.material as THREE.MeshStandardMaterial;mat.emissive.set(emissive);mat.emissiveIntensity=.65;}landmarkGroup.add(o);return o;
      };
      if(landmark==='tower') {
        // Loaded from the bundled CC0 Poly Pizza collection below.
      } else if(landmark==='lighthouse'||landmark==='windmill'||landmark==='observatory') {
        const tall=landmark==='lighthouse'?5.2:landmark==='observatory'?3.2:4.1;
        part(new THREE.CylinderGeometry(.8,.98,tall,10),landmark==='lighthouse'?'#f0d7a4':stone,0,tall/2,0);
        part(new THREE.ConeGeometry(1.13,1.3,10),landmark==='windmill'?'#a95338':stone,0,tall+.54,0);
        if(landmark==='lighthouse')part(new THREE.BoxGeometry(1.3,.28,1.3),gold,0,tall-.15,0,'#ffb22c');
        if(landmark==='observatory')part(new THREE.SphereGeometry(.9,12,8,0,Math.PI*2,0,Math.PI/2),'#52677f',0,tall,0);
        if(landmark==='windmill')for(let a=0;a<4;a++){const blade=part(new THREE.BoxGeometry(.2,2.2,.1),'#eee0bd',0,tall*.75,0);blade.rotation.z=a*Math.PI/2;}
      } else if(landmark==='bridge') {
        for(let i=0;i<9;i++)part(new THREE.BoxGeometry(.74,.16,2.6),i%2?wood:'#b1845a',-3.1+i*.78,.22,0);
        for(const x of [-3.15,3.15]){part(new THREE.BoxGeometry(.18,.75,2.8),wood,x,.56,0);}
      } else if(landmark==='waterfall') {
        part(new THREE.BoxGeometry(3.2,4.4,.28),'#51c7dc',0,2.2,0,'#1c9db8');
        part(new THREE.BoxGeometry(4,.3,.6),stone,0,4.35,0);
      } else if(landmark==='cave_entrance'||landmark==='crystal_cavern') {
        part(new THREE.TorusGeometry(1.75,.48,7,14,Math.PI),stone,0,1.1,0);
        part(new THREE.CircleGeometry(1.48,18),'#102332',0,1.0,-.08);
        if(landmark==='crystal_cavern')for(let i=0;i<4;i++){const crystal=part(new THREE.OctahedronGeometry(.55-i*.06,0),'#55dcf0',-1+i*.66,.85+(i%2)*.35,.2,'#19a8d0');crystal.scale.y=1.8;}
      } else if(landmark==='giant_tree') {
        part(new THREE.CylinderGeometry(.55,.88,3.5,9),wood,0,1.75,0);
        for(const [x,y,z,s] of [[0,3.8,0,1.7],[-.9,3.2,.15,1],[.85,3.25,-.2,1.1],[.15,4.8,0,.95]] as const)part(new THREE.IcosahedronGeometry(s,1),'#477f49',x,y,z);
      } else if(landmark==='ruins') {
        for(const x of [-2,0,2])part(new THREE.CylinderGeometry(.3,.4,3.4,8),stone,x,1.7,0);
        part(new THREE.BoxGeometry(5,.55,.72),stone,0,3.55,0);
      } else if(landmark==='floating_island') {
        part(new THREE.CylinderGeometry(2.2,.35,1.8,7),stone,0,1.25,0);
        part(new THREE.CylinderGeometry(2.15,2.15,.35,9),ground,0,2.28,0);
        part(new THREE.IcosahedronGeometry(.58,0),'#4a8250',-.65,2.75,.2);
      } else if(landmark==='village'||landmark==='watermill'||landmark==='camp') {
        if(landmark==='camp')part(new THREE.ConeGeometry(1.65,2.5,4), '#d69d63',0,1.25,0);
        else {part(new THREE.BoxGeometry(2.8,2.3,2.3),landmark==='watermill'?'#826149':'#cfac78',0,1.15,0);
          part(new THREE.ConeGeometry(2.2,1.35,4),'#964d39',0,2.95,0);
          if(landmark==='watermill'){const wheel=part(new THREE.TorusGeometry(1.05,.12,6,12),wood,1.7,1.05,.2);wheel.rotation.y=Math.PI/2;}}
      } else if(landmark==='shipwreck') {
        part(new THREE.ConeGeometry(1.5,3.2,5),wood,0,1.15,0);part(new THREE.BoxGeometry(.2,3.7,.18),'#e2d2ad',0,3,0);
        const sail=part(new THREE.PlaneGeometry(2.1,1.9),'#eee0bd',.65,3.25,0);sail.rotation.y=-.2;
      }
      if(landmarkGroup.children.length){const target=directorWaypoint(3,plan,view.chapter),lx=landmark==='bridge'?0:clamp(target.x+(target.x>6?-5:5),-15,15),lz=landmark==='bridge'?0:clamp(target.z+2,-16,16);
        landmarkGroup.position.set(lx,landmark==='bridge'?0:terrainHeight(landscape,lx,lz),lz);landmarkGroup.scale.setScalar(1.05);scene.add(landmarkGroup);}
      const ringMat=new THREE.MeshStandardMaterial({color:'#ffdc75',emissive:'#ff9d24',emissiveIntensity:1.3});
      mats.push(ringMat);beacon=new THREE.Group();
      const ringGeo=new THREE.TorusGeometry(.8,.055,8,40);owned.push(ringGeo);
      const ring=new THREE.Mesh(ringGeo,ringMat);ring.rotation.x=Math.PI/2;ring.position.y=.045;beacon.add(ring);
      const gemGeo=new THREE.OctahedronGeometry(.36);owned.push(gemGeo);
      const gem=new THREE.Mesh(gemGeo,ringMat);gem.position.y=1.4;beacon.add(gem);scene.add(beacon);
      const routePoints=[new THREE.Vector3(0,terrainHeight(landscape,0,13),13),...[0,1,2,3].map(i=>{
        const p=directorWaypoint(i,plan,view.chapter);return new THREE.Vector3(p.x,terrainHeight(landscape,p.x,p.z),p.z);
      })];
      const curve=new THREE.CatmullRomCurve3(routePoints);
      if(stationScene) {
        const railMat=new THREE.MeshStandardMaterial({color:'#39414b',metalness:.72,roughness:.48});mats.push(railMat);
        const tieMat=new THREE.MeshStandardMaterial({color:'#594238',roughness:.9});mats.push(tieMat);
        for(const x of [-.78,.78]) {const rail=new THREE.Mesh(new THREE.BoxGeometry(.13,.12,34),railMat);rail.position.set(x,.12,0);rail.castShadow=true;scene.add(rail);}
        for(let z=-16;z<=16;z+=1.25) {const tie=new THREE.Mesh(new THREE.BoxGeometry(2.15,.12,.22),tieMat);tie.position.set(0,.09,z);tie.castShadow=true;scene.add(tie);}
        const platformMat=new THREE.MeshStandardMaterial({color:'#777c82',roughness:.92});mats.push(platformMat);
        for(const x of [-3.1,3.1]) {const platform=new THREE.Mesh(new THREE.BoxGeometry(2.1,.42,35),platformMat);platform.position.set(x,-.1,0);platform.receiveShadow=true;scene.add(platform);}
      }
      const verts:number[]=[], indices:number[]=[];
      for(let i=0;i<=120;i++){
        const t=i/120,p=curve.getPoint(t),dir=curve.getTangent(t),width=.72+Math.sin(i*.53)*.09;
        const lx=p.x-dir.z*width,lz=p.z+dir.x*width,rx=p.x+dir.z*width,rz=p.z-dir.x*width;
        verts.push(lx,terrainHeight(landscape,lx,lz)+.035,lz,rx,terrainHeight(landscape,rx,rz)+.035,rz);
        if(i<120){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
      }
      const trailGeo=new THREE.BufferGeometry();
      trailGeo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
      trailGeo.setIndex(indices);trailGeo.computeVertexNormals();owned.push(trailGeo);
      const trailMat=new THREE.MeshStandardMaterial({color:new THREE.Color(ground).lerp(new THREE.Color(stationScene?'#454c52':'#d9ad77'),stationScene ? .24 : .58),
        roughness:1,side:THREE.DoubleSide});
      mats.push(trailMat);const trail=new THREE.Mesh(trailGeo,trailMat);trail.receiveShadow=true;trail.visible=!stationScene&&plan.world!=='sea';scene.add(trail);
      const coinGeo=new THREE.CylinderGeometry(.24,.24,.065,24);owned.push(coinGeo);
      for(const [x,z] of (hasCoins?coins3d:[])) {
        const coin=new THREE.Mesh(coinGeo,ringMat);coin.position.set(x,terrainHeight(landscape,x,z)+.55,z);
        coin.castShadow=true;scene.add(coin);coinMeshes.push(coin);
      }
      const loader=new GLTFLoader();
      const heroModel=plan.heroAsset ? characters[plan.heroAsset].file
        : heroAsset[plan.hero.shape] ?? characters.adventurer.file;
      const decorNames=chapterDecor(plan.world,landscape);
      const cityScene=decorNames.some(name=>name.startsWith('kaykit--'));
      const towerModel=landmark==='tower'?'poly-pizza--watch-tower':null;
      const names=[...decorNames,...(stationScene?['tevy--railway-station']:[]),...(towerModel?[towerModel]:[])];
      const targetScene=scene;
      // The player must exist even if a decorative model or its texture fails.
      const attachHero=(model:Awaited<ReturnType<GLTFLoader['loadAsync']>>)=>{
        if(!alive)return;
        hero=fitModel(model.scene,1.55);
        const m=motion.current;
        hero.position.set(m.x,terrainHeight(landscape,m.x,m.z)+m.y,m.z);
        hero.visible=true;
        if(model.animations.length) {
          mixer=new THREE.AnimationMixer(hero);
          for(const clip of model.animations) clips[clip.name.toLowerCase().replace(/[^a-z]+/g,'_')]=mixer.clipAction(clip);
        }
        walk=findClip(['walk','walking','swimming_normal','swim','flying','fly','run','running','sprint']);
        idle=findClip(['idle','standing','hover','float','flying','swimming_normal','static']);
        jump=findClip(['jump','walkjump','jump_toidle']);
        targetScene.add(hero);loadedModels=true;window.clearTimeout(loadTimeout);
      };
      loadTimeout=window.setTimeout(()=>{if(alive&&!hero)fallback();},12000);
      void loader.loadAsync(asset(heroModel)).catch(()=>loader.loadAsync(asset(characters.adventurer.file)))
        .then(attachHero).catch(()=>{if(alive)fallback();});
      void Promise.all(names.map(n=>loader.loadAsync(asset(n)))).then(models=>{
        if(!alive) return;
        const random=rng(directorSeed(plan)+view.chapter*301);
        decorNames.forEach((name,i)=>{
          if(name.startsWith('nature-kit--') || name.endsWith('--tree'))softenScenery(models[i].scene);
        });
        const samples=curve.getPoints(90);
        if(towerModel) {
          const towerIndex=decorNames.length+(stationScene?1:0);
          const tower=fitModel(models[towerIndex].scene,5.2);
          const target=directorWaypoint(3,plan,view.chapter);
          const tx=clamp(target.x+(target.x>6?-5:5),-15,15),tz=clamp(target.z+2,-16,16);
          tower.position.set(tx,terrainHeight(landscape,tx,tz),tz);tower.updateMatrixWorld(true);targetScene.add(tower);
        }
        if(stationScene) {
          const station=fitModel(models[decorNames.length].scene,5.5);
          station.position.set(-10,terrainHeight(landscape,-10,-13.7),-13.7);station.rotation.y=Math.PI/2;station.updateMatrixWorld(true);targetScene.add(station);
          const stationBox=new THREE.Box3().setFromObject(station);
          solids.push({minX:stationBox.min.x,maxX:stationBox.max.x,minZ:stationBox.min.z,maxZ:stationBox.max.z});
        }
        const cityLayout=[0,4,0,1,3,5,0,2,4,0,1,5,0,3,4,0,2,1,5,0,3,4,0,2];
        for(let i=0;i<(cityScene?cityLayout.length:110);i++) {
          let x=random()*38-19,z=random()*32-16;
          if(cityScene) {
            const side=i%2===0?-1:1, row=Math.floor(i/2);
            if(row<7) { x=side*17.2;z=-15+row*5; }
            else { x=-14+((row-7)%7)*4.65;z=side*17.2; }
          }
          if(terrainWater(landscape,x,z))continue;
          // Keep the path and the camera's immediate foreground clear.
          if(samples.some(p=>Math.hypot(p.x-x,p.z-z)<1.9)) continue;
          const which=cityScene?cityLayout[i]:i%decorNames.length;
          const low=plan.world==='garden'||plan.world==='sea';
          if(low && which===models.length-2 && i%5!==0) continue;
          const tree=decorNames[which].includes('tree-oak');
          const cityHeight=decorNames[which].includes('building_')?5.8
            :decorNames[which].includes('streetlight')?3.2
            :decorNames[which].includes('car_')?1.15
            :decorNames[which].includes('bench') ? .72
            :decorNames[which].includes('firehydrant') ? .9 : .85;
          const height=cityScene?cityHeight:tree ? (Math.abs(x)>15||Math.abs(z)>13 ? 2.8+random()*1.7 : 1.8)
            : low ? (which===models.length-2?1.3:.32+random()*.55)
            : which===0?1.5+random()*1.8:.45+random()*.8;
          const obj=fitModel(models[which].scene,height);
          obj.position.set(x,terrainHeight(landscape,x,z),z);obj.rotation.y=random()*Math.PI*2;
          obj.updateMatrixWorld(true);
          const box=new THREE.Box3().setFromObject(obj);
          const solid={minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z};
          const margin=.7;
          if([0,1,2,3].some(i=>{
            const p=directorWaypoint(i,plan,view.chapter);
            return p.x+2.2>=solid.minX-1 && p.x+2.2<=solid.maxX+1 &&
              p.z>=solid.minZ-1 && p.z<=solid.maxZ+1;
          })) continue;
          if(samples.some(p=>p.x>=solid.minX-margin && p.x<=solid.maxX+margin &&
            p.z>=solid.minZ-margin && p.z<=solid.maxZ+margin)) continue;
          if(solids.some(s=>solid.minX<s.maxX+.3 && solid.maxX>s.minX-.3 &&
            solid.minZ<s.maxZ+.3 && solid.maxZ>s.minZ-.3)) continue;
          solids.push(solid);targetScene.add(obj);
        }
        goalProp=new THREE.Group();
        for(let i=0;i<4;i++){
          const prop=fitModel(models[1+i%(decorNames.length-1)].scene,1.05);
          prop.visible=false;goalProp.add(prop);
          prop.updateMatrixWorld(true);
          const b=new THREE.Box3().setFromObject(prop);
          goalSolids.push({minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z});
        }
        targetScene.add(goalProp);
      }).catch(error=>{if(alive)console.warn('Не удалось загрузить часть окружения',error);});
    } catch {fallback();}

    const renderFlat=(dt:number)=>{
      const m=motion.current, ctx=flat.getContext('2d');
      if(!ctx) return;
      const w=flat.clientWidth,h=flat.clientHeight;
      if(!w||!h) return;
      const d=Math.min(devicePixelRatio,1.5);
      if(flat.width!==Math.round(w*d)||flat.height!==Math.round(h*d)){flat.width=Math.round(w*d);flat.height=Math.round(h*d);}
      ctx.setTransform(d,0,0,d,0,0);
      const unit=Math.min(w/12,h/7), base=h*.75, cam=clamp(m.sideX-4,-2.5,Math.max(0,39.5-w/unit));
      const sx=(x:number)=>(x-cam)*unit;
      const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,sky);gradient.addColorStop(1,ground);
      ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
      if(background.complete && background.naturalWidth) {
        const scale=Math.max(w/background.naturalWidth,h/background.naturalHeight);
        const bw=background.naturalWidth*scale,bh=background.naturalHeight*scale;
        ctx.drawImage(background,(w-bw)/2,(h-bh)/2,bw,bh);
      }
      const painted=background.complete && background.naturalWidth>0;
      for(let layer=0;!painted && layer<3;layer++){
        ctx.fillStyle=layer===0?ground:dark;ctx.globalAlpha=.16+layer*.13;ctx.beginPath();ctx.moveTo(0,h);
        for(let x=0;x<=w+10;x+=10) ctx.lineTo(x,h*(.42+layer*.1)+Math.sin((x+cam*unit*.2)/(70-layer*12))*h*.055);
        ctx.lineTo(w,h);ctx.fill();
      }
      ctx.globalAlpha=1;
      const soil=ctx.createLinearGradient(0,base,0,h);soil.addColorStop(0,dark);soil.addColorStop(1,'#243047');
      ctx.fillStyle=soil;ctx.fillRect(0,base,w,h-base);
      const platformReady=platformArt.complete && platformArt.naturalWidth>0;
      if(platformReady) {
        const tileW=unit*3.4,tileH=unit*.96,step=tileW*.79;
        const offset=-(cam*unit%step);
        for(let x=offset-tileW;x<w;x+=step)
          ctx.drawImage(platformArt,x,base-unit*.09,tileW,tileH);
      } else {ctx.fillStyle=ground;ctx.fillRect(0,base,w,unit*.22);}
      for(const x of obstacles) {
        if(platformReady) ctx.drawImage(platformArt,sx(x),base-unit*.65,unit,unit*.65);
        else {
          ctx.fillStyle=dark;ctx.fillRect(sx(x),base-unit*.6,unit,unit*.6);
          ctx.fillStyle=ground;ctx.fillRect(sx(x),base-unit*.65,unit,unit*.16);
        }
      }
      for(let i=0;hasCoins&&i<coins2d.length;i++) if(!m.coins.has(i)) {
        const cx=sx(coins2d[i]),cy=base-unit*.85;
        ctx.fillStyle='#e99a32';ctx.beginPath();
        ctx.ellipse(cx,cy,unit*.12,unit*.19,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#fff0a8';ctx.lineWidth=unit*.025;ctx.beginPath();
        ctx.ellipse(cx,cy,unit*.085,unit*.15,0,0,Math.PI*2);ctx.stroke();
      }
      const tx=sx(sidePoints[m.step]);
      ctx.save();ctx.shadowColor='#ffe28b';ctx.shadowBlur=15;ctx.fillStyle='#ffdc75';
      ctx.beginPath();ctx.arc(tx,base-unit*1.35+Math.sin(performance.now()/400)*unit*.08,unit*.22,0,Math.PI*2);ctx.fill();ctx.restore();
      const px=sx(m.sideX),py=base-m.y*unit;
      ctx.fillStyle='#0004';ctx.beginPath();ctx.ellipse(px,base+2,unit*.32,unit*.08,0,0,Math.PI*2);ctx.fill();
      if(sheet.complete && sheet.naturalWidth) {
        const moving=pace>.13;
        const frame=airborne?3:moving?[1,0,2,0][Math.floor(stride*2/Math.PI)%4]:0;
        const sw=sheet.naturalWidth/2,sh=sheet.naturalHeight/2;
        ctx.save();ctx.translate(px,py);ctx.scale(m.facing,1-landing+.012*Math.sin(performance.now()*.004)*(1-pace));
        ctx.drawImage(sheet,(frame%2)*sw,Math.floor(frame/2)*sh,sw,sh,-unit*.56,-unit*1.35,unit*1.12,unit*1.35);ctx.restore();
      } else if(portrait.complete && portrait.naturalWidth) {
        ctx.save();ctx.translate(px,py);ctx.scale(m.facing,1-landing+.012*Math.sin(performance.now()*.004)*(1-pace));
        ctx.drawImage(portrait,-unit*.48,-unit*1.35,unit*.96,unit*1.35);ctx.restore();
      } else {
        ctx.fillStyle=plan.hero.fur;ctx.beginPath();ctx.roundRect(px-unit*.27,py-unit*.92,unit*.54,unit*.72,unit*.22);ctx.fill();
        ctx.fillStyle=plan.hero.accent;ctx.beginPath();ctx.arc(px,py-unit*.83,unit*.27,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#263045';ctx.beginPath();ctx.arc(px+m.facing*unit*.13,py-unit*.86,unit*.045,0,Math.PI*2);ctx.fill();
      }
      void dt;
    };
    const loop=(time:number)=>{
      if(!alive) return;
      const elapsed=previous?(time-previous)/1000:0;
      const dt=Math.min(.045,elapsed);previous=time;
      const m=motion.current;
      if(m.mode==='3d' && !document.hidden && dt>0) {
        slowSeconds+=Math.min(.5,elapsed);slowFrames++;
        if(slowSeconds>5) {if(slowFrames/slowSeconds<18) fallback();slowSeconds=0;slowFrames=0;}
      }
      travelled=0;
      if(!m.paused && !m.won && !puzzleRef.current && !genreOpenRef.current && !crosswordRef.current) {
        const k=m.keys;
        let x=Number(k.has('d')||k.has('arrowright')||k.has('в'))-Number(k.has('a')||k.has('arrowleft')||k.has('ф'))+m.stick.x;
        let z=Number(k.has('s')||k.has('arrowdown')||k.has('ы'))-Number(k.has('w')||k.has('arrowup')||k.has('ц'))+m.stick.y;
        const len=Math.max(1,Math.hypot(x,z));x/=len;z/=len;
        if(x) m.facing=Math.sign(x);
        if(m.mode==='3d'){
          const sin=Math.sin(orbitYaw.current),cos=Math.cos(orbitYaw.current);
          [x,z]=[x*cos+z*sin,z*cos-x*sin];
           if(m.jump && m.y<=0) m.vy=landscape==='island_chain'?6.2:5.1;
          m.vy-=13*dt;m.y=Math.max(0,m.y+m.vy*dt);if(m.y===0)m.vy=0;
          const p=directorWaypoint(m.step,plan,m.chapter), goal=goalSolids[m.step];
          const active=goal ? [...solids,{minX:goal.minX+p.x+2.2,maxX:goal.maxX+p.x+2.2,
            minZ:goal.minZ+p.z,maxZ:goal.maxZ+p.z}] : solids;
          const inWater=terrainWater(landscape,m.x,m.z),acceleration=inWater?14:19, friction=x||z?(inWater?5.5:8):24;
          m.vx+=x*acceleration*dt;m.vz+=z*acceleration*dt;
          m.vx*=Math.exp(-friction*dt);m.vz*=Math.exp(-friction*dt);
          const speed=Math.hypot(m.vx,m.vz),maxSpeed=inWater?2.45:4.15;
          if(speed>maxSpeed){m.vx*=maxSpeed/speed;m.vz*=maxSpeed/speed;}
          if(speed>.16) m.heading=Math.atan2(m.vx,m.vz);
          let moved=moveAroundSolids(m.x,m.z,m.vx*dt,m.vz*dt,.32,active);
          const bridgeDeck=landscape==='river_valley'&&Math.abs(moved.z)<1.3&&Math.abs(moved.x)<3.35;
          const waterBlocks=landscape==='island_chain'||landscape==='river_valley';
          if(waterBlocks&&!bridgeDeck&&terrainWater(landscape,moved.x,moved.z)&&m.y<.34){moved={x:m.x,z:m.z};m.vx=0;m.vz=0;}
          travelled=Math.hypot(moved.x-m.x,moved.z-m.z);
          m.x=moved.x;m.z=moved.z;
          if(hasCoins) coins3d.forEach(([cx,cz],i)=>{if(Math.hypot(m.x-cx,m.z-cz)<.85)m.coins.add(m.chapter*4+i);});
        }
        else {
          const next=clamp(m.sideX+x*4.8*dt,0,36);
          const blocked=obstacles.some(o=>next>o-.22 && next<o+1.22 && m.y<.64);
          if(!blocked){travelled=Math.abs(next-m.sideX);m.sideX=next;}
          const floor=obstacles.some(o=>m.sideX>=o-.15 && m.sideX<=o+1.15)?.65:0;
           if(m.jump && m.y<=floor+.01){m.vy=5.1;}
          m.vy-=13*dt;m.y=Math.max(floor,m.y+m.vy*dt);if(m.y===floor)m.vy=0;
          if(hasCoins) coins2d.forEach((cx,i)=>{if(Math.abs(m.sideX-cx)<.65 && m.y<1.4)m.coins.add(m.chapter*4+i);});
        }
        m.jump=false;
      }
      const speed=travelled/Math.max(dt,.001);
      pace+=(Math.min(1,speed/1.7)-pace)*(1-Math.exp(-16*dt));
      const jumping=m.mode==='3d'?m.y>.01:Math.abs(m.vy)>.01;
      if(!jumping) stride+=travelled*4.6;
      if(airborne&&!jumping)landing=.1;
      airborne=jumping;landing*=Math.exp(-14*dt);
      if(m.mode==='3d' && renderer && scene && camera) {
        try {
          const w=canvas.clientWidth,h=canvas.clientHeight;
          if(w && h) {
            if(canvas.width!==Math.floor(w*renderer.getPixelRatio()) || canvas.height!==Math.floor(h*renderer.getPixelRatio())) {
              renderer.setSize(w,h,false);
            }
            // The canvas survives chapter changes while the camera is recreated.
            if(camera.aspect!==w/h){camera.aspect=w/h;camera.updateProjectionMatrix();}
            if(hero){
              const next=jumping?jump:pace>.13?walk:idle;
              if(next!==activeClip){
                activeClip?.fadeOut(.14);
                next?.reset().fadeIn(.14).play();
                activeClip=next;
              }
              if(next && next===walk)next.timeScale=clamp(speed/2,.55,1.65);
              mixer?.update(dt);
              const weight=next||jumping?0:pace;
              const sway=Math.sin(stride)*weight;
              const breath=next?0:Math.sin(time*.0036)*.012*(1-pace);
              const floating=['fish','octopus','bee'].includes(plan.heroAsset??plan.hero.shape);
              const floorY=terrainHeight(landscape,m.x,m.z);
              const rise=floating ? .23+.07*Math.sin(time*.004):Math.abs(sway)*.075;
              hero.position.set(m.x,floorY+m.y+rise,m.z);
              hero.rotation.y+=Math.atan2(Math.sin(m.heading-hero.rotation.y),Math.cos(m.heading-hero.rotation.y))*(1-Math.exp(-17*dt));
              hero.rotation.z=sway*.085;
              hero.rotation.x=jumping&&!next?clamp(-m.vy*.035,-.2,.2):weight*.055;
              hero.scale.set(1+landing*.45,1+breath-landing,1+landing*.45);
            }
            coinMeshes.forEach((coin,i)=>{coin.visible=!m.coins.has(m.chapter*4+i);coin.rotation.y=time/700;coin.rotation.z=Math.PI/2;});
            if(beacon){const p=directorWaypoint(m.step,plan,m.chapter),floorY=terrainHeight(landscape,p.x,p.z);beacon.position.set(p.x,floorY,p.z);beacon.children[1].position.y=1.4+Math.sin(time/450)*.12;
              if(goalProp){
                goalProp.position.set(p.x+2.2,terrainHeight(landscape,p.x+2.2,p.z),p.z);
                if(propStep!==m.step){goalProp.children.forEach((o,i)=>{o.visible=i===m.step;});propStep=m.step;}
              }
            }
            const targetZ=m.z,radius=camera.aspect<.8?11.8:10,horizontal=radius*Math.cos(orbitPitch.current),floorY=terrainHeight(landscape,m.x,m.z);
            const desiredX=m.x+Math.sin(orbitYaw.current)*horizontal;
            const desiredZ=targetZ+Math.cos(orbitYaw.current)*horizontal;
            const follow=1-Math.exp(-5.5*dt);
            camera.position.x+=(desiredX-camera.position.x)*follow;camera.position.z+=(desiredZ-camera.position.z)*follow;
            camera.position.y+=(floorY+.4+radius*Math.sin(orbitPitch.current)-camera.position.y)*follow;
            camera.lookAt(m.x,floorY+.52,targetZ);
            renderer.render(scene,camera);
          }
        } catch {fallback();}
      } else renderFlat(dt);
      sync();frame=requestAnimationFrame(loop);
    };
    frame=requestAnimationFrame(loop);
    return ()=>{
      alive=false;cancelAnimationFrame(frame);
      mixer?.stopAllAction();if(hero) mixer?.uncacheRoot(hero);
      window.clearTimeout(loadTimeout);canvas.removeEventListener('webglcontextlost',lostContext);
      owned.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
      scene?.traverse(o=>{if(o instanceof THREE.Mesh && !owned.includes(o.geometry)) o.geometry.dispose();});
      renderer?.dispose();
    };
  },[plan,view.chapter]);
  function moveStick(e:React.PointerEvent<HTMLDivElement>) {
    if(stickId.current!==e.pointerId) return;
    const r=e.currentTarget.getBoundingClientRect();
    let x=(e.clientX-r.left-r.width/2)/(r.width*.34),y=(e.clientY-r.top-r.height/2)/(r.height*.34);
    const n=Math.max(1,Math.hypot(x,y));x/=n;y/=n;
    motion.current.stick={x,y};setStick({x,y});
  }
  function releaseStick() {stickId.current=null;motion.current.stick={x:0,y:0};setStick({x:0,y:0});}
  function beginCameraOrbit(e:React.PointerEvent<HTMLCanvasElement>) {
    if(e.pointerType!=='mouse'||e.button!==0||motion.current.mode!=='3d')return;
    orbitPointer.current=e.pointerId;orbitLast.current={x:e.clientX,y:e.clientY};
    e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();
  }
  function moveCameraOrbit(e:React.PointerEvent<HTMLCanvasElement>) {
    if(orbitPointer.current!==e.pointerId)return;
    const dx=e.clientX-orbitLast.current.x,dy=e.clientY-orbitLast.current.y;
    orbitLast.current={x:e.clientX,y:e.clientY};orbitYaw.current-=dx*.008;
    orbitPitch.current=clamp(orbitPitch.current+dy*.004,.22,1.02);
  }
  function endCameraOrbit(e:React.PointerEvent<HTMLCanvasElement>) {
    if(orbitPointer.current===e.pointerId)orbitPointer.current=null;
  }
  const chapter=plan.chapters[view.chapter], task=chapter.tasks[view.step];
  return <section className="director-player">
    <header className="director-hud"><button onClick={onBack}>← Назад</button>
      <div><small>Глава {view.chapter+1} из 3 · {view.mode.toUpperCase()}</small><strong>{chapter.title}</strong></div>
      <div className="director-hud-actions">
        {onHome && <button onClick={onHome}>В Игролёт</button>}
        {view.mode==='3d' && <button onClick={()=>{const m=motion.current;m.mode='2d';m.sideX=0;m.y=0;m.vy=0;m.vx=0;m.vz=0;sync();}}>2D</button>}
        <button aria-label="Начать заново" onClick={()=>{const mode=motion.current.mode;motion.current={...fresh(),mode};setGenreProgress(initialGenreProgress());genreOpenRef.current=false;setGenreOpen(false);crosswordRef.current=false;setCrossword(null);sync();}}>↻</button>
      </div>
    </header>
    <div className="director-stage">
      <canvas ref={threeCanvas} className={view.mode==='3d'?'':'director-hidden'} aria-label="Игровая сцена 3D"
        onPointerDown={beginCameraOrbit} onPointerMove={moveCameraOrbit} onPointerUp={endCameraOrbit} onPointerCancel={endCameraOrbit}/>
      <canvas ref={sideCanvas} className={view.mode==='2d'?'':'director-hidden'} aria-label="Игровая сцена 2D"/>
      <div className="director-hint director-hint-desktop"><b>{view.step+1}/4</b> {task.hint}</div>
      <details className="director-mobile-hint">
        <summary><b>{view.step+1}/4</b> {task.name} <span>ⓘ</span></summary>
        <p>{touchHint(task.hint, `${task.name}. Используй стик и кнопку действия.`)}</p>
      </details>
      <div className="director-compass" aria-label="Расстояние до цели">
        <span style={{transform:`rotate(${view.mode==='3d'?view.angle:90}deg)`}}>↑</span>
        {view.distance} м {plan.chapters.some(c=>c.tasks.some(t=>/монет|coin/iu.test(t.name+' '+t.hint)))&&`· 🪙 ${view.coins}/12`} {view.carrying && '· Предмет у тебя'}
      </div>
      <div className="director-controls">
        <div className="director-stick" onPointerDown={e=>{stickId.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);moveStick(e);}}
          onPointerMove={moveStick} onPointerUp={releaseStick} onPointerCancel={releaseStick}>
          <span style={{transform:`translate(${stick.x*23}px,${stick.y*23}px)`}}/>
        </div>
        <div className="director-actions">
          <button onPointerDown={()=>{motion.current.jump=true;}}>Прыжок</button>
          <button disabled={!view.near||view.paused} onClick={interact}>{actionLabel[task.kind]}</button>
        </div>
      </div>
      {view.paused && <div className="director-overlay"><div><h2>{view.won?'Победа!':'Глава завершена'}</h2>
        <p>{view.won?plan.win:chapter.title}</p><button onClick={nextChapter}>{view.won?'Играть снова':'Следующая глава'}</button>
      </div></div>}
      {puzzle && <PuzzlePanel seed={(directorSeed(plan)+view.chapter*17+view.step)>>>0} kind={puzzle} title={task.name} hint={task.hint} onSolved={finishInteraction}
        onClose={()=>{puzzleRef.current=null;setPuzzle(null);}}/>}
      {genreOpen && plan.genre && <GenrePanel key={view.chapter*4+view.step} genre={plan.genre}
        world={plan.world} chapter={view.chapter} step={view.step} name={task.name} hero={plan.hero.name}
        progress={genreProgress} onProgress={setGenreProgress} onSolved={finishInteraction}
        onClose={()=>{genreOpenRef.current=false;setGenreOpen(false);}}/>}
      {crossword && <div className="director-crossword-overlay"><section className="director-crossword-panel" role="dialog" aria-modal="true" aria-label="Кроссворд">
        <button onClick={()=>{crosswordRef.current=false;setCrossword(null);}}>← Назад</button>
        <h2>Кроссворд</h2><Crossword plan={crossword} onDone={()=>{
          crosswordRef.current=false;setCrossword(null);motion.current.step=3;finishInteraction();
        }}/>
      </section></div>}
    </div>
    <p className="director-help director-help-desktop">{plan.genre && `${genreLabels[plan.genre]} · `}WASD или стрелки — движение · E — действие · Пробел — прыжок · ЛКМ — камера</p>
    <p className="director-help director-help-touch">Стик — движение · Кнопки — прыжок и действие</p>
    {stationScene && <p className="director-help">Вокзал: <a href="https://tevy.dev/models/railway-station" target="_blank" rel="noreferrer">Tevy · CC0 1.0</a>
      {' · '}Енот: <a href="https://mint.gg/free-3d-models/cartoon-raccoon" target="_blank" rel="noreferrer">Mint · CC0 1.0</a></p>}
    {plan.textureId && plan.heroAsset && !stationScene && <p className="director-help">
      Текстуры: <a href="https://polyhaven.com/" target="_blank" rel="noreferrer">Poly Haven · CC0</a> · Модели: {' '}
      <a href={characters[plan.heroAsset].path.startsWith('quaternius/') ? 'https://quaternius.com/' : characters[plan.heroAsset].path.startsWith('mint/') ? `https://mint.gg/free-3d-models/${plan.heroAsset==='octopus'?'cartoon-octopus':'cartoon-raccoon'}` : 'https://kenney.nl/'}
        target="_blank" rel="noreferrer">{characters[plan.heroAsset].path.startsWith('quaternius/') ? 'Quaternius' : characters[plan.heroAsset].path.startsWith('mint/') ? 'Mint · CC0 1.0' : 'Kenney · CC0'}</a>
    </p>}
  </section>;
}
