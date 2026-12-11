import lily from './lake-lily.png';
import moonLake from './moon-lake.png';
import { pads, type PlayerState } from '../../shared/walk/lake.ts';
import './lake.css';

export function Lake({ state }: { state: PlayerState }) {
  const end = state.lake === 'finish';
  return <svg className="lake" viewBox="0 0 960 480" preserveAspectRatio="none" aria-hidden="true">
    <defs>

      <radialGradient id="shine"><stop stopColor="#fffbb4"/><stop offset=".28" stopColor="#ffe781" stopOpacity=".56"/><stop offset="1" stopColor="#ffdc70" stopOpacity="0"/></radialGradient>
    </defs>
    <image href={moonLake} width="960" height="480" preserveAspectRatio="none"/>
    {end && [[779,296],[888,296],[833,236]].map(([x,y])=><g key={x} transform={`translate(${x} ${y})`}>
      <path d="M-9 12V-3A9 10 0 0 1 9 -3V12Z" fill="#ffe593"/><path d="M0 -13V12M-9 0H9" stroke="#996144" strokeWidth="2"/>
      <circle r="63" fill="url(#shine)"/></g>)}
    {(state.lake==='cross'||end) && pads.map((x, index) => (
      <g key={x} transform={`translate(${x} 364) scale(${index ? -1 : 1} 1)`}>
        <g className="lily">
          <ellipse cy="8" rx="66" ry="7" fill="#08274a" opacity=".6"/>
          <path d="M-65 9q20 5 44 3M43 11l22 -3" stroke="#90d5e6" fill="none" opacity=".6"/>
          <image href={lily} x="-70" y="-25" width="140" height="47"/>
        </g>
      </g>
    ))}
    {Array.from({length:28},(_,i)=>{const a=i*Math.PI/14;
      return <g className="lake-fly" key={i} style={{animationDelay:-i*.27+'s',transform:end?
        `translate(${493+120*Math.sin(a)**3}px,${188-7*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))}px)`:
        `translate(${i===0?213:47+i*173%877}px,${i===0?270:192+i*79%152}px)`}}>
        <circle r="11" fill="url(#shine)"/><circle r={i===0?3:1.55} fill="#fffabc"/></g>})}
  </svg>
}
