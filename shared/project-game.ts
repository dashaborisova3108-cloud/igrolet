import { characters, textureLibrary } from './asset-library.ts';

// Generated projects can use only locally bundled, licensed assets.
const scenery = [
  'nature-kit--tree-oak','nature-kit--grass','nature-kit--rock-largea',
  'nature-kit--flower-purplea','nature-kit--flower-yellowa','nature-kit--mushroom-red',
  'nature-kit--plant-bush','nature-kit--platform-grass','fantasy-town-kit--fence-gate',
  'fantasy-town-kit--fountain-round','fantasy-town-kit--tree','space-kit--alien',
  'space-kit--gate-simple','space-kit--platform-low','space-kit--rock-crystals',
  'space-kit--satellitedish','tevy--railway-station','watercraft-kit--boat-row-small',
  'watercraft-kit--gate',
] as const;
export const projectAssets: Record<string, {path:string; kind:'model'|'texture'; label:string}> = {
  ...Object.fromEntries(Object.entries(characters).map(([id,c]) =>
    ['hero:'+id,{path:'/director3d/'+c.file+'.glb',kind:'model',label:c.words}])),
  ...Object.fromEntries(scenery.map(id =>
    ['model:'+id,{path:'/director3d/'+id+'.glb',kind:'model',label:id}])),
  ...Object.fromEntries(Object.entries(textureLibrary).map(([id,t]) =>
    ['texture:'+id,{path:'/director3d/textures/'+t.color,kind:'texture',label:id}])),
  ...Object.fromEntries(Object.entries(textureLibrary).filter(([,t])=>'normal' in t).map(([id,t]) =>
    ['normal:'+id,{path:'/director3d/textures/'+('normal' in t?t.normal:''),kind:'texture',label:id}])),
};
export const projectFileNames = ['world.js','mechanics.js','ui.js','game.js','style.css'] as const;
export type ProjectFileName = typeof projectFileNames[number];
export type ProjectGame = {
  format:'project-v1';
  title:string;
  goal:string;
  mode:'3d'|'2d';
  assets:string[];
  files:Record<ProjectFileName,string>;
};
export function validProject(value:unknown): value is ProjectGame {
  if (!value || typeof value!=='object') return false;
  const p=value as ProjectGame;
  const short=(s:unknown,n:number)=>typeof s==='string' && !!s.trim() && s.length<=n &&
    !/[\u0000-\u001f<>]/u.test(s);
  if(p.format!=='project-v1' || !short(p.title,60) || !short(p.goal,160) ||
     !['3d','2d'].includes(p.mode) || !Array.isArray(p.assets) || p.assets.length>10 ||
     new Set(p.assets).size!==p.assets.length || p.assets.some(id=>typeof id!=='string'||!Object.hasOwn(projectAssets,id)) ||
     !p.files || typeof p.files!=='object' || Object.keys(p.files).length!==projectFileNames.length) return false;
  return projectFileNames.every(name=>{
    const code=p.files[name];
    return typeof code==='string' && !!code.trim() && code.length<=48000 &&
      !/<\/(?:script|style)|<!--/iu.test(code);
  });
}
