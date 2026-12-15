import {fileURLToPath} from 'node:url';
import {characters, genres, worldTextures, textureLibrary} from '../../shared/asset-library.ts';

const heroStems = {
  cat:/кот|кош|мурз/iu,fox:/лис/iu,bear:/миш|медвед/iu,rabbit:/крол|зай|заяц/iu,
  dog:/собак|щен|п[её]с/iu,panda:/панд/iu,penguin:/пингвин/iu,bee:/пч[её]л|жуж/iu,
  crab:/краб|рак\b/iu,fish:/рыб/iu,octopus:/осьминог|осьминож/iu,tiger:/тигр|лев\b|льв/iu,
  robot:/робот|андроид|киборг/iu,astronaut:/космонавт|астронавт/iu,
  frog:/лягуш|жаб/iu,dragon:/дракон/iu,
  adventurer:/рыцар|воин|путешествен/iu,explorer:/принцесс|девочк/iu,traveler:/мальчик|принц/iu,
  raccoon:/енот|енотик|полоскун|raccoon/iu
};
export function inferGenre(idea) {
  if (/час(?:ы|ов|ам|ах)|вокзал|перрон|станци[яи]|поезд|расписан/iu.test(idea)) return 'explore';
  if (/майнкрафт|minecraft|крафт|постро|строи|блок|песочниц/iu.test(idea)) return 'craft';
  if (/кроссворд|вордл|wordle|слово|букв|словес|анаграм/iu.test(idea)) return 'words';
  if (/тамагочи|ухаж|покорм|забот|питом|прируч/iu.test(idea)) return 'care';
  if (/сортир|три в ряд|три-в-ряд|головолом|matching|пары|пару/iu.test(idea)) return 'matching';
  return 'explore';
}
export function inferWorld(s) {
  return /косм|планет|марс|зв[её]зд|астероид|ракет|спутник/iu.test(s)?'space':
    /океан|мор[еяск]|подвод|рыб|осьминог|риф/iu.test(s)?'sea':
    /(?<![а-яё])(?:лед(?:я|ник|ов|$|\s)|лёд|сне[гж]|зим|пингвин)/iu.test(s)?'ice':
    /сад|цвет|пч[её]л|растен|оранж|пыльц/iu.test(s)?'garden':
    /город|машин|поезд|вокзал|робот|гонк/iu.test(s)?'city':
    /пустын|дюн|каньон/iu.test(s)?'desert':/гор[аы]|скал/iu.test(s)?'mountains':'forest';
}
export function selectAssets(job,design) {
  const idea=String(job.idea||'');
  const mentioned=Object.entries(heroStems).map(([id,pattern])=>({id,at:idea.search(pattern)}))
    .filter(x=>x.at>=0).sort((a,b)=>a.at-b.at);
  const heroAsset=(design?.heroAsset && Object.hasOwn(characters,design.heroAsset) ? design.heroAsset : null) ?? mentioned[0]?.id ??
    (inferWorld(idea)==='space'?'astronaut':'adventurer');
  const world=worldTextures[design?.world]?.length ? design.world :
    inferWorld(idea)==='forest' && !/лес/iu.test(idea) && ['garden','sea','space','city','ice','desert','mountains'].includes(job.themeId)?job.themeId:inferWorld(idea);
  const textureId=worldTextures[world][(String(job.id||'').charCodeAt(0)||0)%worldTextures[world].length];
  return {genre:inferGenre(idea),world,heroAsset,textureId};
}

let indexPromise;
async function onlineIndex() {
  if(!indexPromise) indexPromise=(async()=>{
    const headers={'User-Agent':'Igrolet/1.0 asset resolver'};
    const [models,textures]=await Promise.all([
      fetch('https://api.github.com/repos/Hidencod/tge-assets/git/trees/main?recursive=1',{headers,signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).catch(()=>null),
      fetch('https://api.polyhaven.com/assets?t=textures',{headers,signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).catch(()=>null)
    ]);
    return {models:new Set(models?.tree?.map(x=>x.path)??[]),textures:textures??{}};
  })().catch(()=>({models:new Set(),textures:{}}));
  return indexPromise;
}
export async function resolveAssets(job,signal,design) {
  const selected=selectAssets(job,design);
  const index=await onlineIndex();
  signal.throwIfAborted();
  const model=characters[selected.heroAsset];
  const previewPath='packs/'+model.path.replace(/\/[^/]+$/,m=>'/thumbs'+m)+'.webp';
  const refs=[];
  // Only licensed, bundled models may be selected. Internet metadata verifies the source.
  const isQuaternius=model.path.startsWith('quaternius/');
  const modelAvailable=isQuaternius || model.path.startsWith('mint/')
    ? true : index.models.has('packs/'+model.path+'.glb');
  if(isQuaternius) {
    try {
      const {readFile}=await import('node:fs/promises');
      refs.push({name:'character.webp',bytes:await readFile(new URL('../../web/public/director3d/'+model.file+'.webp',import.meta.url))});
    } catch {signal.throwIfAborted();}
  } else if(model.path.startsWith('mint/')) {
    const {readFile}=await import('node:fs/promises');
    refs.push({name:'character.'+(model.preview?.split('.').pop()??'png'),bytes:await readFile(new URL('../../web/public/director3d/'+(model.preview??model.file+'.png'),import.meta.url))});
  } else if(modelAvailable) {
    try {
      const r=await fetch('https://raw.githubusercontent.com/Hidencod/tge-assets/main/'+previewPath,
        {signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])});
      if(r.ok) {
        const bytes=new Uint8Array(await r.arrayBuffer());
        if(bytes.length>100 && bytes.length<1_000_000) refs.push({name:'character.webp',bytes});
      }
    } catch {signal.throwIfAborted();}
  }
  const texture=textureLibrary[selected.textureId];
  refs.push({path:fileURLToPath(new URL('../../web/public/director3d/textures/'+texture.color,import.meta.url))});
  const textureVerified=texture.license==='CC0' && (texture.source?.includes('ambientcg.com') || !!index.textures[selected.textureId]);
  return {...selected,refs,online:{model:modelAvailable,texture:textureVerified}};
}
