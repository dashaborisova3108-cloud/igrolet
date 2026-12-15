import { validDirector, directorSeed } from '../../shared/director.ts';
import { unsafe } from './blueprint.mjs';

function shorten(s,n) {
  const clean=s.replace(/[<>\u0000-\u001f]/g,'').trim();
  if(clean.length<=n) return clean;
  return clean.slice(0,n+1).replace(/\s+\S*$/,'').trim() || clean.slice(0,n);
}
// Offline emergency route. All actions are engine-owned and checked by validDirector.
export function flatFallback(job) {
  const idea=String(job.idea||'').trim();
  if(!idea || unsafe(idea)) throw Error('Unsafe idea');
  const w=(re)=>re.test(idea);
  const world=w(/косм|планет|марс|звезд|звёзд|астероид|ракет|спутник/iu)?'space':
    w(/океан|мор[еяск]|подвод|рыб|осьминог|риф/iu)?'sea':
    w(/лед|лёд|сне[гж]|зим|пингвин/iu)?'ice':
    w(/сад|цвет|пч[её]л|растен|оранж|пыльц/iu)?'garden':
    w(/город|машин|поезд|вокзал|робот|гонк/iu)?'city':
    w(/пустын|дюн|каньон/iu)?'desert':w(/гор[аы]|скал/iu)?'mountains':'forest';
  const shape=w(/кот|кошк/iu)?'cat':w(/лис/iu)?'fox':w(/миш|медвед/iu)?'bear':
    w(/робот|дрон/iu)?'robot':w(/осьминог/iu)?'octopus':w(/сов/iu)?'owl':w(/крол|зай/iu)?'rabbit':
    w(/дракон/iu)?'dragon':w(/лягуш/iu)?'frog':'child';
  const subject=w(/робот/iu)?'Робот':w(/кот|кошк/iu)?'Кот':w(/лис/iu)?'Лисёнок':
    w(/пч[её]л/iu)?'Пчёлка':w(/пингвин/iu)?'Пингвин':w(/осьминог/iu)?'Осьминог':'Герой';
  const places={forest:['Тропа','Поляна','Лесной выход'],garden:['Садовая тропа','Цветочная площадка','Павильон'],
    space:['Посадочная палуба','Орбитальный отсек','Шлюз'],sea:['Риф','Затонувшая бухта','Маяк'],
    city:['Улица','Площадь','Вокзал'],ice:['Ледяная тропа','Обсерватория','Ледяной выход'],
    desert:['Каньон','Оазис','Перевал'],mountains:['Ущелье','Горная тропа','Вершина']}[world];
  const goal=shorten(idea,115);
  const theme=w(/готов|пряник|тест[оа]|пек|кухн/iu)?['Ингредиенты','Тесто','Печь']:
    w(/езд|гонк|машин/iu)?['Деталь','Панель управления','Финиш']:
    w(/выраст|цвет|пыльц|семен/iu)?['Семена','Грядка','Цветок']:
    w(/чин|ремонт|робот|спутник/iu)?['Деталь','Механизм','Сигнал']:
    ['Находка','Приёмник','Цель'];
  const [item,receiver,finish]=theme;
  const chapters=places.map((place,i)=>({title:place,tasks:[
    {kind:'search',name:'Следы',hint:'Осмотри следы на тропе'},
    {kind:'collect',name:item,hint:'Возьми: '+item.toLowerCase()},
    {kind:'deliver',name:receiver,hint:'Передай находку: '+receiver.toLowerCase()},
    {kind:i===1?'time':i===2?'visit':'align',name:i===2?finish:'Метки',
      hint:i===1?'Останови свет в золотой зоне':i===2?'Доберись до цели':'Совмести метки механизма'}
  ]}));
  const plan={format:'director-flat-v1',title:shorten(idea,58),goal,
    hero:{name:subject,shape,fur:'#D99A4E',accent:'#FFF1C9'},world,chapters,
    win:'Цель достигнута! '+shorten(idea,92)};
  if(!validDirector(plan)) throw Error('Invalid offline route');
  return plan;
}
