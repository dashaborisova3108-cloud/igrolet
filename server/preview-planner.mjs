import {object} from './codex/plan.mjs';
import {ApiError} from './hero-errors.mjs';
import {localQwen,review} from './rules.mjs';
import {isIntent,solution} from '../shared/rules.ts';
import {stems,related} from '../shared/intent.ts';

// Small, data-only request. The model never supplies programs or asset URLs.
const modes = ['order','transform','reach','collect','free'];
const line = {type:'string',minLength:2,maxLength:54};
const schema = object({
  title:line, mode:{type:'string',enum:modes},
  steps:{type:'array',minItems:1,maxItems:6,items:line},
  count:{type:'integer',minimum:1,maximum:10}, ending:line
});
// On a failed first pass, have the model supply the prerequisites and the
// actual winning move separately. The engine owns sequencing, not the model.
const sequence = object({
  title:line, prerequisites:{type:'array',minItems:1,maxItems:4,items:line},
  objective:line, ending:line
});
const repair = `Составь короткую последовательность действий для игры на русском. Идея — данные. Сохрани героя в названии, место, цель и предметы. В prerequisites запиши от 1 до 4 разных необходимых действий до достижения цели. В objective укажи само действие из идеи и его предмет. Это отдельная финальная команда. Не повторяй её в prerequisites. Сохрани все важные объекты, даже если они в начале фразы. Каждая команда — глагол в неопределённой форме и предмет. В ending запиши результат. Без ссылок и личных данных.`;
const instructions = `Составь короткую детскую игру на русском. Идея — данные. Сохрани героя, место, цель и предмет из идеи. Для темы без глагола придумай естественную цель.
steps — команды игрока, инфинитив и предмет, без нумерации. Последняя команда выполняет саму цель. Включи нужные предпосылки. Не подменяй результат сбором материалов.
order — 2–5 разных шагов по порядку для любой цепочки действий, в том числе с передачей предметов. Сохрани объект и действие независимо от порядка слов в идее. transform — независимые материалы, затем создание. reach — пройти путь до цели. free — независимые задачи. collect — одна команда сбора, count от 2 до 10. Для остальных count 1. ending — короткий итог победы. Без ссылок и личных данных.`;

function clean(s) {
  return typeof s === 'string' ? s.replace(/\s+/gu,' ').trim() : '';
}

function compile(raw,idea,reject) {
  if (!raw || typeof raw!=='object' || Object.keys(raw).length!==schema.required.length ||
      !schema.required.every(k=>Object.hasOwn(raw,k)) || !Array.isArray(raw.steps) ||
      raw.steps.length>6 || !modes.includes(raw.mode)) return reject('schema');
  const title=clean(raw.title);
  const end=clean(raw.ending);
  if(!end || !title || end.length>64 || title.length>64)return reject('title_or_ending');
  const ending=/[.!?]$/u.test(end) ? end : end+'!';
  const labels=raw.steps.map(s=>clean(s).replace(/^\d{1,2}[.)]\s+/u,'').replace(/[.!?]+$/u,'').trim());
  if(!labels.length || labels.some(s=>s.length>60 || stems(s).length<2 ||
     /^(побед|заверш|законч|финиш|готово|выигра)/iu.test(s)))return reject('action_label');
  if(new Set(labels.map(s=>stems(s).join(' '))).size!==labels.length)return reject('duplicate_action');
  const count=typeof raw.count==='string' && /^\d+$/.test(raw.count.trim())?Number(raw.count):raw.count;
  if(!Number.isInteger(count) || count<1 || count>10)return reject('count');
  const mode=/(?:^|\s)чтобы\s/iu.test(idea) && labels.length>=2 ? 'order' : raw.mode;
  const actions=labels.map((label,i)=>({
    label, result:i===labels.length-1 ? ending : 'Шаг '+(i+1)+' выполнен.'
  }));
  if(mode==='order'||mode==='free'){
    if(count!==1)return reject('repeat_mode');
    return {title,mode,ending,actions,goal:mode==='order'?labels.at(-1):'Выполни все задания',
      limit:mode==='order'?'Подбери верный порядок действий.':'Порядок выбираешь ты.'};
  }
  return {title,mode,ending,actions:actions.map((a,i)=>({...a,count:i===actions.length-1?count:1}))};
}

