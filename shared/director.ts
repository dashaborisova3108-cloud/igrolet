export const assets=['Fox','ToyCar','Robot','Lantern','WaterBottle','Avocado','BarramundiFish'];
const shapes=['box','ball','cone','cylinder','ring','ground','glow',...assets];
export type Sculpture={name:string;material:string;profile:number[][];lobes:number;ripple:number;twist:number;grain:number;accent:string};
export type SceneVisual={style:'storybook'|'painted'|'diorama'|'natural';texture:string;surface:string;hero:string;priority:string[];models:string[];movement:'grid'|'free'|'custom'};
export type SceneArtReport={style?:string|null;texture?:{label:string;source:string;license:string}|null;fallbacks?:string[];licensedModels?:string[]};
export type GameCode={visual?:SceneVisual;meshes?:Sculpture[];title:string;controls:string;action:string;ending:string;dimension:'2d'|'3d';floor:string;sky:string;light:string;chapters:string[];goals?:string[];program:string};
export type HeroLook = {applied: true; color: string; accent: string; accessory:string; width:number; height:number};
export type Generated={kind:'director';id:string;model:string;design:GameCode;heroLook?:HeroLook;artSeed?:string;publicationId?:string;assetCredits?:Record<string,unknown>;report:{assets:string[];activeSteps:number;sceneArt?:SceneArtReport;simulatedMs?:number}};
export type Frame={eye:number[];look:number[];objects:[string,number,number,number,number,number,number,string,number,number,number][]};
export function checkFrame(f:Frame,allowed=shapes){
 const finite=(v:number)=>Number.isFinite(v)&&Math.abs(v)<=20000;
 for(const v of [f?.eye,f?.look])if(!Array.isArray(v)||v.length!==3||!v.every(finite))throw Error('frame camera');
 if(!Array.isArray(f.objects)||f.objects.length<8||f.objects.length>260)throw Error('frame object count '+f.objects?.length);
 let count=0;
 for(const o of f.objects){
   if(!Array.isArray(o)||o.length!==11||!allowed.includes(o[0])||typeof o[7]!=='string'||!/^#[0-9a-f]{6}$/i.test(o[7])||o.some((v,i)=>i!==0&&i!==7&&!finite(Number.isFinite(v)?Number(v):NaN))||o[4]<=0||o[5]<=0||o[6]<=0)throw Error('bad object '+JSON.stringify(o).slice(0,160));
   if(assets.includes(o[0])&&++count>12)throw Error('too many GLB');
 }
 return f;
}
// QuickJS gets no native functions, browser objects, system modules or file handles.
export function createGameVM(engine:import('../web/node_modules/quickjs-emscripten/dist/index').QuickJSWASMModule,plan:GameCode,level:number,aspect:number){
 const allowed=plan.meshes?[...plan.meshes.map(m=>m.name),...(plan.visual?.models??[]).filter(n=>assets.includes(n))]:undefined;
 const vm=engine.newContext();
 vm.runtime.setMemoryLimit(12*1024*1024);
 vm.runtime.setMaxStackSize(256*1024);
 let deadline=0;
 vm.runtime.setInterruptHandler(()=>Date.now()>deadline);
 function call(code:string,ms=70){
   deadline=Date.now()+ms;
   const result=vm.evalCode(code);
   if(result.error){
     const err=vm.getProp(result.error,'message');
     try{throw Error(vm.getString(err).slice(0,180)||'runtime error')}
     finally{err.dispose();result.error.dispose()}
   }
   const v=result.value;
   try{
     if(vm.typeof(v)==='number')return vm.getNumber(v);
     if(vm.typeof(v)!=='string')throw Error('expected JSON string or numeric progress');
     const str=vm.getString(v);
     if(str.length>180000)throw Error('frame too large');
     return JSON.parse(str);
   }finally{v.dispose()}
 }
 try{call('const level='+Number(level)+',levels='+plan.chapters.length+',aspect='+Number(aspect)+';\n'+plan.program+'\n;0',220)}
 catch(e){vm.dispose();throw e}
 return {call,frame:()=>checkFrame(call('JSON.stringify(frame())'),allowed),step:(x:number,y:number,a:boolean)=>{
   const v=call('step(0.1,{x:'+Number(x)+',y:'+Number(y)+',a:'+Boolean(a)+'})');
   if(!Number.isFinite(v)||v<0||v>1)throw Error('progress outside 0..1');return Number(v)
 },dispose:()=>vm.dispose()};
}
