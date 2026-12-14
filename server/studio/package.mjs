import {targetMs,minSteps,maxSteps} from './pacing.mjs';
import {zipSync,strToU8} from 'fflate';
import {readFileSync,createReadStream,existsSync,mkdirSync,renameSync,writeFileSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {models,floors} from "./compiler.mjs";
const root=join(homedir(),'.igrolet','studio-v1');
const asset=name=>new URL('./assets/'+name,import.meta.url);
const all=new Set(['Robot.glb',...models.map(n=>n+'.glb'),...floors.flatMap(n=>[n+'.jpg',n+'_nor.jpg']),'rock_wall_02.jpg']);
export function saveProject(c){
  mkdirSync(root,{recursive:true});
  const files={},licenses={},hashes={};
  const json=(file,v)=>{files[file]=strToU8(JSON.stringify(v,null,2))};
  const names=new Set(['rock_wall_02.jpg']);
  if(c.kind==='trail'){
    names.clear();
    const pack=new URL('../../web/public/trail/',import.meta.url);
    for(const name of ['License.txt',...['characters','tiles','backgrounds'].flatMap(n=>['xml','png'].map(ext=>'Spritesheets/spritesheet-'+n+'-double.'+ext))]){
      const bytes=readFileSync(new URL(name,pack));
      files['assets/trail/'+name]=bytes;
      hashes['assets/trail/'+name]=createHash('sha256').update(bytes).digest('hex');
    }
    licenses.trail={author:'Kenney',license:'CC0-1.0',source:'https://kenney.nl/assets/new-platformer-pack'};
  }else if(c.kind==='director'&&c.design.meshes){
    names.clear();
    if(c.design.style){
      for(const n of c.report.assets)names.add(n+'.glb');
      const jpg=c.report.texture;
      if(jpg&&/^[a-f0-9]{64}\.jpg$/.test(jpg)){
        files['assets/'+jpg]=readFileSync(join(root,jpg));
        hashes['assets/'+jpg]=jpg.slice(0,64);
        licenses[jpg]={source:'https://polyhaven.com/a/'+c.design.textureId,license:'CC0-1.0',author:'Poly Haven'};
      }else names.add(c.design.floor+'.jpg');
    }
    for(const m of c.design.meshes)json('assets/'+m.name+'.sculpt.json',m);
    licenses.original={type:'procedural',generator:'igrolet-sculpt-v1'};
  }else if(c.kind==='director'){
    names.add(c.design.floor+'.jpg');names.add(c.design.floor+'_nor.jpg');
    for(const n of c.report.assets)names.add(n+'.glb');
  }else{
  if(c.design.hero!=='first-person')names.add(c.design.hero+'.glb');
  for(const ch of c.design.chapters){
    names.add(ch.floor+'.jpg');names.add(ch.floor+'_nor.jpg');names.add(ch.relic+'.glb');
  }
  }
  for(const name of names){
    if(!all.has(name))throw Error('Asset not approved');
    const data=readFileSync(asset(name));
    const key='assets/'+name;
    files[key]=data;
    hashes[key]=createHash('sha256').update(data).digest('hex');
    const id=name.replace(/(_nor)?\.(jpg|glb)$/,'');
    licenses[name]=name.endsWith('.glb')?
      {source:id==='Robot'?'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive':'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/'+id,credits:JSON.parse(readFileSync(asset(id+'.json'),'utf8'))}:
      {source:'https://polyhaven.com/a/'+id,license:'CC0-1.0',author:'Poly Haven'};
  }
  json('manifest.json',{format:'igrolet-studio-v1',kind:c.kind??'maze',engine:c.kind==='trail'?'Canvas 2D':'Babylon.js 9.39.0',model:c.model,id:c.id,hashes});
  json('design.json',c.design);json('levels.json',c.rooms??c.design.chapters);json('licenses.json',licenses);
  json('verification.json',{report:c.report,status:c.status,minimumMs:c.minimumMs,measuredActiveMs:null,...(c.kind==='trail'?{targetMs}:c.kind!=='director'?{requiredMs:targetMs}:c.design.goals?{targetMs,minActiveMs:minSteps*100,maxSimulatedMs:maxSteps*100}:{requiredMs:1800000})});
  writeFileSync(join(root,c.id+'.json'),JSON.stringify(c));
  const target=join(root,c.id+'.zip');
  writeFileSync(target+'.tmp',zipSync(files,{level:0}));renameSync(target+'.tmp',target);
}
export function serveStudio(req,res){
  const prefix='/api/studio/';
  if(req.method!=='GET'||!req.url.startsWith(prefix))return false;
  const name=req.url.slice(prefix.length);
  const zip=/^[a-f0-9]{64}\.zip$/.test(name);
  const data=/^[a-f0-9]{64}\.json$/.test(name);
  const texture=/^[a-f0-9]{64}\.jpg$/.test(name);
  if(!texture&&!data&&!zip&&!all.has(name)){res.writeHead(404).end();return true}
  const file=texture||zip||data?join(root,name):asset(name);
  if(!existsSync(file)){res.writeHead(404).end();return true}
  if(zip)res.setHeader('Content-Disposition','attachment; filename="igrolet-'+name.slice(0,10)+'.zip"');
  res.writeHead(200,{'Content-Type':data?'application/json':zip?'application/zip':name.endsWith('.glb')?'model/gltf-binary':'image/jpeg','Cache-Control':'private, max-age=3600'});
  createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  return true;
}