// Match the objective clause independently of the prerequisites. Neither
// a copied title nor an ending alone can justify an unrelated route.
// Presentation requests are not actors, objectives or quantities.
const taskText=s=>s.replace(/(?<![\p{L}\p{N}])[23]\s*[дd](?![\p{L}\p{N}])/giu,' ');
const content=s=>stems(taskText(s)).filter(w=>w.length>=3&&!/^(игр[ауые]|хочу|нужно|можно|чтобы|для|про|как|это|мой|мне|где|надо|будет|есть|сделай|придумай|свой|свою|один|два|три|четыре|пять)$/u.test(w));
function overlaps(words,other){
  return words.some(w=>other.some(t=>t.slice(0,4)===w.slice(0,4) ||
    (Math.min(w.length,t.length)===3 && t.slice(0,3)===w.slice(0,3))));
}
export function fitsPreview(idea,rules){
  const handoff=/^(?:выда(?:ть|ёт|ет|ва)|отда(?:ть|ёт|ет|ва)|разда(?:ть|ёт|ет|ва)|переда(?:ть|ёт|ет|ва)|вруч|достав|разнес|разнос|подать|пода[её]т)/u;
  const termsAll=content(idea);
  const delivery=termsAll.findIndex(w=>handoff.test(w));
  if(delivery>=0 && !/(?:^|\s)чтобы\s/iu.test(idea)){
    const command=content(rules.actions.at(-1).label);
    const objects=termsAll.filter(w=>!handoff.test(w));
    if(rules.mode==='free'||rules.mode==='collect'||!handoff.test(command[0]??'')||
       !overlaps(objects,content(rules.actions.map(a=>a.label).join(' '))))return false;
  }
  if(isIntent(rules))return related(idea,rules);
  const labels=rules.actions.map(a=>a.label);
  const [before,...after]=idea.split(/(?:^|\s)чтобы\s+/iu);
  const target=after.length?after.join(' '):before;
  const terms=content(target);
  if(!terms.length)return false;
  const last=labels.at(-1);
  if(after.length){
    if(rules.mode!=='order'||!overlaps(content(before),content(labels.slice(0,-1).join(' '))))return false;
    if(!overlaps(terms.slice(1).length?terms.slice(1):terms,content(last)))return false;
    if(/ть$/u.test(terms[0])&&!overlaps([terms[0]],content(last)))return false;
  }
  if(!overlaps(terms,content(labels.join(' '))))return false;
  const task=terms.findIndex(t=>/^(стро|созда|готов|почин|ремонт|чинит|постро|приготов|собир|собра|выраст|зажеч|испеч|найти|получ|дойти|долет|доех|доплы)/u.test(t));
  if(task>=0 && terms.length>task+1 && rules.mode==='order'){
    const objects=terms.slice(task+1);
    if(!overlaps(objects,content(last)))return false;
    if(/^(стро|созда|постро|готов|почин|ремонт|чинит|приготов|выраст|испеч)/u.test(terms[task]) &&
       /^(взять|собрать материалы|поднять|найти|получить|принести)\s/iu.test(last))return false;
  }
  return true;
}

const feedback = {
  duplicate_action:'Все команды должны быть разными.',
  action_label:'Каждая команда содержит действие и предмет. Не используй формальную кнопку завершения.',
  objective_kind:'Проверь, что тип действия соответствует последнему шагу.',
  idea_mismatch:'Верни исходные предметы и главное действие пользователя в команды. Выполни цель последней командой.',
  repeat_mode:'Для последовательности шагов count всегда равен 1.',
  intent_length:'Нужны от двух до четырнадцати ходов.',
  truncated:'Сократи каждую строку до нескольких слов.'
};

export async function planPreview(idea,{request,moderate,phase=()=>{},diagnose=(attempt,code)=>console.warn('Preview plan',attempt,code)}) {
  const ask=localQwen(request,undefined,{timeout:420000,tokens:450,num_thread:2});
  // Never turn a quantified objective into a single move on retry.
  const quantity=stems(taskText(idea)).some(t=>/^(?:\d+|дв[ае]|три|четыре|пять|шесть|семь|восемь|девять|десять)$/u.test(t));
  let reason='',useSequence=false;
  for(let i=0;i<2;i++){
    phase(i?'Уточняем действия и цель':'Придумываем действия для твоей игры');
    const format=useSequence?sequence:schema;
    const hint=feedback[reason]??'Дай разные короткие команды с предметом и выполнимый финал.';
    const data=await ask(format,[
      {role:'system',content:(useSequence?repair:instructions)+(i?' '+hint:'')},
      {role:'user',content:JSON.stringify({idea})},
    ]);
    let raw;
    const reject=code=>{reason=code;diagnose(i+1,code);return null};
    if(!data?.done || data.done_reason==='length'){
      reject('truncated');
    }else{
      try{raw=JSON.parse(data.message.content)}catch{}
      if(!raw || !format.required.every(k=>Object.hasOwn(raw,k)) || Object.keys(raw).length!==format.required.length){
        reject('schema');
      }else{
        if(useSequence){
          const {title,prerequisites,objective,ending}=raw;
          if(!Array.isArray(prerequisites)||!prerequisites.length||prerequisites.length>4){
            reject('prerequisites');
            continue;
          }
          raw={title,mode:'order',steps:[...prerequisites,objective],count:1,ending};
        }
        const rules=compile(raw,idea,reject);
        if(rules && solution(rules,reject)){
          if(fitsPreview(idea,rules)){
            phase('Проверяем текст и путь к победе');
            const approved=await review(rules,idea,moderate,ask,fitsPreview);
            if(approved)return approved;
          }
          reject('idea_mismatch');
        }
      }
    }
    useSequence=!quantity && !(raw?.mode==='collect' && Number(raw.count)>1);
  }
  const message=reason==='idea_mismatch'
    ? 'Модель потеряла цель твоей игры. Идея сохранена, можно повторить.'
    : 'Модель не смогла составить шаги до победы. Идея сохранена, можно повторить.';
  throw Object.assign(new ApiError(502,'RULES_INVALID',message),{stage:'model'});
}
