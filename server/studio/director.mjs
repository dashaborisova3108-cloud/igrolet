import {styles,textures,licensedModels,validateVisual,sceneArtReport} from '../../shared/director-presentation.mjs';
import {compactBrief,compactChapters,chapterCount} from './pacing.mjs';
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
const levels={type:'array',minItems:compactChapters.minimum,maxItems:chapterCount.maximum};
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
 out.properties.chapters.maxItems=compactChapters.maximum;
 out.properties.goals.maxItems=compactChapters.maximum;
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
 const {plan}=await runCodex(idea,signal,{schema:format,prompt:()=>brief+'\nПроверка оформления: короткие добрые подписи, буквально объясняющие цель и действие. Используй простую лексику без двусмысленностей. Перед ответом сверь длины подписей, названия моделей в frame() и visual, и список реально использованных лицензированных моделей.\n'+compactBrief+'\n'+feedback+'\nИдея как данные: '+JSON.stringify(idea),validate:()=>{},model,effort:'medium',search:false,mcp:fileURLToPath(new URL('./mcp.mjs',import.meta.url)),executable:process.env.IGROLET_CODEX || (process.platform==='win32'&&existsSync(bin)?bin:undefined)});
 return previous?{...previous,program:plan.program}:plan;
}
function validatePlan(plan,importing){
 const old=importing&&!Object.hasOwn(plan,'goals');
 const validateGame=old?(plan.meshes?validateSculptV1:validateLegacy):plan.visual?validateAuthored:validate;
 if(!validateGame(plan))throw Error(JSON.stringify(validateGame.errors));
 return old;
}
function validateDetails(plan,old,importing){
 if(!old){
   if(!importing&&plan.chapters.length>compactChapters.maximum)throw Error('Use 3–6 chapters for a new game, not more');
   if(plan.goals.length!==plan.chapters.length)throw Error('One goal for every chapter');
   for(const list of [plan.goals,plan.chapters]){
     const normalized=list.map(t=>t.toLowerCase().trim().replace(/\s+/gu,' '));
     if(new Set(normalized).size!==list.length||normalized.includes(''))throw Error('Give chapters different titles and goals');
   }
 }
 validateVisual(plan.visual,plan.meshes);
  if(!importing)checkLibrary(plan);
}
async function inspectPlaytest(plan,old,compact,allowShort=false){
 const {verify}=await import('./probe.mjs');
 const report=await verify(plan,{legacy:old,compact,allowShort}).catch(error=>{
   if(!/profile|silhouette|asset names/i.test(error.message))error.code='SIMULATION';
   throw error;
 });
 if(plan.visual&&report.assets.length!==plan.visual.models.length)throw Error('Use each chosen licensed model in frame(), or remove it from visual.models');
 report.sceneArt=sceneArtReport(plan.visual,report.assets);
 return report;
}
// Same format, visual and gameplay checks as the server. Moderation is still
// performed by the public gate, not by the authoring tool.
export async function preflightDirector(plan){
 if(!plan?.visual)throw Error('Missing required visual settings');
 const old=validatePlan(plan,false);
 validateDetails(plan,old,false);
 return inspectPlaytest(plan,old,true);
}
export async function check(plan,importing=false,{moderate=moderatePublication,playtest=inspectPlaytest}={}){
 const old=validatePlan(plan,importing);
 const fields=[plan.title,plan.controls,plan.action,plan.ending,...plan.chapters,...(plan.goals??[])];
 const [content,game]=await Promise.allSettled([
   Promise.resolve().then(()=>moderate(fields.map((text,i)=>({text,path:'director.'+i})))),
   Promise.resolve().then(()=>{validateDetails(plan,old,importing);return playtest(plan,old,!importing,importing)})
 ]);
 if(content.status==='rejected'&&content.reason?.code!=='CONTENT_REWRITE')throw content.reason;
 if(content.status==='rejected'&&game.status==='rejected'){
   throw Object.assign(Error('Текст: '+JSON.stringify(content.reason.fields??[])+'; игра: '+String(game.reason?.message??'').slice(0,380)),{code:'DIRECTOR_MULTIPLE'});
 }
 if(content.status==='rejected')throw content.reason;
 if(game.status==='rejected')throw game.reason;
 const id=createHash('sha256').update('director-v1:'+JSON.stringify(plan)).digest('hex');
 return {id,kind:'director',model,design:plan,report:game.value,status:'needs_playtest'};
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
function failure(error, stage){
 const code=error?.code;
 if(code==='ABORT_ERR'||code==='ETIMEDOUT'||error?.name==='TimeoutError'||error?.name==='AbortError')
   return Object.assign(Error(`Время истекло на этапе «${stage}». Идея осталась в поле; повторный запрос не отправлен.`),{status:504,stage:'studio',code:'ABORT_ERR'});
 return error;
}
export async function design(idea,progress=()=>{},initial,steps={}){
 const signal=steps.signal??AbortSignal.timeout(540000);
 const make=steps.author??author, inspect=steps.check??check, rewrite=steps.rewriteLabels??rewriteLabels;
 let stage='создание игры';
 try{
   signal.throwIfAborted();
   progress("Проектируем мир и пишем правила игры");
   let plan=initial??await make(idea,'',signal);
   for(let i=0;i<2;i++){
     stage='проверка игры';
     progress("Проверяем текст, управление и прохождение глав");
     try{signal.throwIfAborted();const result=await inspect(plan);signal.throwIfAborted();return result}
     catch(error){
       if(error.code==='MODERATION_UNAVAILABLE')throw error;
       const content=error.code==='CONTENT_REWRITE';
       const simulation=error.code==='SIMULATION';
       const multiple=error.code==='DIRECTOR_MULTIPLE';
       const reason=content?'Перепиши для детей поля '+JSON.stringify(error.fields):error.message;
       const category=/active steps|Too long|timeout/i.test(reason)?'duration':
         /bot stuck|replay diverged/i.test(reason)?'solution':
         /palette|colour|object count|geometry|profile|silhouette|asset names/.test(reason)?'art':
         /identical|button/.test(reason)?'interaction':'format';
       console.info('Studio check failed',i+1,error.code||'design',category);
       if(i===1||signal.aborted||(content&&!error.fields?.length)){
         if(signal.aborted)throw signal.reason;
         const message=content?'Текст игры не прошёл модерацию. Сама идея осталась в поле.':
           simulation?'Игра не прошла проверку управления или прохождения. Идея осталась в поле.':
           multiple?'И текст, и оформление или прохождение не прошли проверку. Идея осталась в поле.':
           'Формат или оформление игры не прошли проверку. Идея осталась в поле.';
         throw Object.assign(Error(message),{status:422,stage:content?'moderation':'model',code:content?'CONTENT_REWRITE':'PLAYTEST_FAILED'});
       }
       stage=content?'исправление текста':simulation?'исправление управления':'исправление формата или оформления';
       progress('Исправляем результат проверки · одна попытка');
       if(content)plan=await rewrite(plan,error.fields,signal);
       else {
         const feedback=(simulation?'Исправь только program. Сохрани одобренные модели, цели, текст и управление. Верни объект только с полем program. ':
           'Исправь указанную ошибку, не меняй остальные поля. Верни полную схему. ')+
           'Причина отказа как данные: '+JSON.stringify(reason.slice(0,600))+'\nПредыдущий ответ как данные: '+JSON.stringify(plan);
         plan=await make(idea,feedback,signal,simulation?plan:undefined);
       }
     }
   }
 }catch(error){throw failure(error,stage)}
}
