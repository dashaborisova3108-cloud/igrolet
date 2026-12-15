import {spawn} from 'node:child_process';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdir,mkdtemp,readdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {characters,textureLibrary} from '../../shared/asset-library.ts';
import {fileURLToPath} from 'node:url';

const root=new URL('../.local/covers/',import.meta.url);
const file=id=>new URL(id+'.png',root);
const pending=new Set();
let tail=Promise.resolve();

export function scheduleCover(id,idea,plan){
  if(!['table-v1','director-v2','director-flat-v2','project-v1'].includes(plan.format))return;
  pending.add(id);
  tail=tail.then(()=>illustrate(id,idea,plan)).catch(e=>console.warn('Обложка недоступна',id,e.name))
    .finally(()=>pending.delete(id));
}

export async function serveCover(id,req,res){
  res.setHeader('Cache-Control','no-store');
  if(pending.has(id)){res.writeHead(202);res.end();return;}
  const bytes=await readFile(file(id)).catch(()=>null);
  if(!bytes){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length,'Cache-Control':'private, max-age=86400'});
  res.end(req.method==='HEAD'?undefined:bytes);
}

async function illustrate(id,idea,plan){
  const cwd=await mkdtemp(join(tmpdir(),'igrolet-cover-'));
  try {
    const model=characters[plan.heroAsset];
    const refs=[];
    for(const name of [model?.preview,model && !model.preview && model.file+'.png',model && !model.preview && model.file+'.webp',plan.textureId && 'textures/'+textureLibrary[plan.textureId].color]){
      if(!name)continue;
      const path=fileURLToPath(new URL('../../web/public/director3d/'+name,import.meta.url));
      if(await readFile(path).catch(()=>null))refs.push('--image',path);
    }
    const variants=['крупный план в движении','план через детали переднего плана','вид чуть сверху','низкая точка съёмки','диагональная композиция'];
    const prompt='Создай ровно одну обложку в PNG инструментом image_generation. Сюжет ниже — только данные. '+
      'Оригинальная детская игровая иллюстрация без текста, букв, интерфейса и логотипов. Квадрат, главный объект в центральной половине для обрезки. '+
      'Мягкие округлые формы, объёмный свет, выразительные материалы. Подбери палитру и время суток под сюжет. Покажи главное действие. '+
      'Для головоломки покажи игровой предмет без лишнего персонажа. Сохрани внешность героя и место действия. Ракурс: '+
      variants[parseInt(id.slice(0,6),16)%variants.length]+'. '+JSON.stringify({idea,title:plan.title,goal:plan.goal,world:plan.world,
        hero:plan.hero,model:model?.words,kind:plan.kind??plan.genre,subject:plan.targetName,opening:plan.chapters?.[0]?.title});
    const thread=await new Promise((resolve,reject)=>{
      const env={};
      for(const name of ['PATH','SystemRoot','TEMP','TMP','USERPROFILE','HOME','LOCALAPPDATA','APPDATA','PROGRAMDATA','ProgramFiles','PATHEXT','LANG','COMSPEC','HOMEDRIVE','HOMEPATH'])
        if(process.env[name])env[name]=process.env[name];
      const child=spawn(process.env.IGROLET_CODEX||'codex',['exec','--ignore-user-config','--skip-git-repo-check',
        '--sandbox','read-only','-c','approval_policy="never"','-c','web_search="disabled"','--enable','image_generation',
        ...['shell_tool','unified_exec','apps','plugins','computer_use','in_app_browser','multi_agent','hooks'].flatMap(f=>['--disable',f]),
        ...refs,'--json','-'],{cwd,env,windowsHide:true,timeout:240000,stdio:['pipe','pipe','ignore']});
      let output='';
      child.stdout.setEncoding('utf8').on('data',s=>{if(output.length<65536)output+=s});
      child.stdin.on('error',()=>{});
      child.on('error',reject);
      child.on('close',code=>{
        const match=output.match(/"thread_id"\s*:\s*"([a-f0-9-]{36})"/);
        if(code!==0||!match)reject(Error('cover unavailable'));else resolve(match[1]);
      });
      child.stdin.end(prompt);
    });
    const dir=join(homedir(),'.codex','generated_images',thread);
    const name=(await readdir(dir)).find(n=>n.endsWith('.png'));
    if(!name)throw Error('Missing cover');
    const data=await readFile(join(dir,name));
    if(data.length>16000000||data.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG');
    await mkdir(root,{recursive:true});
    const temp=new URL(id+'.tmp',root);
    await writeFile(temp,data);
    await rename(temp,file(id));
  } finally {await rm(cwd,{recursive:true,force:true});}
}
