import {useRef,useState} from 'react';
import {crosswordLayout} from '../../shared/crossword';
import type {TablePlan} from '../../shared/table-game';

export function Crossword({plan,onDone}:{plan:TablePlan;onDone:()=>void}) {
  const [ink,setInk]=useState<Record<string,string>>({});
  const [feedback,setFeedback]=useState('');
  const [active,setActive]=useState(0);
  const fields=useRef(new Map<string,HTMLInputElement>());
  const entries=crosswordLayout(plan.rounds.map(r=>r.word!))!;
  const cells=new Map<string,{x:number;y:number;letter:string;number?:number}>();
  const keys=entries.map((entry,i)=>Array.from(plan.rounds[entry.index].word!,(letter,k)=>{
    const x=entry.x+k*entry.dx,y=entry.y+k*entry.dy,key=x+','+y;
    cells.set(key,{x,y,letter,number:k===0?i+1:cells.get(key)?.number});
    return key;
  }));
  const width=Math.max(...Array.from(cells.values(),c=>c.x))+1;
  return <section><p>Разгадай три слова. На пересечении буква общая</p>
    <div className="cross-grid" style={{gridTemplateColumns:'repeat('+width+',1fr)'}}>
      {[...cells].map(([key,c])=><div key={key} style={{gridColumn:c.x+1,gridRow:c.y+1}}>
        <small>{c.number}</small><input ref={el=>{if(el)fields.current.set(key,el);else fields.current.delete(key);}}
          aria-label={'Строка '+(c.y+1)+', столбец '+(c.x+1)} autoComplete="off" value={ink[key]||''}
          onFocus={e=>{e.currentTarget.select();if(!keys[active].includes(key))setActive(keys.findIndex(row=>row.includes(key)));}}
          onChange={e=>{
            const letter=e.target.value.toLocaleUpperCase('ru').replace(/[^А-ЯЁ]/gu,'').slice(-1);
            setInk(old=>({...old,[key]:letter}));setFeedback('');
            const row=keys[active], next=row[row.indexOf(key)+1];
            if(letter && next)fields.current.get(next)?.focus();
          }}/></div>)}</div>
    {entries.map((entry,i)=><button type="button" key={i} className="cross-clue" aria-pressed={i===active}
      onClick={()=>{fields.current.get(keys[i].find(k=>!ink[k])??keys[i][0])?.focus();setActive(i);}}>
      {i+1}. {i===0?'По горизонтали':'По вертикали'} · {plan.rounds[entry.index].hint}
    </button>)}
    <button className="table-primary" onClick={()=>{
      if([...cells].every(([key,c])=>ink[key]===c.letter))onDone();
      else setFeedback('Проверь ответы и общие буквы в сетке');
    }}>Проверить сетку</button><p role="status">{feedback}</p></section>;
}
