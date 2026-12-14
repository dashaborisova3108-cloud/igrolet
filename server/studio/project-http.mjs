import {createHash} from 'node:crypto';
import {ApiError} from '../hero-errors.mjs';
import {moderatePublication} from '../moderation.mjs';
import {databaseRequest} from '../supabase.mjs';
import {defaultLook} from '../../shared/director-look.mjs';
import {loadProject, saveProjectVariant, archivedArt} from './package.mjs';
import {validLook} from './hero-look.mjs';
import {isAssetName,artType,uploadPublicArt,downloadPublicArt} from './public-art.mjs';

const table='igrolet_director_publications';
const metadata='id,title,nickname,dimension,published_at';
const projectPattern=/^[a-f0-9]{64}$/;
const uuidPattern=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const localOrigins=/^http:\/\/(?:127\.0\.0\.1|localhost):(?:5917|3917|5173)$/;
const problem=(status,code,message)=>new ApiError(status,code,message);
const invalid=()=>problem(422,'INVALID_PROJECT_FIELDS','Проверь поля и попробуй снова.');
const unavailable=()=>problem(503,'DIRECTOR_CATALOG_UNAVAILABLE','Общий каталог не подключён или временно недоступен. Игра осталась у тебя.');
const missing=()=>problem(404,'DIRECTOR_NOT_FOUND','Игра не найдена.');
const mode='application/json; charset=utf-8';

function field(body,key,min,max){
  const value=typeof body?.[key]==='string'?body[key].trim():'';
  if(value.length<min||value.length>max)
    throw Object.assign(invalid(),{fields:[{path:key,message:'Нужно от '+min+' до '+max+' символов.'}]});
  return value;
}
async function requestBody(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))throw invalid();
  const parts=[];let size=0;
  for await(const part of req){
    size+=part.length;
    if(size>8192)throw problem(413,'DIRECTOR_REQUEST_LIMIT','Запрос слишком длинный.');
    parts.push(part);
  }
  try{
    const body=JSON.parse(Buffer.concat(parts).toString('utf8'));
    if(!body||typeof body!=='object'||Array.isArray(body))throw invalid();
    return body;
  }catch{throw invalid();}
}

