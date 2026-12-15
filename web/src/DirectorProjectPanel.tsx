import {useState} from 'react';
import {DirectorProjectError,editDirectorHero,publishDirector} from './director-project-api';
import type {Generated} from '../../shared/studio-director';

export default function DirectorProjectPanel({game,update}:{game:Generated;update:(game:Generated)=>void}){
 const [active,setActive]=useState<'hero'|'publish'|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [fields,setFields]=useState<Record<string,string>>({});
 const [request,setRequest]=useState(''),[title,setTitle]=useState(game.design.title),[nickname,setNickname]=useState('');
 const canEdit=!!game.design.meshes?.some(mesh=>mesh.name===game.design.visual?.hero);
 const open=(form:'hero'|'publish')=>{setActive(form);setNotice('');setError('');setFields({});};
 async function run(task:()=>Promise<void>){
   if(busy)return;
   setBusy(true);setError('');setNotice('');setFields({});
   try{await task();}
   catch(e){
     setError(e instanceof Error?e.message:'Не удалось сохранить изменение.');
     if(e instanceof DirectorProjectError)setFields(Object.fromEntries(e.fields.map(f=>[f.path,f.message])));
   }finally{setBusy(false);}
 }
 function change(reset=false){
   void run(async()=>{
     const result=await editDirectorHero(game.id,reset?'Вернуть исходный облик':request,reset);
     if(!result.changed){setNotice('Герой уже выглядит так.');return;}
     update(result.project);
     setRequest('');setActive(null);
   });
 }
 return <div className="director-project-actions">
   <div className="director-project-buttons">
     <button type="button" disabled={!canEdit||busy} onClick={()=>open('hero')}>Изменить героя</button>
     <button type="button" disabled={busy} onClick={()=>open('publish')}>Опубликовать</button>
   </div>
   {!canEdit&&<small>В этой версии игры нет отдельной модели героя для правки.</small>}
   {active==='hero'&&<form onSubmit={e=>{e.preventDefault();change()}}>
     <label>Что изменить в герое?<textarea value={request} minLength={3} maxLength={300} disabled={busy} aria-invalid={!!fields.request} onChange={e=>setRequest(e.target.value)} placeholder="Например: добавь красный шарф" required/></label>
     {fields.request&&<small>{fields.request}</small>}
     <small>Можно менять цвет, пропорции и аксессуар. Фон, задания и управление останутся прежними.</small>
     <button type="submit" disabled={busy||request.trim().length<3}>{busy?'Меняем героя…':'Сохранить новый облик'}</button>
     {game.heroLook&&<button type="button" disabled={busy} onClick={()=>change(true)}>Вернуть исходный облик</button>}
   </form>}
   {active==='publish'&&<form onSubmit={e=>{e.preventDefault();void run(async()=>{
     const {publication}=await publishDirector(game.id,title,nickname);
     setNotice('«'+publication.title+'» в разделе «Игры из мастерской».');setActive(null);
   });}}>
     <label>Название игры<input value={title} minLength={2} maxLength={130} disabled={busy} aria-invalid={!!fields.title} onChange={e=>setTitle(e.target.value)} required/></label>
     {fields.title&&<small>{fields.title}</small>}
     <label>Псевдоним<input value={nickname} minLength={2} maxLength={20} disabled={busy} aria-invalid={!!fields.nickname} onChange={e=>setNickname(e.target.value)} autoComplete="off" required/></label>
     {fields.nickname&&<small>{fields.nickname}</small>}
     <small>Другие игроки увидят игру, её название и твой псевдоним. Не указывай имя или контакты.</small>
     <button type="submit" disabled={busy}>{busy?'Проверяем и сохраняем…':'Подтвердить публикацию'}</button>
   </form>}
   {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
 </div>;
}
