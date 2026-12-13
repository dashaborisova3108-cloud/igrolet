import lily from './lake-lily.png';
import moonLake from './moon-lake.png';
import { pads, type PlayerState } from '../../shared/walk/lake.ts';
import { storybookFinaleBackground, storybookFinaleGoal, usesLevelWalkway } from '../../shared/walk/storybook-art.ts';
import './lake.css';
import type {WalkGame} from '../../shared/contracts/game';

export function Lake({ state, scene, story }: { state: PlayerState; scene?: WalkGame['stages'][2]; story?: string }) {
  const end = state.lake === 'finish';
  const bridge = scene?.bridge;
  const oldBackground = scene?.background;
  const storySummary = [story, scene?.title, scene?.win].join(' ');
  const background = oldBackground && scene?.cutaway ? storybookFinaleBackground(oldBackground, storySummary) : oldBackground;
  const levelWalkway = usesLevelWalkway(background);
  const cutaway = scene?.cutaway && background === oldBackground && !levelWalkway;
  const illustrated = levelWalkway || background?.endsWith('/finale.webp');
  const restoredGoal = scene?.cutaway ? storybookFinaleGoal(background, storySummary) : undefined;
  const goalArt = restoredGoal ?? scene?.goalArt;
  const stationBuilding = goalArt?.startsWith('/quest-art/storybook/city/');
  return <svg className="lake" viewBox="0 0 960 480" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <clipPath id="storybook-banks">
        <rect width="960" height="364"/>
        <rect y="364" width="313" height="116"/>
        <rect x="716" y="364" width="244" height="116"/>
      </clipPath>
      <linearGradient id="storybook-depth" x2="0" y2="1">
        <stop stopColor="#172e42"/><stop offset="1" stopColor="#071529"/>
      </linearGradient>
      <radialGradient id="shine"><stop stopColor="#fffbb4"/><stop offset=".28" stopColor="#ffe781" stopOpacity=".56"/><stop offset="1" stopColor="#ffdc70" stopOpacity="0"/></radialGradient>
    </defs>
    {cutaway && <rect y="364" width="960" height="116" fill="url(#storybook-depth)"/>}
    <image href={background ?? moonLake} width="960" height="480" preserveAspectRatio="none"
      clipPath={cutaway ? 'url(#storybook-banks)' : undefined}/>
    {end && scene?.background && <circle cx="828" cy="286" r={illustrated ? 58 : 95} fill="url(#shine)"/>}
    {goalArt && <image href={goalArt} x={stationBuilding ? 737 : 755} y={stationBuilding ? 150 : 204}
      width={stationBuilding ? 199 : 154} height={stationBuilding ? 214 : 160}
      preserveAspectRatio="xMidYMax meet" style={{ filter: end ? undefined : 'brightness(.85)' }}/>}
    {end && !scene?.background && [[779,296],[888,296],[833,236]].map(([x,y])=><g key={x} transform={`translate(${x} ${y})`}>
      <path d="M-9 12V-3A9 10 0 0 1 9 -3V12Z" fill="#ffe593"/><path d="M0 -13V12M-9 0H9" stroke="#996144" strokeWidth="2"/>
      <circle r="63" fill="url(#shine)"/></g>)}
    {!levelWalkway && (state.lake==='cross'||end) && pads.map((x, index) => {
      const bridgeArt = (index === 1 && scene?.alternateBridgeArt) || scene?.bridgeArt;
      return <g key={x} transform={`translate(${x} 364) scale(${index && !scene?.alternateBridgeArt ? -1 : 1} 1)`}>
        <g className="lily">
          <ellipse cy="8" rx="66" ry="7" fill="#08274a" opacity=".6"/>
          {!bridgeArt && <path d="M-65 9q20 5 44 3M43 11l22 -3" stroke="#90d5e6" fill="none" opacity=".6"/>}
          {bridgeArt && <image href={bridgeArt} x="-68" y="-3" width="136" height="44" preserveAspectRatio="none"/>}
          {!bridgeArt && (!bridge || bridge === 'leaves') && <image href={lily} x="-70" y="-25" width="140" height="47"/>}
          {!bridgeArt && bridge === 'stars' && <path d="M-65 0L-18 -6L0 -29L18 -6L65 0L26 10L32 23L0 15L-32 23L-26 10Z" fill="#ffd561" stroke="#fff9cd" strokeWidth="4"/>}
          {!bridgeArt && bridge === 'clouds' && <path d="M-55 12Q-85 -4 -49 -11Q-34 -28 -15 -15Q5 -38 28 -12Q72 -18 66 8Q62 20 -55 12" fill="#f3f5ff" stroke="#d7ddfe" strokeWidth="4"/>}
          {!bridgeArt && (bridge === 'ice' || bridge === 'stones') && <path d="M-66 0L-48 -10L31 -13L66 -2L50 17L-50 13Z" fill={bridge==='ice'?'#9ae6ff':'#847698'} stroke={bridge==='ice'?'#dcffff':'#b1a3b2'} strokeWidth="4"/>}
        </g>
      </g>
    })}
    {illustrated && state.lake === 'search' && <g className="lake-fly" transform="translate(182 334)">
      <circle r="15" fill="url(#shine)"/><circle r="3" fill="#fffabc"/>
    </g>}
    {Array.from({length:illustrated ? 0 : 28},(_,i)=>{const a=i*Math.PI/14;
      return <g className="lake-fly" key={i} style={{animationDelay:-i*.27+'s',transform:end?
        `translate(${493+120*Math.sin(a)**3}px,${188-7*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))}px)`:
        `translate(${i===0?213:47+i*173%877}px,${i===0?270:192+i*79%152}px)`}}>
        <circle r="11" fill="url(#shine)"/><circle r={i===0?3:1.55} fill="#fffabc"/></g>})}
  </svg>
}
