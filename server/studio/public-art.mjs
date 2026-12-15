const bucket='igrolet-director-art';
const maxBytes=6*1024*1024;
export const artType=name=>name.endsWith('.glb')?'model/gltf-binary':'image/jpeg';
export const isAssetName=name=>/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}\.(?:glb|jpg)$/.test(name);
async function storage(method,digest,name,data){
  if(!/^[a-f0-9]{64}$/.test(digest)||!isAssetName(name))throw Error('Invalid asset key');
  const base=new URL(process.env.SUPABASE_URL??'');
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key||base.protocol!=='https:'||!base.hostname.endsWith('.supabase.co')||base.port||base.username||base.password||base.pathname!=='/'||base.search||base.hash)
    throw Error('Storage unavailable');
  const prefix='/storage/v1/object/'+(method==='GET'?'authenticated/':'');
  const response=await fetch(new URL(prefix+bucket+'/'+digest+'/'+name,base),{
    method,body:data,redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{apikey:key,Authorization:'Bearer '+key,...(data?{'Content-Type':artType(name),'x-upsert':'true'}:{})},
  });
  if(!response.ok)throw Error('Storage operation failed');
  if(method==='GET'){
    if(Number(response.headers.get('content-length'))>maxBytes)throw Error('File too large');
    const chunks=[];let size=0;
    for await(const part of response.body){size+=part.byteLength;if(size>maxBytes)throw Error('File too large');chunks.push(part);}
    return Buffer.concat(chunks,size);
  }
  await response.body?.cancel();
}
export const uploadPublicArt=({name,digest,data})=>storage('POST',digest,name,data);
export const downloadPublicArt=(digest,name)=>storage('GET',digest,name);
