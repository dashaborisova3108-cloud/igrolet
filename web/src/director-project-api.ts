import {apiBase} from './api-connection';
import type {Generated} from '../../shared/studio-director';

export type DirectorCard={id:string;title:string;nickname:string;dimension:'2d'|'3d';published_at:string};
export type DirectorPublication=DirectorCard&{project:Generated};
export class DirectorProjectError extends Error {
  constructor(message:string,readonly fields:{path:string;message:string}[]=[]){super(message);}
}
async function request<T>(path:string,init?:RequestInit):Promise<T>{
  const response=await fetch(apiBase+'/api/director/'+path,init).catch(()=>{
    throw new DirectorProjectError('Сервер не отвечает. Игра осталась у тебя.');
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result)throw new DirectorProjectError(result?.error?.message??'Не удалось выполнить действие.',result?.error?.fields);
  return result;
}
const post=(body:object):RequestInit=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
export const fetchDirectorCatalog=async(signal?:AbortSignal)=>(await request<{games:DirectorCard[]}>('catalog',{signal})).games;
export const fetchDirectorPublication=async(id:string,signal?:AbortSignal)=>(await request<{publication:DirectorPublication}>('catalog/'+encodeURIComponent(id),{signal})).publication;
export const publishDirector=(id:string,title:string,nickname:string)=>request<{publication:DirectorCard}>('projects/'+id+'/publish',post({title,nickname}));
export const editDirectorHero=(id:string,requestText:string,reset=false)=>request<{project:Generated;changed:boolean}>('projects/'+id+'/hero',post({request:requestText,reset}));
