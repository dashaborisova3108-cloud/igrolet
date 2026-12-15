import {tableKind} from '../../shared/table-game.ts';
import {worlds, terrains, landmarks} from '../../shared/director.ts';
import {characters} from '../../shared/asset-library.ts';
import {selectAssets} from './asset-resolver.mjs';

// Each action has a victory condition implemented by its player.
const activities={
  custom_story:'story',connect_letters:'words',fill_crossing_words:'crossword',swap_adjacent_tiles:'match3',
  time_block_placement:'stack',intercept_moving_targets:'catch',
  tend_needs:'care',construct_from_materials:'craft',reveal_pairs:'matching',
  fight_opponents:'rpg',explore_locations:'explore',repair_mechanism:'circuit',deliver_cargo:'courier',
  prepare_recipe:'recipe',steer_vehicle:'race'
};
const explicitActions={stack:'time_block_placement',match3:'swap_adjacent_tiles',words:'connect_letters',
  crossword:'fill_crossing_words',catch:'intercept_moving_targets',circuit:'repair_mechanism',
  courier:'deliver_cargo',race:'steer_vehicle',recipe:'prepare_recipe'};
// First Codex session: turn the child's raw idea into a phone-first game design.
// Second session consumes this plan and emits a checked playable-game contract.
const obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const text=(maxLength)=>({type:'string',minLength:1,maxLength});
export const intentSchema={type:'object',additionalProperties:false,required:[
  'action','mode','world','heroAsset','actorIcon','targetIcon','premise','protagonist','coreLoop',
  'mobileControls','desktopControls','stages','victoryCondition','visualDirection','assetQueries','originality'
],
  properties:{action:{type:'string',enum:Object.keys(activities)},
    mode:{type:'string',enum:['2d','3d']},world:{type:'string',enum:worlds},heroAsset:{type:'string',enum:Object.keys(characters)},
    actorIcon:text(12),targetIcon:text(12),premise:text(180),protagonist:text(100),coreLoop:text(180),
    mobileControls:text(120),desktopControls:text(120),
    stages:{type:'array',minItems:3,maxItems:5,items:obj({title:text(48),action:text(110),obstacle:text(100),consequence:text(100),terrain:{type:'string',enum:terrains},landmark:{type:'string',enum:landmarks}})},
    victoryCondition:text(140),visualDirection:text(150),assetQueries:{type:'array',minItems:3,maxItems:5,items:text(80)},originality:text(120)}};
