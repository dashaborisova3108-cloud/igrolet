import {useState} from 'react';
import type {GameGenre} from '../../shared/asset-library';
import type {DirectorWorld} from '../../shared/director';
import {combatTurn, scrambled, wordFor, blockTypes, voxelBlueprint, type BlockType, type CombatState} from '../../shared/genre-rules';
import './genre-panel.css';

export type GenreProgress = {food:number; joy:number; rest:number; clean:number; hp:number; potions:number; blocks:number};
export const initialGenreProgress=():GenreProgress=>({food:45,joy:45,rest:45,clean:45,hp:100,potions:3,blocks:0});
const careActions=[['Покормить','food','🍎'],['Поиграть','joy','🎾'],['Уложить спать','rest','🌙'],['Помыть','clean','🫧']] as const;
const symbols=['🍀','💎','🌙','🌼','🔷','🍊'];
function shuffle<T>(input:T[],seed:number) {
  const a=[...input];let n=seed+17;
  for(let i=a.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function BlockIcon({type}:{type:BlockType}) {
  const colors:Record<BlockType,[string,string,string]>={wood:['#c98b45','#9c5e31','#e5b96e'],stone:['#91a6ad','#607a85','#c7d4d7'],crystal:['#74d9eb','#397fbb','#c1f7ff']};
  const [top,left,right]=colors[type];
  return <svg className={'genre-block-icon block-'+type} viewBox="0 0 32 30" aria-hidden="true">
    <path d="M16 2 30 9 16 16 2 9Z" fill={top}/><path d="M2 9 16 16v12L2 21Z" fill={left}/><path d="M30 9 16 16v12l14-7Z" fill={right}/>
    {type==='wood'&&<path d="m9 12 13-6m-6 10v11" stroke="#704526" strokeWidth="1.5" opacity=".8"/>}
    {type==='stone'&&<path d="m6 11 5 1-3 5m10-1 6-3 2 4" fill="none" stroke="#edf4f2" strokeWidth="1.4"/>}
    {type==='crystal'&&<path d="m16 4 5 5-5 5-4-5Z" fill={right} stroke="#e8ffff" strokeWidth="1"/>}
  </svg>;
}
type Props={genre:GameGenre;world:DirectorWorld;chapter:number;step:number;name:string;hero:string;
  progress:GenreProgress;onProgress:(p:GenreProgress)=>void;onSolved:()=>void;onClose:()=>void};
export function GenrePanel({genre,world,chapter,step,name,hero,progress,onProgress,onSolved,onClose}:Props) {
  const seed=chapter*4+step;
  const [picked,setPicked]=useState<number[]>([]);
  const [matched,setMatched]=useState<number[]>([]);
  const [message,setMessage]=useState('');
  const [letters,setLetters]=useState<number[]>([]);
  const [materials,setMaterials]=useState([0,0,0]);
  const [stock,setStock]=useState([0,0,0]);
  const [mineTarget,setMineTarget]=useState<number|null>(null);
  const [mineHits,setMineHits]=useState(0);
  const [swinging,setSwinging]=useState(false);
  const [selected,setSelected]=useState<BlockType>('wood');
  const [placed,setPlaced]=useState<(BlockType|null)[]>(Array(9).fill(null));
  const blueprint=voxelBlueprint(seed);
  const blockNames=['Дерево','Камень','Кристалл'];
  const [combat,setCombat]=useState<CombatState>({hp:progress.hp,enemy:90,potions:progress.potions,guarding:false});
  const [careDone,setCareDone]=useState(false);
  const word=wordFor(world,chapter,step), tiles=scrambled(word);
  const cards=shuffle([0,0,1,1,2,2],seed);
  const targetCare=careActions[seed%4];
  const finish=()=>{onSolved();};
  function chooseCard(i:number) {
    if(matched.includes(i)||picked.includes(i)||picked.length===2)return;
    const next=[...picked,i];setPicked(next);
    if(next.length===2) {
      if(cards[next[0]]===cards[next[1]]) {
        const found=[...matched,...next];setMatched(found);setPicked([]);
        if(found.length===cards.length) finish();
      } else {
        setMessage('Эти картинки разные');window.setTimeout(()=>{setPicked([]);setMessage('');},650);
      }
    }
  }
  function fight(action:'attack'|'guard'|'heal') {
    const next=combatTurn(combat,action);setCombat(next);
    if(next.enemy<=0){onProgress({...progress,hp:next.hp,potions:next.potions});finish();}
  }
  function craft(i:number) {
    if(!materials[i])return;
    setMaterials(a=>a.map((v,j)=>j===i?v-1:v));
    setStock(a=>a.map((v,j)=>j===i?v+3:v));
    setSelected(blockTypes[i]);setMessage('Создано 3 блока');
  }
  function swingPickaxe() {
    if(mineTarget===null)return;
    setSwinging(false);
    requestAnimationFrame(()=>setSwinging(true));
    window.setTimeout(()=>setSwinging(false),380);
    const needed=mineTarget===0?2:mineTarget===1?3:4;
    if(mineHits+1>=needed) {
      setMaterials(a=>a.map((v,j)=>j===mineTarget?v+1:v));
      setMineHits(0);
      setMessage('Материал добыт: '+blockNames[mineTarget].toLowerCase());
    } else {
      setMineHits(v=>v+1);
      setMessage('Ещё удар киркой · '+(mineHits+1)+' из '+needed);
    }
  }
  function place(i:number) {
    if(placed[i]) {
      const old=blockTypes.indexOf(placed[i]!);
      setStock(a=>a.map((v,j)=>j===old?v+1:v));
      setPlaced(a=>a.map((v,j)=>j===i?null:v));return;
    }
    const type=blockTypes.indexOf(selected);
    if(!stock[type] || !blueprint[i])return;
    const next=placed.map((v,j)=>j===i?selected:v);
    setPlaced(next);setStock(a=>a.map((v,j)=>j===type?v-1:v));
    if(next.every((v,j)=>v===blueprint[j])){
      onProgress({...progress,blocks:progress.blocks+next.filter(Boolean).length});finish();
    }
  }
  return <div className="genre-overlay"><section className={'genre-panel genre-panel-'+genre} role="dialog" aria-modal="true" aria-label="Игровое действие">
    <button className="genre-close" onClick={onClose}>← Назад</button>
    <h2>{name}</h2>
    {genre==='care' && <>
      <p>Позаботься о герое «{hero}». Подсказка: {targetCare[0].toLowerCase()}.</p>
      <div className="genre-stats">{careActions.map(([label,key,icon])=><div key={key}>
        <span>{icon} {label}</span><meter min={0} max={100} value={progress[key]}/></div>)}</div>
      <div className="genre-grid">{careActions.map(([label,key,icon])=><button key={key} disabled={careDone}
        onClick={()=>{onProgress({...progress,[key]:Math.min(100,progress[key]+35)});
          if(key===targetCare[1]){setCareDone(true);setMessage('Герою стало лучше');}
          else setMessage('Попробуй действие из подсказки');}}>{icon} {label}</button>)}</div>
      {careDone && <button className="genre-primary" onClick={finish}>Продолжить</button>}
    </>}
    {genre==='matching' && <>
      <p>Открой две одинаковые картинки. Найди все пары.</p>
      <div className="genre-cards">{cards.map((v,i)=><button key={i} disabled={matched.includes(i)}
        onClick={()=>chooseCard(i)}>{picked.includes(i)||matched.includes(i)?symbols[v]:'✦'}</button>)}</div>
      <p>Найдено пар: {matched.length/2} из 3</p>
    </>}
    {genre==='craft' && <>
      <p>Выбери залежь. Ударь киркой несколько раз, чтобы добыть материал. Сделай блоки и собери узор.</p>
      <div className="genre-mine-field">
        <div className="mine-ground"><span>⛏</span><span>✦</span><span>✧</span></div>
        <div className={'mine-character'+(swinging?' is-swinging':'')} aria-label={'Шахтёр '+hero}>
          <i className="mine-head"/><i className="mine-body"/><i className="mine-arm"/><b>⛏</b>
        </div>
        <div className="mine-nodes">{blockTypes.map((type,i)=><button key={type} type="button"
          className="mine-node" aria-pressed={mineTarget===i} onClick={()=>{setMineTarget(i);setMineHits(0);setMessage('Цель выбрана: '+blockNames[i].toLowerCase());}}>
          <span>{i===0?'🪵':i===1?'🪨':'💎'}</span><strong>{blockNames[i]}</strong><small>В рюкзаке: {materials[i]}</small>
        </button>)}</div>
      </div>
      <div className="mine-action-row">
        <span>{mineTarget===null?'Выбери ресурс для добычи':'Удары киркой: '+mineHits+' / '+(mineTarget===0?2:mineTarget===1?3:4)}</span>
        <button type="button" className={'mine-hit'+(swinging?' is-swinging':'')} disabled={mineTarget===null}
          onClick={swingPickaxe}>⛏ Ударить</button>
      </div>
      <p className="mine-section-label">Сделай блоки из добытого</p>
      <div className="genre-grid">{blockTypes.map((type,i)=><button key={type} disabled={!materials[i]}
        onClick={()=>craft(i)}>Сделать блок: {blockNames[i]}</button>)}</div>
      <div className="genre-grid">{blockTypes.map((type,i)=><button key={type}
        aria-pressed={selected===type} onClick={()=>setSelected(type)}>{blockNames[i]} · блоков {stock[i]}</button>)}</div>
      <p>Узор</p><div className="genre-voxel">{blueprint.map((type,i)=><span key={i}>
        {type?<BlockIcon type={type}/>:<i className="voxel-empty"/>}</span>)}</div>
      <p>Построй здесь</p><div className="genre-voxel">{placed.map((type,i)=><button key={i}
        disabled={!blueprint[i]} onClick={()=>place(i)}>{type?<BlockIcon type={type}/>:<span aria-hidden="true">＋</span>}</button>)}</div>
    </>}
    {genre==='words' && <>
      <p>Собери слово из букв. Тема — {world==='space'?'космос':world==='sea'?'море':world==='garden'?'сад':world==='forest'?'лес':'путешествие'}.</p>
      <strong className="genre-word">{letters.map(i=>tiles[i]).join('') || '＿ ＿ ＿'}</strong>
      <div className="genre-cards">{tiles.map((l,i)=><button key={i} disabled={letters.includes(i)}
        onClick={()=>setLetters(a=>[...a,i])}>{l}</button>)}</div>
      <button onClick={()=>setLetters([])}>Сбросить</button>
      <button className="genre-primary" disabled={letters.length!==tiles.length} onClick={()=>{
        if(letters.map(i=>tiles[i]).join('')===word) finish(); else {setMessage('Буквы в другом порядке');setLetters([]);}
      }}>Проверить</button>
      <p>Подсказка: слово начинается на {word[0]}</p>
    </>}
    {genre==='rpg' && <>
      <p>Защити путь от противника. Выбирай удар, защиту или лечение.</p>
      <div className="genre-stats"><div>❤️ Здоровье <meter min={0} max={100} value={combat.hp}/></div>
        <div>👾 Противник <meter min={0} max={90} value={combat.enemy}/></div></div>
      {combat.hp>0 ? <div className="genre-grid">
        <button onClick={()=>fight('attack')}>⚔ Удар</button><button onClick={()=>fight('guard')}>🛡 Защита</button>
        <button disabled={!combat.potions} onClick={()=>fight('heal')}>🧪 Лечение · {combat.potions}</button>
      </div> : <button onClick={()=>setCombat({hp:100,enemy:90,potions:3,guarding:false})}>Повторить бой</button>}
    </>}
    {message && <p role="status">{message}</p>}
  </section></div>;
}
