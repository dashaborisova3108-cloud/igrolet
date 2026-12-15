import {textures,textureInfo} from '../../shared/director-presentation.mjs';
import {targetMs,minSteps,maxSteps,compactMinActiveSteps,compactMaxSteps} from './pacing.mjs';
import {zipSync,strToU8,unzipSync,strFromU8} from 'fflate';
import {readFileSync,createReadStream,existsSync,statSync,mkdirSync,renameSync,writeFileSync} from "node:fs";
import {homedir} from "node:os";
import {join,resolve} from "node:path";
import {createHash} from "node:crypto";
import {models,floors} from "./compiler.mjs";
const root=process.env.IGROLET_STUDIO_DIR?resolve(process.env.IGROLET_STUDIO_DIR):join(homedir(),'.igrolet','studio-v1');
export function loadProject(id){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))return null;
  try{return JSON.parse(readFileSync(join(root,id+'.json'),'utf8'));}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
}
const asset=name=>new URL('./assets/'+name,import.meta.url);
const all=new Set(['Robot.glb',...models.map(n=>n+'.glb'),...floors.flatMap(n=>[n+'.jpg',n+'_nor.jpg']),'rock_wall_02.jpg',...Object.keys(textures).map(id=>textureInfo(id).file)]);
export function saveProject(c){
  mkdirSync(root,{recursive:true});
  const files={},licenses={},hashes={};
  const json=(file,v)=>{files[file]=strToU8(JSON.stringify(v,null,2))};
  const names=new Set(['rock_wall_02.jpg']);
  if(c.kind==='director'&&c.design.meshes){
    names.clear();
    for(const m of c.design.meshes)json('assets/'+m.name+'.sculpt.json',m);
    licenses.original={type:'procedural',generator:'igrolet-sculpt-v1'};
    for(const n of c.report.assets)names.add(n+'.glb');
    const material=textureInfo(c.design.visual?.texture);
    if(material){names.add(material.file);if(material.normalFile)names.add(material.normalFile)}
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
    const surface=Object.keys(textures).map(textureInfo).find(x=>x.file===name);
    licenses[name]=surface??(name.endsWith('.glb')?
      {source:id==='Robot'?'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive':'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/'+id,credits:JSON.parse(readFileSync(asset(id+'.json'),'utf8'))}:
      {source:'https://polyhaven.com/a/'+id,license:'CC0-1.0',author:'Poly Haven'});
  }
  json('manifest.json',{format:'igrolet-studio-v1',kind:c.kind??'maze',engine:'Babylon.js 9.39.0',model:c.model,id:c.id,hashes});
  json('design.json',c.design);if(c.heroLook)json('hero-look.json',{look:c.heroLook,artSeed:c.artSeed});json('levels.json',c.rooms??c.design.chapters);json('licenses.json',licenses);
  json('verification.json',{report:c.report,status:c.status,minimumMs:c.minimumMs,measuredActiveMs:null,...(c.kind!=='director'?{requiredMs:targetMs}:c.report.authoringTier==="compact"?{minActiveMs:compactMinActiveSteps*100,maxSimulatedMs:compactMaxSteps*100}:c.design.goals?{targetMs,minActiveMs:minSteps*100,maxSimulatedMs:maxSteps*100}:{requiredMs:1800000})});
  writeFileSync(join(root,c.id+'.json'),JSON.stringify(c));
  const target=join(root,c.id+'.zip');
  writeFileSync(target+'.tmp',zipSync(files,{level:0}));renameSync(target+'.tmp',target);
}
const maxAssetBytes=6*1024*1024;
const maxArchiveBytes=50*1024*1024;
const hash=data=>createHash('sha256').update(data).digest('hex');
function projectArchive(id){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid project id');
  const file=join(root,id+'.zip');
  if(statSync(file).size>maxArchiveBytes)throw Error('Project archive too large');
  return unzipSync(readFileSync(file),{filter:entry=>entry.originalSize<=maxAssetBytes&&(
    ['manifest.json','design.json','levels.json','licenses.json','verification.json','hero-look.json'].includes(entry.name)||
    (entry.name.startsWith('assets/')&&all.has(entry.name.slice(7)))||
    /^assets\/[A-Za-z][A-Za-z0-9_]{1,28}\.sculpt\.json$/.test(entry.name)
  )});
}
export function saveProjectVariant(c,source){
  const files=projectArchive(source.id);
  const manifest=JSON.parse(strFromU8(files['manifest.json']));
  if(manifest.id!==source.id)throw Error('Archive does not match project');
  files['manifest.json']=strToU8(JSON.stringify({...manifest,id:c.id}));
  files['hero-look.json']=strToU8(JSON.stringify({look:c.heroLook,artSeed:c.artSeed}));
  const temp=join(root,c.id+'.zip.tmp');
  writeFileSync(temp,zipSync(files,{level:0}));renameSync(temp,join(root,c.id+'.zip'));
  const tempJson=join(root,c.id+'.json.tmp');
  writeFileSync(tempJson,JSON.stringify(c));renameSync(tempJson,join(root,c.id+'.json'));
}
export function archivedArt(project){
  const files=projectArchive(project.id);
  const manifest=JSON.parse(strFromU8(files['manifest.json']));
  if(manifest.id!==project.id)throw Error('Archive does not match project');
  const expected=(project.report.assets??[]).map(name=>name+'.glb');
  const material=textureInfo(project.design.visual?.texture);
  if(material){
    expected.push(material.file);
    if(material.normalFile)expected.push(material.normalFile);
  }else if(!project.design.meshes){
    expected.push(project.design.floor+'.jpg',project.design.floor+'_nor.jpg');
  }
  const credits=JSON.parse(strFromU8(files['licenses.json']));
  return [...new Set(expected)].map(name=>{
    if(!all.has(name))throw Error('Asset not approved');
    const data=files['assets/'+name];
    if(!data||!data.length)throw Error('Missing asset');
    const digest=hash(data);
    if(manifest.hashes?.['assets/'+name]!==digest)throw Error('Asset changed');
    return {name,data,digest,credits:credits[name]??null};
  });
}
export function serveStudio(req,res,{assetsOnly=false}={}){
  const prefix='/api/studio/';
  if(req.method!=='GET'||!req.url.startsWith(prefix))return false;
  const name=req.url.slice(prefix.length);
  if(assetsOnly&&!all.has(name))return false;
  const zip=/^[a-f0-9]{64}\.zip$/.test(name);
  const data=/^[a-f0-9]{64}\.json$/.test(name);
  if(!data&&!zip&&!all.has(name)){res.writeHead(404).end();return true}
  const file=zip||data?join(root,name):asset(name);
  if(!existsSync(file)){res.writeHead(404).end();return true}
  if(zip)res.setHeader('Content-Disposition','attachment; filename="igrolet-'+name.slice(0,10)+'.zip"');
  res.writeHead(200,{'Content-Type':data?'application/json':zip?'application/zip':name.endsWith('.glb')?'model/gltf-binary':'image/jpeg','Cache-Control':'private, max-age=3600'});
  createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  return true;
}
