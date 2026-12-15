import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

// Run when refreshing the bundled, mobile-sized CC0 texture library.
const ids = ['forest_ground_04','grass_path_2','leafy_grass','blue_floor_tiles_01',
  'coral_ground_02','snow_01','dry_ground_01','dark_rock','aerial_asphalt_01',
  'brick_floor_02','coast_sand_01','metal_plate_02'];
const headers={'User-Agent':'Igrolet/1.0 (game texture library)'};
const root=new URL('../../web/public/director3d/textures/',import.meta.url);
await mkdir(root,{recursive:true});
const manifest={};
for(const id of ids) {
  const response=await fetch('https://api.polyhaven.com/files/'+id,{headers,signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw Error('Texture metadata '+id);
  const files=await response.json();
  const diffuse=files.Diffuse?.['1k']?.jpg ?? files.Diffuse?.['1k']?.png;
  const normal=files.nor_gl?.['1k']?.jpg ?? files.nor_gl?.['1k']?.png;
  if(!diffuse) throw Error('No 1k diffuse '+id);
  const maps={};
  for(const [kind,entry] of Object.entries({color:diffuse,normal})) {
    if(!entry) continue;
    const r=await fetch(entry.url,{headers,signal:AbortSignal.timeout(30000)});
    if(!r.ok) throw Error('Texture download '+id);
    const data=new Uint8Array(await r.arrayBuffer());
    if(data.length>12_000_000) throw Error('Texture too large '+id);
    const ext=entry.url.endsWith('.png')?'png':'jpg';
    const name=id+'-'+kind+'.'+ext;
    await writeFile(new URL(name,root),data);maps[kind]=name;
  }
  manifest[id]={...maps,source:'https://polyhaven.com/a/'+id,license:'CC0'};
}
await writeFile(new URL('../../shared/texture-library.json',import.meta.url),JSON.stringify(manifest,null,2)+'\n');
console.log('Texture library saved to',fileURLToPath(root));