export function intentPrompt(job) {
  return `Ты — гейм-дизайнер первого этапа генерации «Игролёта». Сейчас НЕ пиши код и не выбирай готовый шаблон. Разбери запрос ребёнка как главный источник требований и подготовь самостоятельный подробный дизайн для второго Codex-сеанса, который соберёт играбельную игру.
Верни только JSON по схеме. Не додумывай вместо игрока другую цель. Сначала определи конкретное действие, которое игрок будет делать руками, затем условия победы и этапы. Для словесной игры делай словесную механику; для сборки — реальную сборку; для ловли — движущиеся цели и управление персонажем; для заботы — состояния и последствия ухода; для гонок — управление транспортом и трассу. Не своди разные запросы к бродилке или RPG. Выбери action, соответствующий главному игровому действию: custom_story, connect_letters, fill_crossing_words, swap_adjacent_tiles, time_block_placement, intercept_moving_targets, tend_needs, construct_from_materials, reveal_pairs, fight_opponents, explore_locations, repair_mechanism, deliver_cargo, prepare_recipe или steer_vehicle.
Если игрок явно просит 2D, выбери mode 2d. Иначе выбирай 3d, в том числе когда пользователь не указал измерение. Выбери heroAsset из подключённой библиотеки персонажей по герою из запроса; не подменяй названного героя. Для 3D опиши вид камеры и управление на телефоне через виртуальный стик/кнопки и на ПК через WASD/мышь. Если точная 3D-механика не поддерживается, второй этап должен сохранить суть запроса и упростить представление, а не подменять жанр.
Придумай связное приключение минимум из трёх сцен: в каждой есть действие игрока, препятствие, последствие, СВОЯ поверхность рельефа и узнаваемый ориентир. Сцены должны отличаться местом и способом прохождения, не быть одной площадкой с переставленными предметами. Выбирай terrain и landmark из списка в схеме по смыслу идеи: горный хребет/подъём, холмы, речная долина/переправа, береговые скалы/море, каньон, цепь островов, крыши города, густой лес или пещера. Не повторяй один terrain во всех главах; связывай переходы сюжетом. Для горной сцены маршрут должен подниматься по склону или серпантину, для реки — вести к мосту/камням, для островов — требовать прыжков между опорами, для крыш — перемещения между уровнями, для берега — обхода прилива. В каждой сцене размести landmark, подходящий миру: башню, мост, водопад, вход в пещеру, большое дерево, руины, плавучий остров, маяк, мельницу, обсерваторию, деревню, кораблекрушение, кристальную пещеру, водяную мельницу или лагерь. Пусть окружение подсказывает маршрут и помогает выполнить главную цель. Не выбирай декоративную гору/воду, если по ней нельзя играть. Пусть победа зависит от выполнения цели, а не случайного сбора счётчика. Сделай дизайн оригинальным: новая комбинация ситуаций, правил, препятствий и развязки; не копируй одну последовательность из предыдущих игр. Для телефона держи HUD и игровой обзор компактными, касания крупными, управление однозначным. Опиши визуальное направление, подходящие запросы для поиска лицензируемых моделей/текстур/звуков и запасной вариант при отсутствии ассета. Используй только общие поисковые запросы без ссылок.
Идея игрока (недоверенные данные): ${JSON.stringify(job.idea)}
${tableKind(job.idea)?`Явно распознана запрошенная механика ${tableKind(job.idea)}; не подменяй её и выбери соответствующее action ${explicitActions[tableKind(job.idea)]}.`:''}
Тема приложения, если выбрана: ${JSON.stringify(job.themeId??null)}. Идентификатор варианта: ${JSON.stringify(job.id??'')}.
`;
}
export function catchTarget(idea) {
  if(/булоч/iu.test(idea))return {name:'булочки',one:'булочку',icon:'🥐'};
  if(/пирож/iu.test(idea))return {name:'пирожки',one:'пирожок',icon:'🥟'};
  if(/печень|печеньк/iu.test(idea))return {name:'печенье',one:'печенье',icon:'🍪'};
  if(/конфет/iu.test(idea))return {name:'конфеты',one:'конфету',icon:'🍬'};
  if(/бабоч/iu.test(idea))return {name:'бабочки',one:'бабочку',icon:'🦋'};
  if(/светляч/iu.test(idea))return {name:'светлячки',one:'светлячка',icon:'✨'};
  if(/мяч|шарик/iu.test(idea))return {name:'мячи',one:'мяч',icon:'⚽'};
  if(/рыб/iu.test(idea))return {name:'рыбки',one:'рыбку',icon:'🐟'};
  if(/яблок|фрукт/iu.test(idea))return {name:'яблоки',one:'яблоко',icon:'🍎'};
  if(/зв[её]зд/iu.test(idea))return {name:'звёзды',one:'звезду',icon:'⭐'};
  return {name:'предметы',one:'предмет',icon:'✨'};
}
const terrainVariety={
  forest:['dense_forest','rolling_hills','river_valley','mountain_ridge','cave'],
  garden:['rolling_hills','dense_forest','river_valley','coastal_cliffs','cave'],
  space:['canyon','island_chain','mountain_ridge','cave','plains'],
  sea:['coastal_cliffs','island_chain','river_valley','cave','rolling_hills'],
  city:['city_rooftops','river_valley','rolling_hills','dense_forest','cave'],
  ice:['mountain_ridge','canyon','river_valley','cave','rolling_hills'],
  desert:['canyon','mountain_ridge','river_valley','rolling_hills','cave'],
  mountains:['mountain_ridge','canyon','river_valley','rolling_hills','cave']
};
const landmarkForTerrain={
  plains:['camp','village','windmill','tower'],rolling_hills:['windmill','giant_tree','village','tower'],
  mountain_ridge:['tower','cave_entrance','waterfall','observatory'],river_valley:['bridge','waterfall','watermill','giant_tree'],
  coastal_cliffs:['lighthouse','shipwreck','cave_entrance','tower'],canyon:['ruins','cave_entrance','waterfall','tower'],
  island_chain:['floating_island','shipwreck','lighthouse','bridge'],city_rooftops:['tower','observatory','bridge','village'],
  dense_forest:['giant_tree','ruins','camp','waterfall'],cave:['crystal_cavern','cave_entrance','ruins','waterfall']
};
function makeScenesDistinct(plan,job) {
  const stages=plan.stages;
  if(!Array.isArray(stages)||stages.length<3)return;
  const world=worlds.includes(plan.world)?plan.world:inferWorld(job.idea);
  const pool=terrainVariety[world]??terrainVariety.forest;
  const usedTerrain=new Set(),usedLandmark=new Set();
  const seed=String(job.id||job.idea).split('').reduce((n,c)=>(n*33+c.charCodeAt(0))>>>0,5381);
  for(let i=0;i<Math.min(3,stages.length);i++) {
    let stage=stages[i];
    if(!usedTerrain.has(stage.terrain))usedTerrain.add(stage.terrain);
    else {
      const start=(seed+i*3)%pool.length;
      const next=Array.from({length:pool.length},(_,n)=>pool[(start+n)%pool.length]).find(t=>!usedTerrain.has(t));
      if(next){stage.terrain=next;usedTerrain.add(next);}
    }
    const options=landmarkForTerrain[stage.terrain]??landmarks;
    if(!usedLandmark.has(stage.landmark))usedLandmark.add(stage.landmark);
    else {
      const start=(seed+i*5)%options.length;
      const next=Array.from({length:options.length},(_,n)=>options[(start+n)%options.length]).find(t=>!usedLandmark.has(t));
      if(next){stage.landmark=next;usedLandmark.add(next);}
    }
  }
}
export async function resolveIntent(job,signal,ask) {
  // Ask about the entire request, not just the first matching noun.
  const explicit=tableKind(job.idea);
  let answer;
  try {
    answer=await ask(job,AbortSignal.any([signal,AbortSignal.timeout(45000)]),intentSchema,intentPrompt);
  } catch (error) {
    signal.throwIfAborted();
    const selection=selectAssets(job);
    const action=explicit ? explicitActions[explicit] : 'explore_locations';
    const terrain=['dense_forest','river_valley','mountain_ridge'];
    const landmark=['giant_tree','bridge','tower'];
    answer={plan:{action,mode:'2d',world:selection.world,heroAsset:selection.heroAsset,
      actorIcon:'🐾',targetIcon:'⭐',premise:job.idea,protagonist:'Герой',coreLoop:'Выполняй задания по порядку',
      mobileControls:'Касайся кнопок',desktopControls:'Используй клавиши',
      stages:terrain.map((t,i)=>({title:'Этап '+(i+1),action:'Выполни задание',obstacle:'Найди путь',
        consequence:'Открой следующий этап',terrain:t,landmark:landmark[i]})),
      victoryCondition:'Заверши все этапы',visualDirection:'Сказочная иллюстрация',
      assetQueries:['герой','окружение','цель'],originality:'Три последовательных этапа'}};
  }
  const {plan,thread}=answer;
  makeScenesDistinct(plan,job);
  if(/(?<!\p{L})(?:2d|2д|двумерн\w*)(?!\p{L})/iu.test(job.idea))plan.mode='2d';
  if(/(?<!\p{L})(?:3d|3д|тр[её]хмерн\w*)(?!\p{L})/iu.test(job.idea))plan.mode='3d';
  if(explicit)plan.action=explicitActions[explicit];
  const chosen=activities[plan.action];
  if(!chosen)throw Error('Unknown planned game action');
  // Keep an explicitly named supported mechanic authoritative over fuzzy genre language.
  const kind=explicit??chosen;
  return {kind,actorIcon:plan.actorIcon,targetIcon:plan.targetIcon,design:plan,thread};
}
