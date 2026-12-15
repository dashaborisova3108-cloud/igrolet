import {storySchema,storyPrompt} from './story.mjs';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {mkdtemp, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {schema, prompt,checkShape} from './blueprint.mjs';
import {routePrompt, routeSchema, yodaRouteTheme} from './space-route.mjs';
import {directorSchema, selectedSchema, directorPromptV2} from './director.mjs';
import {resolveAssets, selectAssets} from './asset-resolver.mjs';
import { validDirector } from '../../shared/director.ts';
import {tableKinds} from '../../shared/table-game.ts';
import {resolveIntent, catchTarget} from './intent.mjs';
import {tableSchema,tablePrompt,checkTable} from './table.mjs';
import {runProject,codeSchema} from './project.mjs';

export function parseTurn(stdout, format = schema) {
  let thread, answer, done=false;
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const event=JSON.parse(line);
    if (event.type==='thread.started') thread=event.thread_id;
    if (event.type==='turn.failed' || event.type==='error') throw Error('Codex failed');
    if (event.type==='item.completed' && event.item.type==='agent_message') answer=event.item.text;
    if (event.type==='turn.completed') done=true;
  }
  if (!done || !answer || !thread) throw Error('Incomplete Codex session');
  const plan=JSON.parse(answer);
  if(format===codeSchema) {
    if(!plan || Object.keys(plan).length!==1 || !plan.files ||
      Object.keys(plan.files).length!==Object.keys(codeSchema.properties.files.properties).length ||
      Object.keys(codeSchema.properties.files.properties).some(k=>typeof plan.files[k]!=='string' ||
        !plan.files[k].trim() || plan.files[k].length>26000)) throw Error('Invalid project files');
  } else checkShape(plan, format);
  if(format.properties?.format?.enum?.includes('table-v1') && !validTablePlan(plan)) throw Error('Invalid table game');
  if ((format===directorSchema || format.properties?.format?.enum?.includes('director-v2')) && !validDirector(plan)) throw Error('Invalid director route');
  return {thread,plan};
}

async function runFormat(job, signal, format, makePrompt, refs=[]) {
  const cwd=await mkdtemp(join(tmpdir(),'igrolet-'));
  try {
    await writeFile(join(cwd,'format.json'),JSON.stringify(format));
    const env={};
    for (const name of ['PATH','SystemRoot','TEMP','TMP','USERPROFILE','HOME','LOCALAPPDATA','APPDATA','PROGRAMDATA','ProgramFiles','PATHEXT','LANG','COMSPEC','HOMEDRIVE','HOMEPATH']) {
      if(process.env[name]) env[name]=process.env[name];
    }
    const images=[];
    for(const ref of refs) {
      if(ref.path) images.push(ref.path);
      else {const path=join(cwd,ref.name);await writeFile(path,ref.bytes);images.push(path);}
    }
    const args=['exec','--ignore-user-config','--skip-git-repo-check','--sandbox','read-only',
      '--model',process.env.IGROLET_MODEL || 'gpt-6.2-sol','-c','model_reasoning_effort="medium"',
      '-c','approval_policy="never"','-c','web_search="disabled"',
      ...['shell_tool','unified_exec','apps','plugins','computer_use','in_app_browser','multi_agent','image_generation','hooks'].flatMap(f=>['--disable',f]),
      ...images.flatMap(path=>['--image',path]),'--json','--output-schema','format.json','-'];
    return await new Promise((resolve,reject)=>{
      signal.throwIfAborted();
      const p=spawn(process.env.IGROLET_CODEX || 'codex',args,{cwd,env,shell:false,windowsHide:true,signal});
      let out='',diagnostic='';
      p.on('error',reject);
      p.stdin.on('error',()=>{});
      p.stdout.setEncoding('utf8').on('data',chunk=>{
        out+=chunk;
        if(out.length>1_000_000) p.kill();
      });
      p.stderr.setEncoding('utf8').on('data',chunk=>{diagnostic=(diagnostic+chunk).slice(-4096)});
      p.on('close',code=>{
        try{
          if(code!==0) {
            const message=out.split('\n').filter(l=>l.includes('"error"')).pop() || diagnostic;
            const reason=/rate.limit|quota|usage limit/i.test(message)?'quota':
              /login|unauthorized|authentication/i.test(message)?'login':
              /schema/i.test(message)?'schema':'CLI';
            throw Error('Codex '+reason+' (exit '+code+')');
          }
          resolve(parseTurn(out,format));
        }catch(e){reject(e)}
      });
      p.stdin.end(makePrompt(job),'utf8');
    });
  } finally {await rm(cwd,{recursive:true,force:true,maxRetries:3}).catch(()=>{});}
}

export async function runCodex(job, signal) {
  if(job.themeId===yodaRouteTheme) return runFormat(job,signal,routeSchema,routePrompt);
  return runProject(job,signal,runFormat);
}

