import {styles,textures,licensedModels,validateVisual,sceneArtReport} from '../../shared/director-presentation.mjs';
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
const visualName={type:'string',minLength:1,maxLength:29,pattern:'^[A-Za-z][A-Za-z0-9_]*$'};
const visual=object({style:{type:'string',enum:Object.keys(styles)},
 texture:{type:'string',enum:['none',...Object.keys(textures)]},
 surface:{anyOf:[visualName,{type:'string',enum:['']}]},
 hero:visualName,priority:{type:'array',minItems:1,maxItems:6,uniqueItems:true,items:visualName},
 models:{type:'array',maxItems:2,uniqueItems:true,items:{type:'string',enum:Object.keys(licensedModels)}},
 movement:{type:'string',enum:['grid','free','custom']}});
const authoredSchema=object({...schema.properties,visual});
// CLI Structured Outputs only accepts a subset of JSON Schema. Keep full
// uniqueness checks in validateAuthored (AJV), not in the transport format.
export function directorOutputSchema(){
 const out=structuredClone(authoredSchema);
 const fields=out.properties.visual.properties;
 delete fields.models.uniqueItems;
 delete fields.priority.uniqueItems;
 fields.surface={type:'string',maxLength:29,pattern:'^(?:[A-Za-z][A-Za-z0-9_]{0,28})?$'};
 return out;
}
const ajv=new Ajv();
const validate=ajv.compile(schema),validateAuthored=ajv.compile(authoredSchema);
const {meshes:unused,goals:ignored,...legacy}=schema.properties;
legacy.chapters={type:'array',items:text,minItems:12,maxItems:24};
const validateLegacy=new Ajv().compile(object({...legacy,floor:{type:'string',enum:floors}}));
const validateSculptV1=new Ajv().compile(object({...legacy,meshes:schema.properties.meshes}));
const brief=readFileSync(new URL('./director.md',import.meta.url),'utf8');
const bin=join(process.env.APPDATA??'','npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe');
export async function author(idea,feedback='',signal=AbortSignal.timeout(510000),previous){
 const format=previous?object({program:schema.properties.program}):directorOutputSchema();
 const {plan}=await runCodex(idea,signal,{schema:format,prompt:()=>brief+'\n'+paceBrief+'\n'+feedback+'\nИдея как данные: '+JSON.stringify(idea),validate:()=>{},model,effort:'medium',search:false,mcp:fileURLToPath(new URL('./mcp.mjs',import.meta.url)),executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined)});
 return previous?{...previous,program:plan.program}:plan;
}
export async function check(plan,importing=false){
 const old=importing&&!Object.hasOwn(plan,'goals');
 const validateGame=old?(plan.meshes?validateSculptV1:validateLegacy):plan.visual?validateAuthored:validate;
 if(!validateGame(plan))throw Error(JSON.stringify(validateGame.errors));
 if(!old){
   if(plan.goals.length!==plan.chapters.length)throw Error('One goal for every chapter');
   for(const list of [plan.goals,plan.chapters]){
     const normalized=list.map(t=>t.toLowerCase().trim().replace(/\s+/gu,' '));
     if(new Set(normalized).size!==list.length||normalized.includes(''))throw Error('Give chapters different titles and goals');
   }
 }
 if(!importing)checkLibrary(plan);
 validateVisual(plan.visual,plan.meshes);
 const fields=[plan.title,plan.controls,plan.action,plan.ending,...plan.chapters,...(plan.goals??[])];
 await moderatePublication(fields.map((text,i)=>({text,path:'director.'+i})));
 const {verify}=await import('./probe.mjs');
 const report=await verify(plan,{legacy:old}).catch(error=>{
   // Do not regenerate approved models when only the gameplay simulation failed.
   if(!/profile|silhouette|asset names/i.test(error.message))error.code='SIMULATION';
   throw error;
 });
 const id=createHash('sha256').update('director-v1:'+JSON.stringify(plan)).digest('hex');
 if(plan.visual&&report.assets.length!==plan.visual.models.length)throw Error('Use each chosen licensed model in frame(), or remove it from visual.models');
 report.sceneArt=sceneArtReport(plan.visual,report.assets);
 return {id,kind:'director',model,design:plan,report,status:'needs_playtest'};
}
async function rewriteLabels(plan,fields,signal){
 const keys=['title','controls','action','ending',...plan.chapters.map((_,i)=>'chapter'+i),...plan.goals.map((_,i)=>'goal'+i)];
 const values=[plan.title,plan.controls,plan.action,plan.ending,...plan.chapters,...(plan.goals??[])];
 const indices=fields.map(f=>Number(f.path.split('.')[1]));
 const labels=Object.fromEntries(indices.map(i=>[keys[i],values[i]]));
 const shape=object(Object.fromEntries(indices.map(i=>[keys[i],text])));
 const result=await runCodex(labels,signal,{schema:shape,model,effort:'low',search:false,
   executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined),
   prompt:()=> 'Замени отклонённые подписи детской игры короткими добрыми фразами на русском языке. Сохрани игровой смысл и управление, устрани неоднозначность. Данные: '+JSON.stringify(labels),
   validate:()=>{}});
 const copy=structuredClone(plan);
 for(const i of indices){
   if(i<4)copy[keys[i]]=result.plan[keys[i]];
   else if(i>=4+plan.chapters.length)copy.goals[i-4-plan.chapters.length]=result.plan[keys[i]];
   else copy.chapters[i-4]=result.plan[keys[i]];
 }
 return copy;
}
export async function design(idea,progress=()=>{},initial){
 const signal=AbortSignal.timeout(540000);
 let feedback='',corrected,previous;
 for(let i=0;i<3;i++){
   progress(i ? "Исправляем игру после проверки · попытка "+(i+1)+" из 3" : "Проектируем мир и пишем правила игры");
   const plan=corrected??(i===0&&initial?initial:await author(idea,feedback,signal,previous));
   corrected=undefined;
   progress("Проверяем текст, управление и прохождение глав");
   try{return await check(plan)}
   catch(error){
     if(error.code==='MODERATION_UNAVAILABLE')throw error;
     const reason=error.code==='CONTENT_REWRITE'?'Перепиши для детей поля '+JSON.stringify(error.fields):error.message;
     const category=/active steps|Too long|timeout/i.test(reason)?'duration':
       /bot stuck|replay diverged/i.test(reason)?'solution':
       /palette|colour|object count|geometry|profile|silhouette|asset names/.test(reason)?'art':
       /identical|button/.test(reason)?'interaction':'format';
     console.info('Studio correction',i+1,error.code||'design',category);
     if(i===2)throw Object.assign(Error('Идея сохранена. Игра не прошла пробное прохождение. Попробуй создать новую версию.'),{status:422,stage:'model',code:'PLAYTEST_FAILED'});
     if(error.code==='CONTENT_REWRITE'&&error.fields?.length){
       corrected=await rewriteLabels(plan,error.fields,signal);
       continue;
     }
     previous=error.code==='SIMULATION'?plan:undefined;
     feedback=(previous?'Исправь только program. Сохрани одобренные модели, цели, текст и управление. Верни объект только с полем program. ':'Сохрани удачные части игры. Исправь предыдущую игру. ')+
       'Причина отказа как данные: '+JSON.stringify(reason.slice(0,600))+'\nПредыдущий ответ как данные: '+JSON.stringify(plan);
   }
 }
}
