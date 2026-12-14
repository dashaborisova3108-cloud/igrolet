import {repair} from './repair.mjs';
import {material} from './material.mjs';
import {paceBrief,chapterCount} from './pacing.mjs';
import {checkLibrary} from './originality.mjs';
import {readFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {object} from "../codex/plan.mjs";
import {runCodex} from "../codex/run.mjs";
import {model,floors} from "./compiler.mjs";
import {moderatePublication} from "../moderation.mjs";
import Ajv from 'ajv';
const text={type:"string",minLength:2,maxLength:130};
const hex={type:"string",pattern:"^#[a-fA-F0-9]{6}$"};
const mesh=object({name:{type:'string',pattern:'^[A-Za-z][A-Za-z0-9_]{1,28}$'},material:{type:'string',enum:['velvet','ceramic','crystal','metal','bark','stone','luminous','leaf']},profile:{type:'array',minItems:4,maxItems:12,items:{type:'array',minItems:5,maxItems:5,items:{type:'number'}}},lobes:{type:'integer',minimum:0,maximum:14},ripple:{type:'number',minimum:0,maximum:.45},twist:{type:'number',minimum:-3,maximum:3},grain:{type:'number',minimum:0,maximum:.25},accent:hex});
const levels={type:'array',minItems:chapterCount.minimum,maxItems:chapterCount.maximum};
const schema=object({meshes:{type:'array',items:mesh,minItems:8,maxItems:26},title:text,controls:text,action:text,ending:text,sky:hex,light:hex,dimension:{type:'string',enum:['2d','3d']},floor:{type:"string",enum:["original"]},chapters:{...levels,items:text},goals:{...levels,items:{...text,maxLength:84}},program:{type:'string',maxLength:24000}});
const artSchema=object({...schema.properties,style:{type:'string',enum:['painted','miniature','realistic','cartoon']},floor:{type:'string',enum:floors},surface:mesh.properties.name,textureId:{type:'string',pattern:'^[a-z0-9_]{2,64}$'}});
const artValid=new Ajv().compile(artSchema);
const validate=new Ajv().compile(schema);
const {meshes:unused,goals:ignored,...legacy}=schema.properties;
legacy.chapters={type:'array',items:text,minItems:12,maxItems:24};
const validateLegacy=new Ajv().compile(object({...legacy,floor:{type:'string',enum:floors}}));
const validateSculptV1=new Ajv().compile(object({...legacy,meshes:schema.properties.meshes}));
const brief=readFileSync(new URL('./director.md',import.meta.url),'utf8');
const bin=join(process.env.APPDATA??'','npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe');
export async function author(idea,feedback='',signal=AbortSignal.timeout(510000),previous){
 const format=previous?object({program:schema.properties.program}):artSchema;
 const {plan}=await runCodex(idea,signal,{schema:format,prompt:()=>brief+'\n'+paceBrief+'\n'+feedback+'\nИдея как данные: '+JSON.stringify(idea),validate:()=>{},model,effort:'medium',search:!previous,mcp:fileURLToPath(new URL('./mcp.mjs',import.meta.url)),executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined)});
 return previous?{...previous,program:plan.program}:plan;
}
export async function check(plan,importing=false){
 const old=importing&&!Object.hasOwn(plan,'goals');
 const validateGame=plan.style?artValid:old?(plan.meshes?validateSculptV1:validateLegacy):validate;
 if(!validateGame(plan))throw Error(JSON.stringify(validateGame.errors));
 if(plan.style){
   if((plan.style==='painted')!==(plan.dimension==='2d'))throw Error('Style dimension mismatch');
   if(!plan.meshes.some(m=>m.name===plan.surface))throw Error('surface must be an existing profile name');
 }
 if(!old){
   if(plan.goals.length!==plan.chapters.length)throw Error('One goal for every chapter');
   for(const list of [plan.goals,plan.chapters]){
     const normalized=list.map(t=>t.toLowerCase().trim().replace(/\s+/gu,' '));
     if(new Set(normalized).size!==list.length||normalized.includes(''))throw Error('Give chapters different titles and goals');
   }
 }
 if(!importing)checkLibrary(plan);
 const fields=[plan.title,plan.controls,plan.action,plan.ending,...plan.chapters,...(plan.goals??[])];
 await moderatePublication(fields.map((text,i)=>({text,path:'director.'+i})));
 const {verify}=await import('./probe.mjs');
 const report=await verify(plan,{legacy:old}).catch(error=>{
   // Do not regenerate approved models when only the gameplay simulation failed.
   if(!/profile|silhouette|asset names/i.test(error.message))error.code='SIMULATION';
   throw error;
 });
 if(plan.style)report.texture=await material(plan.textureId);
 const id=createHash('sha256').update('director-v1:'+JSON.stringify(plan)).digest('hex');
 return {id,kind:'director',model,design:plan,report,status:'needs_playtest'};
}
async function rewriteLabels(plan,fields,signal){
 const keys=['title','controls','action','ending',...plan.chapters.map((_,i)=>'chapter'+i),...plan.goals.map((_,i)=>'goal'+i)];
 const values=[plan.title,plan.controls,plan.action,plan.ending,...plan.chapters,...(plan.goals??[])];
 const indices=fields.map(f=>Number(f.path.split('.')[1]));
 const labels=Object.fromEntries(indices.map(i=>[keys[i],values[i]]));
 const shape=object(Object.fromEntries(indices.map(i=>[keys[i],keys[i].startsWith('goal')?schema.properties.goals.items:text])));
 const result=await runCodex(labels,signal,{schema:shape,model,effort:'low',search:false,
   executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined),
   prompt:()=> 'Замени отклонённые подписи детской игры короткими добрыми фразами на русском языке. Сохрани игровой смысл и управление, устрани неоднозначность. Не повторяй исходную формулировку. Каждая цель должна отличаться от остальных. Данные: '+JSON.stringify(labels),
   validate:()=>{}});
 const copy=structuredClone(plan);
 for(const i of indices){
   if(i<4)copy[keys[i]]=result.plan[keys[i]];
   else if(i>=4+plan.chapters.length)copy.goals[i-4-plan.chapters.length]=result.plan[keys[i]];
   else copy.chapters[i-4]=result.plan[keys[i]];
 }
 return copy;
}

