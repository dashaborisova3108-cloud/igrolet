export const styles={
 storybook:{sun:0.76,fill:0.88,ground:[.33,.37,.45],wash:.05,fog:.16,angle:[.64,-1,.42],textureMix:.50},
 painted:{sun:.66,fill:.93,ground:[.38,.36,.46],wash:.13,fog:.24,angle:[-.42,-1,.58],textureMix:.58},
 diorama:{sun:.82,fill:.76,ground:[.42,.34,.31],wash:.065,fog:.09,angle:[.42,-1,-.60],textureMix:.46},
 natural:{sun:.81,fill:.70,ground:[.33,.39,.45],wash:.025,fog:.17,angle:[.52,-1,.65],textureMix:.72},
};
export const textures={
 forest:{style:'natural',slug:'forest_floor',label:'Лесная почва',authors:'eye-candy.xyz',normal:'brown_mud_03_nor.jpg'},
 coast:{style:'natural',slug:'coast_sand_01',label:'Прибрежный песок',authors:'Rob Tuytel',normal:'sand_01_nor.jpg'},
 wood:{style:'diorama',slug:'oak_wood_planks',label:'Дубовые доски',authors:'Dimitrios Savva'},
 metal:{style:'natural',slug:'metal_plate',label:'Металлическая плита',authors:'Rob Tuytel'},
 snow:{style:'painted',slug:'snow_01',label:'Снег',authors:'Rob Tuytel',normal:'snow_02_nor.jpg'},
 meadow:{style:'storybook',slug:'aerial_grass_rock',label:'Трава и камень',authors:'Rob Tuytel',normal:'aerial_grass_rock_nor.jpg'},
 stone:{style:'storybook',slug:'stone_tiles_02',label:'Каменная кладка',authors:'Charlotte Baglioni',normal:'cobblestone_floor_01_nor.jpg'},
};
// Catalogued originals, not input placeholders. Per-model author and license details
// are included in licenses.json by the existing Studio archive writer.
export const licensedModels={
 Fox:['storybook','painted'],ToyCar:['diorama'],Lantern:['natural','storybook','painted'],
 Avocado:['natural','diorama'],WaterBottle:['natural','diorama'],BarramundiFish:['natural'],
};
export function textureInfo(id){
 if(!Object.hasOwn(textures,id))return null;
 const x=textures[id];
 return {...x,file:'igrolet-scene-'+id+'.jpg',normalFile:x.normal??null,source:'https://polyhaven.com/a/'+x.slug,
  license:'CC0-1.0',changes:'Размер уменьшен для браузера; цвет подбирается освещением сцены.'};
}
export function sceneArtReport(visual,used=[]){
 if(!visual)return {style:null,texture:null,licensedModels:used,
   fallbacks:['Старая игра: исходные материалы и палитра сохранены.']};
 const texture=textureInfo(visual.texture);
 return {style:visual.style,texture,licensedModels:used.filter(x=>Object.hasOwn(licensedModels,x)),
   fallbacks:[...(!texture?['Подходящего покрытия нет в проверенном каталоге; использован авторский материал.']:[]),
    ...(!used.length?['Подходящая модель не использована; формы созданы специально для этой сцены.']:[])]};
}
export function validateVisual(visual,meshes=[]){
 if(!visual)return;
 const defs=new Map(meshes.map(m=>[m.name,m]));
 const names=new Set([...defs.keys(),...visual.models]);
 if(visual.surface&&!defs.has(visual.surface))throw Error('Use an existing mesh for visual.surface');
 if(visual.texture!=='none'&&!visual.surface)throw Error('Select a supporting surface for the licensed texture');
 if(visual.texture==='none'&&visual.surface)throw Error('Do not mark an untextured mesh as a licensed surface');
 if(visual.surface&&(visual.hero===visual.surface||visual.priority.includes(visual.surface)))throw Error('Use the environment texture on a non-interactive surface');
 for(const name of [visual.hero,...visual.priority])if(!names.has(name))throw Error('Use a visible asset name in visual.hero/priority');
 if(new Set(visual.priority).size!==visual.priority.length||visual.priority.includes(visual.hero))
  throw Error('Hero and interactive markers must be distinct');
 for(const model of visual.models)if(defs.has(model))throw Error('Licensed models must not shadow authored meshes');
 for(const model of visual.models)if(!licensedModels[model]?.includes(visual.style))
  throw Error('The licensed model and art style do not fit; choose a different asset or a custom silhouette');
}