// Kept for reading and maintaining earlier Director formats.
export async function runLegacyCodex(job, signal) {
  if (job.themeId === yodaRouteTheme) return runFormat(job,signal,routeSchema,routePrompt);
  const first=await resolveIntent(job,signal,runFormat);
  let {kind,actorIcon,targetIcon}=first;
  const design=first.design;
  const complete=result=>({...result,design,threads:[first.thread,result.thread].filter(Boolean)});
  const recent=job.recent??[];
  const seed=createHash('sha256').update(job.id || job.idea).digest().readUInt32LE();
  // A requested board mechanic must keep its own rules even when 3D is the default.
  // The director cannot execute a crossword or a tile swap as a waypoint action.
  if(kind==='story'){
    let correction='';
    for(let i=0;i<2;i++){
      try {
        const result=await runFormat(job,AbortSignal.any([signal,AbortSignal.timeout(65000)]),storySchema,
          j=>storyPrompt(j)+'\nПодробный дизайн первого сеанса (обязательное ТЗ): '+JSON.stringify(design)+correction);
        const moves=result.plan.rounds.map(r=>r.play.move);
        if(new Set(moves).size<2||recent.includes(moves.join('/'))){
          correction=' Измени действия. Запрещённая цепочка '+moves.join('/');
          continue;
        }
        result.plan.seed=seed;
        return complete(result);
      }catch(error){
        signal.throwIfAborted();
        if(/login|quota/.test(error.message))break;
        correction=' Проверь формат, каждый значок должен содержать один эмодзи.';
      }
    }
    throw Error('Codex could not turn the approved design into a playable story');
  }
  if(tableKinds.includes(kind)) {
    const {world}=selectAssets(job,design), schema=tableSchema(kind,world);

    function personalize(plan) {
      plan.seed=seed;
      if(kind==='courier'){
        plan.actorIcon=actorIcon==='🧺'?'🚲':actorIcon;
        plan.targetIcon=/письм/iu.test(job.idea)?'✉️':/пыльц/iu.test(job.idea)?'🌼':/ракуш/iu.test(job.idea)?'🐚':targetIcon==='✨'?'📦':targetIcon;
      }
      if(kind==='race')plan.actorIcon=/косм|ракет/iu.test(job.idea)?'🚀':/лодк|катер/iu.test(job.idea)?'🚤':'🏎️';
      if(kind==='recipe')plan.targetIcon=/пицц/iu.test(job.idea)?'🍕':/суп/iu.test(job.idea)?'🍲':/пряник|печень/iu.test(job.idea)?'🍪':'🥧';
    }
    let lastError;
    for(let attempt=0;attempt<(kind==='crossword'?2:1);attempt++)try {
      const result=await runFormat(job,AbortSignal.any([signal,AbortSignal.timeout(60000)]),schema,
        j=>tablePrompt(j,kind,world,design)+(attempt?' Предыдущие слова не пересекались. Выбери главное слово и два слова с буквами на разных позициях главного слова, между позициями оставь хотя бы одну букву.':''));
      checkTable(result.plan,schema);
      personalize(result.plan);
      if(kind==='catch') {
        const target=catchTarget(job.idea);
        Object.assign(result.plan,{actorIcon,targetIcon,targetName:target.name,
          goal:`Поймай ${target.name}, выполняя задания каждого этапа`});
      }
      return complete(result);
    } catch(error) {
      signal.throwIfAborted();
      lastError=error;
      if(/quota|login|authentication/i.test(error.message))throw error;
    }
    throw lastError;
  }
  const selection=await resolveAssets(job,signal,design);
  selection.genre=kind;
  const format=selectedSchema(selection,design);
  const prompt=j=>directorPromptV2(j,selection,design)+' Не повторяй последовательности действий: '+JSON.stringify(recent);
  function distinct(result){
    if(recent.includes(result.plan.chapters.flatMap(c=>c.tasks.map(t=>t.kind)).join('/')))throw Error('Repeated actions');
    result.plan.scenes=design.stages.slice(0,3).map(s=>({terrain:s.terrain,landmark:s.landmark}));
    return result;
  }
  try {
    const result=distinct(await runFormat(job,AbortSignal.any([signal,AbortSignal.timeout(65_000)]),format,prompt,selection.refs));
    if(design?.mode==='2d')result.plan.format='director-flat-v2';
    return complete(result);
  } catch (error) {
    signal.throwIfAborted();
    const explicit3d=/(?<!\p{L})(?:3d|3д|тр[её]хмерн\w*)(?!\p{L})/iu.test(job.idea);
    if(explicit3d)throw error;
    console.warn('3D-план не получен, пробуем боковой 2D-маршрут');
    if (!/quota|login|authentication/i.test(error.message)) {
      try {
        const result=await runFormat(job,AbortSignal.any([signal,AbortSignal.timeout(50_000)]),format,
          j=>prompt(j)+'\nУпрощённое 2D-представление допустимо только как технический запасной вариант: сохрани тот же жанр, центральное действие, цель, препятствия и победу из дизайн-плана. Не превращай запрос в общий платформер.',selection.refs);
        return complete(distinct({...result,plan:{...result.plan,format:'director-flat-v2'}}));
      } catch {signal.throwIfAborted();}
    }
    throw error;
  }
}
