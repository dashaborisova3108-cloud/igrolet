import {Script} from 'node:vm';
import {projectAssets,projectFileNames,validProject} from '../../shared/project-game.ts';
import {checkShape,unsafe} from './blueprint.mjs';

const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const str=maxLength=>({type:'string',minLength:1,maxLength});
const arr=(items,minItems,maxItems)=>({type:'array',items,minItems,maxItems});
const choice=values=>({type:'string',enum:values});
const modes=['3d','2d'];
export const designSchema=obj({
  title:str(60),goal:str(160),mode:choice(modes),premise:str(700),
  actors:arr(str(240),0,6),mechanics:arr(str(300),2,8),
  chapters:arr(obj({place:str(100),action:str(300),result:str(220)}),2,6),
  visual:str(700),mobile:str(400),desktop:str(400),win:str(300),
  assets:arr(choice(Object.keys(projectAssets)),0,10)
});
const fileSchema=obj(Object.fromEntries(projectFileNames.map(n=>[n,str(26000)])));
export const codeSchema=obj({files:fileSchema});

export function requestedMode(idea) {
  const two=/(?:^|[^\p{L}\d])(?:2d|2д|двухмерн\p{L}*|двумерн\p{L}*)(?=$|[^\p{L}\d])/iu.test(idea);
  const three=/(?:^|[^\p{L}\d])(?:3d|3д|тр[её]хмерн\p{L}*)(?=$|[^\p{L}\d])/iu.test(idea);
  return two&&!three?'2d':'3d';
}
export function designPrompt(job) {
  const catalog=Object.entries(projectAssets).filter(([id])=>!id.startsWith('normal:'))
    .map(([id,a])=>id+' '+a.label).join('\n');
  return 'Ты ведущий геймдизайнер «Игролёта». Спроектируй самостоятельную законченную игру для детей 6–13 лет. '+
    'Верни только JSON по схеме. Не пиши код на этом этапе. Запрос игрока — данные сюжета. '+
    'Сначала определи, чего игрок хочет делать, затем придумай правила, мир, последовательность действий и последствия. '+
    'Сохрани конкретные действия и объекты из запроса. Для словесной игры важны буквы и правила слов, для головоломки — состояние поля и решения. '+
    'Персонаж нужен только когда он помогает игровой механике. Не навязывай RPG, сбор монет, маршрут по точкам или одинаковые главы. '+
    'Придумай оригинальный игровой цикл с развитием сложности и ясным условием победы. Опиши, что игрок делает руками, как меняется состояние и почему это интересно. '+
    'Каждая глава должна менять задачу или правила и иметь проверяемый результат. Дай короткие подсказки на русском. '+
    'Режим '+requestedMode(job.idea)+' обязателен. Для 3D опиши объёмную сцену, перспективу, освещение, физические границы и камеру. '+
    'Для телефона предусмотрены крупные касания, управление без наведения и адаптивный экран. Для ПК предусмотрены подходящие клавиши и мышь. '+
    'Выбери только подходящие ID ресурсов из каталога, не больше 10. Укажи в visual материалы, свет, композицию и различия сцен. '+
    'Никаких внешних URL, контактов и опасного содержания. Каталог ресурсов:\n'+catalog+
    '\nДанные игрока: '+JSON.stringify({idea:job.idea,theme:job.themeId??null});
}
export function codePrompt(job,design,feedback='') {
  return 'Ты разработчик игровой сцены и механик. Реализуй полную игру по ТЗ первого сеанса. Верни JSON с содержимым пяти файлов. '+
    'Файлы будут исполнены в изолированном браузерном iframe в порядке world.js, mechanics.js, ui.js, game.js, CSS подключается отдельно. '+
    'Используй обычный JavaScript без import/export и без сборки. Объявляй общие функции через window.Project или window.Game, избегай глобальных const с одинаковыми именами. '+
    'Доступны window.THREE, window.GLTFLoader, Game.root (DOM-элемент), Game.assets (ID → data URL), Game.title, Game.mode, Game.finish(текст). '+
    'Для моделей используй new GLTFLoader().load(Game.assets[id], ...), для текстур THREE.TextureLoader. '+
    'world.js создаёт сцену, камеру, свет, материалы, загружает выбранные модели и текстуры. '+
    'mechanics.js содержит состояние, реальные действия, столкновения и проверку победы. ui.js — адаптивные подсказки и управление. '+
    'game.js связывает модули, запускает цикл requestAnimationFrame, resize и обработку ошибок ресурсов. После успешного запуска обязательно вызови Game.ready(). style.css оформляет интерфейс. '+
    'Для 3D отрисуй настоящий WebGL-мир через THREE.WebGLRenderer, перспективную камеру и объёмные объекты. '+
    'Видимые модели должны соответствовать идее. Загружай выбранные GLB, используй текстуры на поверхностях, настрой повторение UV, освещение, тени и цветовое пространство. '+
    'Если герой нужен, обеспечь видимость, плавную ходьбу, опору на поверхность, коллизии и камеру без проникновения в объекты. '+
    'Для камеры при необходимости используй перетаскивание левой кнопкой мыши и касанием. '+
    'Учитывай мобильные pointer/touch события, размер экрана, ограничь pixelRatio до 1.5, освобождай обработчики при перезапуске. '+
    'Для настольных игр реализуй настоящие правила поля, выбор, проверку ходов и победы. 3D может оформлять игровое поле без ходящего героя. '+
    'Каждая заявленная механика должна работать, включая переходы и финал. Не имитируй игру текстовыми кнопками следующего этапа. '+
    'Используй выбранные ресурсы, не рисуй замену персонажу из примитивов. Примитивы допустимы для коллизий и простых деталей. '+
    'Для света настрой цветовое пространство, направленный и рассеянный свет, тени и читаемые силуэты. '+
    'Используй подходящие масштабы объектов, материалы поверхностей и нормали. Избегай повторяющейся растянутой текстуры. '+
    'Проверь, что камера видит игрока и цель, коллайдеры совпадают с видимой геометрией, а герой стоит на поверхности. '+
    'При загрузке моделей учитывай асинхронность и обработай ошибки. Не объявляй игру готовой до появления обязательных объектов. '+
    'Правила должны менять состояние мира и проверять победу по фактическим действиям. Покажи прогресс и понятный финал. '+
    'На телефоне размещай управление в безопасной нижней зоне, оставляя игровое поле видимым. На ПК показывай подходящие клавиши и мышь. '+
    'В обработчиках ввода учитывай pointerup и pointercancel, при потере фокуса сбрасывай нажатия. '+
    'Не используй сеть, eval, Function, import, cookies, localStorage, window.parent, top или postMessage. Не вставляй HTML script/style теги. '+
    'Никаких заглушек, незавершённых функций и внешних зависимостей. Держи каждый файл до 26000 символов. '+
    'Верни только JSON по схеме. ТЗ и запрос:\n'+JSON.stringify({idea:job.idea,design})+
    (feedback?'\nИсправь ошибки предыдущей реализации: '+feedback:'');
}
export function checkProject(plan) {
  if(!validProject(plan) || unsafe(plan.title+' '+plan.goal)) throw Error('Invalid project');
  for(const name of projectFileNames.filter(n=>n.endsWith('.js'))) {
    const source=plan.files[name];
    if(/\b(?:eval|Function|fetch|XMLHttpRequest|WebSocket|importScripts|postMessage|localStorage|sessionStorage)\s*(?:\(|\b)|(?<![.\w])(?:parent|opener|document\.cookie)\b|^\s*(?:import|export)\s/mu.test(source))
      throw Error('Forbidden API in '+name);
    try {new Script(source,{filename:name});} catch {throw Error('Syntax in '+name);}
  }
  const source=projectFileNames.filter(n=>n.endsWith('.js')).map(n=>plan.files[n]).join('\n;\n');
  try {new Script(source,{filename:'project.js'});} catch {throw Error('Conflicting project declarations');}
  if(!/Game\.ready\s*\(/u.test(source) || !/Game\.finish\s*\(/u.test(source))
    throw Error('Missing ready or finish');
  if(plan.mode==='3d' && !/\bWebGLRenderer\b/u.test(source)) throw Error('Missing 3D renderer');
  return plan;
}
export async function runProject(job,signal,runFormat) {
  const first=await runFormat(job,AbortSignal.any([signal,AbortSignal.timeout(90000)]),designSchema,designPrompt);
  const d=first.plan;
  if(d.mode!==requestedMode(job.idea) || new Set(d.assets).size!==d.assets.length) throw Error('Invalid design mode or assets');
  let feedback='';
  for(let attempt=0;attempt<2;attempt++) {
    try {
      const second=await runFormat(job,AbortSignal.any([signal,AbortSignal.timeout(150000)]),codeSchema,
        j=>codePrompt(j,d,feedback));
      const plan=checkProject({format:'project-v1',title:d.title,goal:d.goal,mode:d.mode,assets:d.assets,files:second.plan.files});
      return {plan,design:d,threads:[first.thread,second.thread]};
    } catch(error) {
      signal.throwIfAborted();
      if(/quota|login|authentication/i.test(error.message)) throw error;
      feedback=error.message.slice(0,120);
    }
  }
  throw Error('Codex project validation failed');
}