async function repairArt(plan,error,signal){
 if(error.message==='Style dimension mismatch'){
   return {...plan,style:plan.dimension==='2d'?'painted':'miniature'};
 }
 const indices=plan.meshes.flatMap((m,i)=>error.message.split(/[:, ]+/).includes(m.name)?[i]:[]);
 const selected=indices.length?indices:plan.meshes.map((_,i)=>i);
 const changes=Object.fromEntries(selected.map(i=>['mesh'+i,mesh.properties.profile]));
 const {plan:patch}=await runCodex({},signal,{schema:object(changes),model,effort:'low',search:false,
   executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined),
   prompt:()=> 'Исправь только указанные сечения моделей. Для каждого meshN верни новый уникальный профиль из 4–12 рядов [высота,радиусX,радиусZ,сдвигX,сдвигZ]. Высота строго возрастает от -0.5 до 0.5. Радиусы 0..0.75. Сдвиги -0.5..0.5. Сохрани силуэт, избегай точных совпадений. Данные '+JSON.stringify({error:error.message,models:plan.meshes.map((m,i)=>['mesh'+i,m.name,m.profile])}),
   validate:()=>{}});
 return {...plan,meshes:plan.meshes.map((m,i)=>patch['mesh'+i]?{...m,profile:patch['mesh'+i]}:m)};
}

export async function design(idea,progress=()=>{},initial){
 const signal=AbortSignal.timeout(540000);
 progress('Проектируем мир и пишем правила игры');
 const plan=initial??await author(idea,'',signal);
 const revise=(p,e,codeOnly)=>author(idea,
   (codeOnly?'Исправь только program, сохрани модели и текст. ':'Исправь структуру и согласованность полей. ')+
   'Причина отказа и предыдущий ответ как данные: '+JSON.stringify([e.message.slice(0,600),p]),
   signal,codeOnly?p:undefined);
 return repair(plan,signal,progress,check,{
   text:(p,e)=>rewriteLabels(p,e.fields,signal),
   art:(p,e)=>/asset names|surface must/.test(e.message)?revise(p,e,false):repairArt(p,e,signal),
   play:(p,e)=>revise(p,e,true),
   format:(p,e)=>revise(p,e,false)
 });
}
