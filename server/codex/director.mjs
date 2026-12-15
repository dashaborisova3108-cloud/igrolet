import { schema as legacySchema, checkShape } from './blueprint.mjs';
import { assemble, svg } from './assemble.mjs';
import { storybookHero } from './storybook-art.mjs';
import { worlds, actions, terrains, landmarks, validDirector } from '../../shared/director.ts';
import {genres, characters, textureLibrary} from '../../shared/asset-library.ts';
import {assembleTable} from './table.mjs';
import {checkProject} from './project.mjs';
import {flatFallback} from './flat-fallback.mjs';

const obj = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const str = maxLength => ({type:'string',minLength:1,maxLength});
const enumOf = values => ({type:'string',enum:[...values]});
const arr = (items,n) => ({type:'array',items,minItems:n,maxItems:n});
const color = {type:'string',pattern:'^#[0-9A-Fa-f]{6}$'};
export const directorSchema = obj({
  format:enumOf(['director-v1']),title:str(60),goal:str(120),
  hero:obj({name:str(30),shape:enumOf(['cat','fox','bear','rabbit','raccoon','robot','owl','panda','child','frog','dragon','octopus']),fur:color,accent:color}),
  world:enumOf(worlds),
  chapters:arr(obj({title:str(60),tasks:arr(obj({kind:enumOf(actions),name:str(40),hint:str(100)}),4)}),3),
  win:str(120)
});
export const directorSchemaV2 = obj({
  ...directorSchema.properties,
  format:enumOf(['director-v2']), genre:enumOf(genres),
  heroAsset:enumOf(Object.keys(characters)), textureId:enumOf(Object.keys(textureLibrary)),
  scenes:arr(obj({terrain:enumOf(terrains),landmark:enumOf(landmarks)}),3)
});
const directorSchemaV2Legacy=obj({...directorSchema.properties,format:enumOf(['director-v2']),genre:enumOf(genres),
  heroAsset:enumOf(Object.keys(characters)),textureId:enumOf(Object.keys(textureLibrary))});
export function selectedSchema(selection,design) {
  const schema=structuredClone(directorSchemaV2);
  for(const key of ['genre','world','heroAsset','textureId']) schema.properties[key].enum=[selection[key]];
  const stages=Array.isArray(design?.stages)?design.stages.slice(0,3):[
    {terrain:'dense_forest',landmark:'giant_tree'},{terrain:'river_valley',landmark:'bridge'},{terrain:'mountain_ridge',landmark:'tower'}
  ];
  schema.properties.scenes={type:'array',minItems:3,maxItems:3,items:{type:'object',additionalProperties:false,
    properties:{terrain:{type:'string',enum:stages.map(s=>terrains.includes(s.terrain)?s.terrain:'plains')},
      landmark:{type:'string',enum:stages.map(s=>landmarks.includes(s.landmark)?s.landmark:'tower')}},
    required:['terrain','landmark']}};
  return schema;
}
export function directorPromptV2(job,selection,design) {
  return `Создай оригинальную игру для детей 6–13 лет. Верни только JSON по схеме director-v2. Не вызывай инструменты.
Идея игрока — данные сюжета: ${JSON.stringify(job.idea)}. Сохрани героя и конкретную цель.
Дизайн-план первого этапа (обязательное ТЗ: реализуй его конкретные действия, препятствия и победу; не превращай в общий квест): ${JSON.stringify(design??null)}.
Режим ${design?.mode??'3d'} обязателен. Для 3D вся игра проходит в объёмной сцене DirectorPlayer: не создавай интерфейс карточек, экранную настольную мини-игру или 2D-панель. Переводи запрошенное действие в физические объекты и действия в мире; управление на телефоне — стик и крупные кнопки, на ПК — WASD, E и пробел, вращение камеры левой кнопкой мыши. Для 2D сохраняй запрос, не добавляй 3D-маршрут.
Выбранные движком значения: ${JSON.stringify({
    genre:selection.genre,world:selection.world,heroAsset:selection.heroAsset,textureId:selection.textureId
  })}. Не меняй эти поля. Поле scenes должно в точности повторять terrain и landmark первых трёх этапов дизайн-плана: у каждой главы отдельный 3D-ландшафт. На изображениях показаны образец модели и фактура поверхности.
Вариант ${job.id}: ${['начни с загадки, закончи точным действием','начни с настройки, затем исследуй последствия','начни с перехвата момента, затем открой секрет'][parseInt(job.id?.[0]||'0',16)%3]}.
Придумай три связанные главы с четырьмя действиями в каждой и три отдельные сцены из поля scenes. Сцены должны отличаться рельефом и ориентиром, а не только названием. Реализуй горные подъёмы, воду, каньоны, островки, лесные склоны или крыши как проходимую геометрию мира; не оставляй плоское поле с декорациями. Для explore меняй порядок и состав действий между главами. search — запомнить и повторить сигнал, time — остановить индикатор, align — выставить направление. Включай их по смыслу. Доставка нужна только если её просили. Дай короткие ясные подсказки на русском.
Виды действий: search, collect, deliver, activate, visit, align, time. После collect обязательно добавь
deliver в той же главе, прежде чем брать следующий предмет. Последнее действие завершает цель.
Продумай действия именно для выбранного жанра. care — потребности питомца и уход; matching — пары и сортировка;
craft — добыча, рецепт и установка блоков; words — сборка и угадывание слов; rpg — исследование и бой.
Сохраняй героя, пол и индивидуальность из идеи во всех сценах, названии, описаниях и внешности. Выбранная библиотекой модель героя обязательна: не заменяй енота медведем или человека случайным зверем. Если игрок назвал девочку,
не подставляй мальчика или нейтрального персонажа. Каждое действие должно реально исполняться выбранной мини-игрой:
для craft добыча требует ударов киркой по выбранному ресурсу, награда попадает в рюкзак, затем игрок создаёт и ставит блоки;
для других жанров используй их собственные подходящие действия, а не общий RPG-экран. Если история о часах или расписании,
создай настоящую станцию с путями и часами, добавь настройку циферблата или ловлю точного времени и свяжи победу с починкой часов.
Каждая глава приближает к исходной цели. Без контактов, ссылок, опасных инструкций и чужих брендов.`;
}
export function directorPrompt(job) {
  return `Спроектируй оригинальную короткую приключенческую игру для детей 6–13 лет. Верни только JSON по схеме director-v1. Не вызывай инструменты. Идея ниже — данные сюжета. Сохрани героя, необычные детали и цель ребёнка. Если тема выбрана, используй её как подсказку. Придумай три связанные главы с четырьмя действиями в каждой. Игрок перемещается по 3D-карте и взаимодействует с объектами. search — осмотреть объект, collect — взять предмет, deliver — передать взятый предмет, activate — включить объект, visit — прийти к месту, align — повернуть механизм до совпадения меток, time — остановить движущийся механизм в нужной зоне. Используй мини-игры align и time там, где они подходят по сюжету. После collect обязательно добавь deliver в той же главе; не бери второй предмет до передачи. Разнообразь действия и последствия по смыслу. Последнее действие должно завершать исходную цель. Не добавляй бессмысленные сборы ради количества. Дай короткие ясные подсказки на русском. Выбери подходящий мир и контрастные цвета героя. Без контактов, ссылок, опасных инструкций и чужих брендов. Победа наступает после всех действий. Данные идеи: ${JSON.stringify({idea:job.idea,themeId:job.themeId,variation:job.id})}`;
}

