import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';

export function shapeKey(m){
 const rounded=m.profile.map(row=>row.map(v=>Math.round(v*1000)));
 const lobed=m.lobes && m.ripple;
 return JSON.stringify([rounded,...(lobed?[m.lobes,m.ripple,m.twist]:[])]);
}

export function checkLibrary(plan,dir=process.env.IGROLET_STUDIO_LIBRARY || join(homedir(),'.igrolet','studio-v1')){
 const requested=new Map(plan.meshes.map(m=>[shapeKey(m),m.name]));
 let files;
 try{files=readdirSync(dir)}catch(e){if(e.code==='ENOENT')return;throw e}
 const repeated=new Set();
 for(const file of files){
   if(!/^[a-f0-9]{64}\.json$/.test(file))continue;
   const prior=JSON.parse(readFileSync(join(dir,file),'utf8'));
   if(prior.kind!=='director'||!prior.design?.meshes)continue;
   if(plan.program&&prior.design.program?.trim()===plan.program.trim()){
     throw Error('Repeated game code. Invent new rules and original interactions.');
   }
   for(const m of prior.design.meshes){
     const name=requested.get(shapeKey(m));
     if(name)repeated.add(name);
   }
 }
 if(repeated.size)throw Error('Previously used geometry. Redesign profiles: '+[...repeated].join(', '));
}
