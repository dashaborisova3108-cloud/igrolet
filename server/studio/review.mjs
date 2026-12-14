import {ApiError} from "../hero-errors.mjs";
import {moderatePublication} from "../moderation.mjs";

const goals={
  survey:"Собери все предметы и найди выход.",
  order:"Посети точки по порядку номеров.",
  lights:"Зажги все огни и дойди до выхода.",
  relay:"Перенеси предметы к выходу по одному.",
  choice:"Выбери три точки из четырёх и найди выход.",
  pairs:"В каждой паре начни с нечётного номера."
};

// Only model-owned fields may be replaced. The user's idea is checked separately.
export async function reviewDesign(plan,moderate=moderatePublication){
  const fields=[
    [plan,"title","Путешествие за горизонт"],
    [plan,"ending","Все испытания пройдены. Путь открыт!"],
    ...plan.chapters.flatMap((c,i)=>[
      [c,"title","Переход "+(i+1)],
      [c,"goal",c.mission?"Доберись до цели и выполни задание.":goals[c.rules[0]]]
    ])
  ];
  const payload=()=>fields.map(([obj,key],i)=>({path:"studio."+i,text:obj[key]}));
  for(let round=0;round<3;round++){
    try {await moderate(payload());return round>0;}
    catch(e){
      if(e.code!=="CONTENT_REWRITE")throw e;
      const paths=new Set(e.fields?.map(f=>f.path));
      const ids=payload().flatMap((f,i)=>paths.has(f.path)?[i]:[]);
      if(round===2||!ids.length||ids.length!==paths.size||ids.some(i=>fields[i][0][fields[i][1]]===fields[i][2])){
        throw Object.assign(new ApiError(422,"STUDIO_REJECTED","Твоя идея прошла проверку. Не получилось подобрать текст игры. Попробуй создать её ещё раз."),{stage:"model"});
      }
      console.info("Studio: revising generated fields",ids);
      for(const i of ids){
        const [obj,key,value]=fields[i];obj[key]=value;
      }
    }
  }
}
