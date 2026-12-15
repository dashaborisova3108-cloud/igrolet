import {minSteps,maxSteps,compactMinActiveSteps,compactMaxSteps,compactChapterSteps} from './pacing.mjs';
import {shapeKey} from './originality.mjs';
import {getQuickJS} from 'quickjs-emscripten';
import {createGameVM,assets} from '../../shared/studio-director.ts';
export async function verify(plan,{legacy=false,compact=false,allowShort=false}={}){
 if(plan.meshes){
   const names=new Set(),profiles=new Set();
   for(const m of plan.meshes){
     if(names.has(m.name)||assets.includes(m.name)||['box','ring','ball','ground','cone','glow','cylinder'].includes(m.name))throw Error('Use unique custom asset names '+m.name);
     names.add(m.name);
     if(!m.profile.some(p=>p[1]>0&&p[2]>0))throw Error('empty profile '+m.name);
     const sig=shapeKey(m);
     if(profiles.has(sig))throw Error('Repeated silhouette '+m.name);
     profiles.add(sig);
     for(const [i,[y,a,b,x,z]] of m.profile.entries()){
       if(Math.abs(y)>.5||a<0||b<0||a>.75||b>.75||Math.abs(x)>.5||Math.abs(z)>.5||(i&&m.profile[i-1][0]>=y))throw Error('profile out of range '+m.name);
     }
   }
 }
 const engine=await getQuickJS();
 const used=new Set(), chapters=[], patterns=new Set(), palette=new Set();
 let peakObjects=0,actionMatters=false;
 let activeSteps=0,total=0;
 const until=Date.now()+35000;
 for(let level=0;level<plan.chapters.length;level++){
   const limit=legacy?4000:compact?compactChapterSteps:2400;
   const open=aspect=>createGameVM(engine,plan,level,aspect);
   const frame=vm=>{
     const f=vm.frame();
     peakObjects=Math.max(peakObjects,f.objects.length);
     for(const o of f.objects){
       if(assets.includes(o[0]))used.add(o[0]);
       palette.add(o[0]+':'+o[7].toLowerCase());
     }
     if(!legacy){
       if(f.objects.length>180)throw Error('Reduce object count to 180 per frame');
       if(palette.size>96)throw Error('Use fixed colours, maximum 96 model/colour pairs per chapter');
       if(Math.hypot(...f.eye.map((x,i)=>x-f.look[i]))<.1)throw Error('Camera too close to target');
     }
     return JSON.stringify(f);
   };
   palette.clear();
   const idle=open(.55);
   try{
     frame(idle);
     for(let i=0;i<100;i++)if(idle.step(0,0,false)>=1)throw Error('idle victory');
     frame(idle);
   }finally{idle.dispose()}
   const player=open(1.6),inputs=[];
   let progress=0;
   try{
     const initial=frame(player);
     if(plan.meshes){
       const visible=JSON.parse(initial).objects;
       if(new Set(visible.map(o=>o[0])).size<5||visible.length<30)throw Error('More visual detail needed, 5 unique profiles and 30 parts per scene');
      const repeats=new Map();
      for(const o of visible){
        const key=JSON.stringify([o[0],o[4],o[5],o[6],o[7],o[8],o[9],o[10]]);
        repeats.set(key,(repeats.get(key)??0)+1);
      }
      if(Math.max(...repeats.values())>5)throw Error('Too many identical-looking props in the first scene; vary shape, scale, material or rotation.');
     }
     for(let i=0;i<limit&&progress!==1;i++){
       if(Date.now()>until)throw Error('Optimise step() and frame(): simulation timeout');
       if(++total>(legacy?50000:compact?compactMaxSteps:maxSteps))throw Error('Too long at chapter '+(level+1)+'/'+plan.chapters.length+' after '+total+' steps. Shorten each chapter proportionately.');
       const u=player.call('JSON.stringify(bot())');
       if(!u||![-1,0,1].includes(u.x)||![-1,0,1].includes(u.y)||typeof u.a!=='boolean')throw Error('bot() must return {x:-1|0|1,y:-1|0|1,a:boolean}');
       inputs.push([u.x,u.y,u.a]);
       progress=player.step(u.x,u.y,u.a);
       if(u.x||u.y||u.a)activeSteps++;
       if(i%(legacy?100:20)===0)frame(player);
       if(i===50&&initial===frame(player))throw Error('static scene');
     }
     if(progress!==1)throw Error('bot stuck chapter '+(level+1)+' progress '+progress);
   }finally{player.dispose()}
   if(!legacy){
     let same=0;
     for(let i=1;i<inputs.length;i++){
       same=inputs[i].every((v,k)=>v===inputs[i-1][k])?same+1:0;
       if(same>=180)throw Error('More than 18s with identical input, add decisions in chapter '+(level+1));
     }
     patterns.add(JSON.stringify(inputs));
     // Replay the successful path without the action button, to detect purely cosmetic controls.
     if(!actionMatters&&inputs.some(u=>u[2])){
       const without=open(1.6);
       try{actionMatters=!inputs.some(u=>without.step(u[0],u[1],false)===1)}
       finally{without.dispose()}
     }
   }
   const replay=open(1.6);
   try{
     for(let i=0;i<inputs.length;i++){
       const v=replay.step(...inputs[i]);
       if((v===1)!==(i===inputs.length-1))throw Error('bot replay diverged at '+i);
     }
     if(!legacy)frame(replay);
   }finally{replay.dispose()}
   chapters.push(inputs.length);
 }
 if(legacy){
   if(activeSteps<18000)throw Error('Legacy game below original duration');
 }else{
   const minimum=allowShort?0:compact?compactMinActiveSteps:minSteps;
   if(activeSteps<minimum)throw Error('active steps '+activeSteps+' <'+minimum+'. Add different meaningful challenges; idle time does not count.');
   if(patterns.size<Math.ceil(chapters.length*.75))throw Error('Too many identical chapter solutions. Vary mechanics and choices.');
   if(!actionMatters)throw Error('Action button has no effect on victory. Make action essential.');
 }
 if(used.size>3)throw Error('too many assets');
 return {...(compact?{authoringTier:"compact"}:{}),activeSteps,simulatedMs:total*100,peakObjects,distinctSolutions:patterns.size,chapters,assets:[...used],realTimeVerified:false};
}
