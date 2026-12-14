import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {strFromU8,unzipSync} from 'fflate';

const dir=mkdtempSync(join(tmpdir(),'igrolet-director-'));
process.env.IGROLET_STUDIO_DIR=dir;
const {projectHttp}=await import('./project-http.mjs');
const {saveProject,loadProject}=await import('./package.mjs');
test.after(()=>rmSync(dir,{recursive:true,force:true}));

test('local edit -> moderated saved publication -> another server opens game and artwork',async t=>{
  const id='a'.repeat(64), publicId='a987dabb-fc34-467c-99f4-4a859e595519';
  const base={
    id,kind:'director',model:'test-fixture',privatePrompt:'do not publish',
    design:{title:'Свет в саду',controls:'Стрелки для движения',action:'Зажечь',ending:'Маяк работает',chapters:['Сад'],goals:['Дойти до маяка'],dimension:'3d',program:'unchanged game rules',visual:{hero:'LanternKeeper',texture:'none'},meshes:[{name:'LanternKeeper'},{name:'Tree'}]},
    report:{assets:[],activeSteps:3200},
  };
  saveProject(base);
  const bytes=Buffer.from('test-only scene asset');
  const digest=createHash('sha256').update(bytes).digest('hex');
  const checks=[],records=[],blobs=new Map();
  let edits=0,broken=false;
  async function moderate(fields){
    checks.push(fields);
    if(fields.some(f=>f.text==='Не пройдёт'))throw Object.assign(Error('Измени поле'),{status:422,code:'CONTENT_REWRITE',fields:[{path:'nickname',message:'Выбери другой ник.'}]});
    if(fields.some(f=>f.text==='Проверка отключена'))throw Object.assign(Error('Проверка недоступна'),{status:503,code:'MODERATION_UNAVAILABLE'});
  }
  async function db(table,{query,method,body}){
    assert.equal(table,'igrolet_director_publications');
    if(broken)throw Error('storage offline');
    if(method==='POST'){
      const {id:ignored,...remaining}=body;
      const row={...remaining,id:publicId,published_at:'2026-12-14T20:00:00Z'};
      records.push(row);
      const {project,...card}=row;return [card];
    }
    if(query.id)return records.filter(row=>'eq.'+row.id===query.id).map(row=>query.select==='assetFiles:project->assetFiles'?{assetFiles:row.project.assetFiles}:row);
    if(query.project_id)return records.filter(r=>query.project_id==='eq.'+r.project_id&&query.title==='eq.'+r.title&&query.nickname==='eq.'+r.nickname);
    return records.map(({project,...card})=>card);
  }
  const downloadArt=async(key,name)=>blobs.get(key+name);
  const author=projectHttp({
    local:true,moderate,db,downloadArt,
    edit:async(_game,request)=>{
      edits++;
      return {applied:request!=='Сменить вид',color:'original',accent:'#EF476F',accessory:'scarf',width:1,height:1};
    },
    collectArt:()=>[{name:'igrolet-scene-meadow.jpg',digest,data:bytes,credits:{license:'Test credit'}}],
    uploadArt:async art=>blobs.set(art.digest+art.name,art.data),
  });
  const reader=projectHttp({db,downloadArt,load:()=>{throw Error('Public API cannot read local drafts');}});
  async function listen(handler){
    const server=createServer((req,res)=>void handler(req,res).then(ok=>{if(!ok)res.writeHead(404).end();}));
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    return 'http://127.0.0.1:'+server.address().port+'/api/director/';
  }
  const local=await listen(author),other=await listen(reader);
  const post=(path,input,origin='http://127.0.0.1:5917')=>fetch(path,{
    method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(input),
  });
  let response=await post(local+'projects/'+id+'/hero',{request:'Красный шарф'},'https://elsewhere.test');
  assert.equal(response.status,403);
  response=await post(other+'projects/'+id+'/hero',{request:'Красный шарф'});
  assert.equal(response.status,404);
  assert.equal(edits,0);
  response=await post(local+'projects/'+id+'/hero',{request:'Сменить вид'});
  assert.equal(response.status,422);
  response=await post(local+'projects/'+id+'/hero',{request:'Добавь красный шарф'});
  assert.equal(response.status,200);
  const {project,changed}=await response.json();
  assert.equal(changed,true);
  assert.notEqual(project.id,id);
  assert.equal(project.artSeed,id);
  assert.equal(project.heroLook.accessory,'scarf');
  assert.deepEqual(project.design,base.design);
  assert.deepEqual(loadProject(id),base);
  assert.deepEqual(loadProject(project.id),project);
  const files=unzipSync(readFileSync(join(dir,project.id+'.zip')));
  assert.equal(JSON.parse(strFromU8(files['hero-look.json'])).look.accessory,'scarf');
  assert.equal(JSON.parse(strFromU8(files['manifest.json'])).id,project.id);
  const path=local+'projects/'+project.id+'/publish';
  response=await post(path,{title:'Свет в саду',nickname:'Не пройдёт'});
  assert.equal(response.status,422);
  assert.equal((await response.json()).error.fields[0].path,'nickname');
  assert.equal(records.length,0);
  assert.equal(blobs.size,0);
  response=await post(path,{title:'Свет в саду',nickname:'Проверка отключена'});
  assert.equal(response.status,503);
  assert.equal(records.length,0);
  response=await post(path,{title:'Свет в саду',nickname:'Светлячок'});
  assert.equal(response.status,201);
  assert.equal((await response.json()).publication.id,publicId);
  response=await post(path,{title:'Свет в саду',nickname:'Светлячок'});
  assert.equal(response.status,200);
  assert.equal(records.length,1);
  assert.ok(checks.flat().some(f=>f.path==='game.goals.0'));
  assert.equal((await (await fetch(other+'catalog')).json()).games.length,1);
  const published=(await (await fetch(other+'catalog/'+publicId)).json()).publication.project;
  assert.equal(published.id,project.id);
  assert.equal(published.publicationId,publicId);
  assert.equal(published.privatePrompt,undefined);
  assert.equal(published.assetFiles,undefined);
  assert.deepEqual(published.design,base.design);
  assert.equal(published.heroLook.accessory,'scarf');
  const assetUrl=other+'catalog/'+publicId+'/assets/';
  assert.equal((await fetch(assetUrl+'other.jpg')).status,404);
  response=await fetch(assetUrl+'igrolet-scene-meadow.jpg');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'image/jpeg');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
  broken=true;
  assert.equal((await fetch(other+'catalog')).status,503);
  broken=false;
  response=await post(local+'projects/'+project.id+'/hero',{request:'Вернуть исходный облик',reset:true});
  assert.equal(response.status,200);
  assert.equal((await response.json()).project.heroLook.accessory,'none');
  assert.equal(records[0].project.heroLook.accessory,'scarf');
});
