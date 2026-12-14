import {createHash} from 'node:crypto';
import Ajv from 'ajv';
import {object} from '../codex/plan.mjs';

import {moderatePublication} from '../moderation.mjs';
import {model} from './compiler.mjs';
const text=maxLength=>({type:'string',minLength:2,maxLength});
const pick=values=>({type:'string',enum:values.split(' ')});
const chapter=object({title:text(34),goal:text(104),hint:text(110),place:pick('hills mushrooms trees desert'),terrain:pick('dirt grass purple sand snow stone'),time:pick('sunset day dusk dawn'),route:pick('towers ravine terraces'),challenge:pick('memory rhythm pairs order'),item:pick('star key_blue coin_gold gem_red gem_green gem_blue heart mushroom_red')});
const schema=object({title:text(46),hero:pick('green beige yellow pink purple'),ending:text(140),chapters:{type:'array',minItems:10,maxItems:10,items:chapter}});
const valid=new Ajv().compile(schema);
export async function checkTrail(plan){
 if(!valid(plan))throw Error(JSON.stringify(valid.errors));
 const chapters=plan.chapters;
 if([plan.ending,...chapters.flatMap(c=>[c.goal,c.hint])].some(t=>!/[.!?…]$/u.test(t.trim())))throw Error('Заверши каждую фразу и поставь точку.');

 for(const [key,n] of [['title',10]]){
   if(new Set(chapters.map(c=>c[key].trim().toLowerCase())).size<n)throw Error('Нужно разных '+key+' — '+n);
 }
 const fields=[plan.title,plan.ending,...chapters.flatMap(c=>[c.title,c.goal,c.hint])].map((text,i)=>({text,path:'trail.'+i}));
 const bad=fields.filter(f=>/[{}\[\]<>]|"key"|"label"/u.test(f.text));
 if(bad.length)throw Object.assign(Error('Invalid label'),{code:'CONTENT_REWRITE',fields:bad});
 await moderatePublication(fields);
 const id=createHash('sha256').update('trail-v1:'+JSON.stringify(plan)).digest('hex');
 const {verifyTrail}=await import('../../shared/trail.ts');
 const report=verifyTrail(plan);
 return {id,kind:'trail',design:plan,report,model,status:'needs_playtest'};
}