export function projectHttp({
  local=false, moderate=moderatePublication, db=databaseRequest,
  load=loadProject, save=saveProjectVariant,
  edit=async (...args)=>(await import('./hero-look.mjs')).designHeroLook(...args),
  collectArt=archivedArt, uploadArt=uploadPublicArt, downloadArt=downloadPublicArt,
}={}){
  let working=false;
  async function rows(options){
    try{return await db(table,options);}
    catch{throw unavailable();}
  }
  return async (req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const catalog=path==='/api/director/catalog';
    const read=path.match(/^\/api\/director\/catalog\/([^/]+)$/);
    const change=path.match(/^\/api\/director\/projects\/([a-f0-9]{64})\/(hero|publish)$/);
    const artwork=path.match(/^\/api\/director\/catalog\/([^/]+)\/assets\/([^/]+)$/);
    if(!catalog&&!read&&!change&&!artwork)return false;
    const reply=(status,data)=>{
      res.writeHead(status,{'Content-Type':mode,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(JSON.stringify(data));return true;
    };
    try{
      if(req.method==='GET'&&catalog){
        return reply(200,{games:await rows({query:{select:metadata,order:'published_at.desc,id.desc',limit:40}})});
      }
      if(req.method==='GET'&&artwork){
        const [,id,name]=artwork;
        if(!uuidPattern.test(id)||!isAssetName(name))throw missing();
        const matches=await rows({query:{select:'assetFiles:project->assetFiles',id:'eq.'+id,limit:1}});
        const key=matches[0]?.assetFiles?.[name];
        if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))throw missing();
        let data;
        try{data=await downloadArt(key,name);}catch{throw unavailable();}
        if(createHash('sha256').update(data).digest('hex')!==key)throw unavailable();
        res.writeHead(200,{'Content-Type':artType(name),'Cache-Control':'public, max-age=86400, immutable','X-Content-Type-Options':'nosniff'});
        res.end(data);return true;
      }
      if(req.method==='GET'&&read){
        if(!uuidPattern.test(read[1]))throw missing();
        const matches=await rows({query:{select:metadata+',project',id:'eq.'+read[1],limit:1}});
        if(!matches.length)throw missing();
        const {assetFiles, ...project}=matches[0].project;
        return reply(200,{publication:{...matches[0],project:{...project,publicationId:matches[0].id}}});
      }
      if(!local||!change||req.method!=='POST')throw missing();
      if(req.headers.origin&&!localOrigins.test(req.headers.origin))
        throw problem(403,'DIRECTOR_LOCAL_ONLY','Открой мастерскую на своём компьютере.');
      if(working)throw problem(429,'DIRECTOR_EDIT_BUSY','Дождись завершения предыдущего действия.');
      working=true;
      try{
        const body=await requestBody(req);
        const project=load(change[1]);
        if(project?.kind!=='director'||project.id!==change[1]||!projectPattern.test(project.id))throw missing();
        if(change[2]==='hero'){
          const request=field(body,'request',3,300);
          if(!project.design.visual?.hero || !project.design.meshes?.some(m=>m.name===project.design.visual.hero))
            throw problem(409,'DIRECTOR_NO_EDITABLE_HERO','В этой игре нет отдельной модели героя, которую можно изменить.');
          await moderate([{path:'request',text:request}]);
          let look;
          if(body.reset===true){
            if(request!=='Вернуть исходный облик')throw invalid();
            look={...defaultLook};
          }else{
            try{look=await edit(project,request);}
            catch(e){
              const hints={CODEX_QUOTA:'Закончился лимит рисования. Герой остался прежним.',CODEX_LOGIN:'Войди в Codex. Герой остался прежним.'};
              throw problem(503,'DIRECTOR_HERO_UNAVAILABLE',hints[e.code]??'Не удалось изменить героя. Герой остался прежним.');
            }
          }
          if(!validLook(look))throw problem(503,'DIRECTOR_HERO_INVALID','Редактор не смог подготовить облик. Герой остался прежним.');
          if(!look.applied)throw problem(422,'DIRECTOR_UNSUPPORTED_EDIT','Эту правку пока не умею. Можно изменить цвет, пропорции или добавить аксессуар.');
          const old=project.heroLook??defaultLook;
          if(Object.keys(defaultLook).every(key=>old[key]===look[key]))return reply(200,{project,changed:false});
          const artSeed=project.artSeed??project.id;
          const id=createHash('sha256').update('igrolet-director-hero-v1:'+artSeed+':'+JSON.stringify(Object.fromEntries(Object.keys(defaultLook).map(k=>[k,look[k]])))).digest('hex');
          const updated={...project,id,artSeed,heroLook:look};
          save(updated,project);
          return reply(200,{project:updated,changed:true});
        }
        const title=field(body,'title',2,130),nickname=field(body,'nickname',2,20);
        const {design}=project;
        const fields=[{path:'title',text:title},{path:'nickname',text:nickname}];
        for(const name of ['title','controls','action','ending','chapters','goals']){
          const values=Array.isArray(design[name])?design[name]:[design[name]];
          for(const [i,text] of values.entries())if(typeof text==='string'&&text.trim())fields.push({path:'game.'+name+'.'+i,text});
        }
        await moderate(fields);
        const existing=await rows({query:{select:metadata,project_id:'eq.'+project.id,title:'eq.'+title,nickname:'eq.'+nickname,limit:1}});
        if(existing[0]?.id)return reply(200,{publication:existing[0]});
        let artwork;
        try{artwork=collectArt(project);}
        catch{throw problem(503,'DIRECTOR_ASSET_UNAVAILABLE','Не удалось найти исходные материалы этой игры. Публикация не выполнена.');}
        try{for(const asset of artwork)await uploadArt(asset);}
        catch{throw unavailable();}
        const assetFiles=Object.fromEntries(artwork.map(a=>[a.name,a.digest]));
        const assetCredits=Object.fromEntries(artwork.map(a=>[a.name,a.credits]));
        // Keep private prompts and verification data out of the public record.
        const {id,kind,model,report,heroLook,artSeed}=project;
        const snapshot={id,kind,model,design,report,heroLook,artSeed,assetFiles,assetCredits};
        const sent=await rows({method:'POST',ignoreDuplicates:true,query:{select:metadata},body:{
          project_id:id,title,nickname,dimension:design.dimension,project:snapshot,
        }});
        const found=sent[0]??(await rows({query:{select:metadata,project_id:'eq.'+id,title:'eq.'+title,nickname:'eq.'+nickname,limit:1}}))[0];
        if(!found?.id)throw unavailable();
        return reply(sent.length?201:200,{publication:found});
      }finally{working=false;}
    }catch(error){
      return reply(error.status??503,{error:{code:error.code??'DIRECTOR_PROJECT_ERROR',message:error.status?error.message:'Не удалось завершить действие. Игра осталась у тебя.',fields:error.fields}});
    }
  };
}
