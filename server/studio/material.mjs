import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {homedir} from 'node:os';
export async function material(id,request=fetch){
 if(!/^[a-z0-9_]{2,64}$/.test(id))return;
 try{
  const res=await request('https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/'+id+'/'+id+'_diff_1k.jpg',{redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!res.ok||res.headers.get('content-type')!=='image/jpeg')return;
  const chunks=[];let size=0;
  for await(const part of res.body){
    size+=part.length;if(size>4194304)return;
    chunks.push(part);
  }
  const bytes=Buffer.concat(chunks);
  if(bytes.length<100||bytes.readUInt16BE()!==0xffd8||bytes.readUInt16BE(size-2)!==0xffd9)return;
  const file=createHash('sha256').update(bytes).digest('hex')+'.jpg';
  const root=join(homedir(),'.igrolet','studio-v1');
  await mkdir(root,{recursive:true});
  await writeFile(join(root,file),bytes);
  return file;
 }catch{return}
}