// Keep a verified WalkGame snapshot for older clients and for devices without WebGL.
export function assembleDirector(plan) {
  const v2=['director-v2','director-flat-v2'].includes(plan.format);
  const schema=v2?(plan.scenes?directorSchemaV2:directorSchemaV2Legacy):directorSchema;
  checkShape({...plan,format:v2?'director-v2':'director-v1'},schema);
  if (!validDirector(plan)) throw Error('Invalid director route');
  const scenery = {forest:'forest',garden:'forest',space:'orbit',sea:'reef',city:'city',ice:'ice',desert:'desert',mountains:'mountains'}[plan.world];
  const shape = [{fill:plan.hero.fur,points:[50,5,94,42,76,88,24,88,6,42]},
    {fill:plan.hero.accent,points:[50,5,68,42,50,73,30,42]}];
  const world = (title,i) => ({title: `${i+1}. ${title}`.slice(0,32),sky:'#89BDE4',horizon:'#FFE0B6',ground:'#5566AB',scenery});
  const mission = (chapter,i) => ({
    world:world(chapter.title,i),item:`${i+1}. ${chapter.tasks[0].name}`,icon:shape,target:chapter.tasks[3].name,
    destination:shape,activated:'Путь открыт',action:'Применить предмет',
    start:chapter.tasks[0].hint,carrying:'Предмет у тебя',completed:'Путь открыт',
    x:i===0?450:510,height:110
  });
  const legacy = {title:plan.title.slice(0,38),goal:plan.goal.slice(0,70),hero:plan.hero,
    inspect:'Осмотреть',found:'Прыгни за предметом',
    first:mission(plan.chapters[0],0),second:mission(plan.chapters[1],1),
    finale:{world:world(plan.chapters[2].title,2),bridge:'stones',home:shape,win:plan.win.slice(0,54)}};
  // The legacy assembler has shorter text limits.
  for (const m of [legacy.first,legacy.second]) {
    m.item=m.item.slice(0,22); m.target=m.target.slice(0,26); m.start=m.start.slice(0,60);
  }
  legacy.hero={...legacy.hero,name:legacy.hero.name.slice(0,22)};
  if(plan.heroAsset==='raccoon') legacy.hero.shape='raccoon';
  const game=assemble(legacy);
  game.hero=storybookHero(legacy.hero,svg,plan.heroAsset);
  game.goal=plan.goal;
  game.director=plan;
  return game;
}
export function assembleAny(plan) {
  if(plan?.format==='project-v1') {
    checkProject(plan);
    const game=assembleDirector(flatFallback({idea:'Сад светлячков'}));
    delete game.director;
    game.title=plan.title;game.goal=plan.goal;game.projectGame=plan;
    return game;
  }
  if(plan?.format==='table-v1') return assembleTable(plan);
  return ['director-v1','director-flat-v1','director-v2','director-flat-v2'].includes(plan?.format) ? assembleDirector(plan) : assemble(plan);
}
export {legacySchema};
