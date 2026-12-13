import assert from "node:assert/strict";
import { test } from "node:test";
import { qwenWorkshopPlan } from "./codex/qwen-plan.mjs";

const scene=(title,item,challenge)=>({
  title,item,challenge,background:"Тихий риф под голубой водой",itemArt:"Светлый круглый предмет",
  target:"Ворота рифа",targetArt:"Розовые коралловые ворота",start:"Найди предмет на рифе",
  completed:"Проход открыт",
});
const plan={title:"Риф",heroName:"Оська",heroArt:"Оранжевый осьминог",platformArt:"Широкая плоская опора",style:"Детская гуашь",
  first:scene("Первый риф","Жемчужина","sequence"),second:scene("Бухта","Переключатель","pairs")};
test("local plan has two distinct items and never calls the image service",async()=>{
  let calls=0;
  const fetchPlan=async(url,params)=>{
    calls++;
    assert.equal(url,"http://127.0.0.1:11434/api/chat");
    assert.equal(params.headers.Authorization,undefined);
    const input=JSON.parse(params.body);
    assert.equal(input.model,"qwen3:4b");
    assert.equal(input.think,false);
    const next=structuredClone(plan);
    if(calls===1)next.second.item=next.first.item;
    return Response.json({done:true,done_reason:"stop",message:{content:JSON.stringify(next)}});
  };
  const ready=await qwenWorkshopPlan({idea:"Осьминог хочет вернуть свет на риф"},{fetchPlan});
  assert.equal(calls,2);
  assert.notEqual(ready.first.item,ready.second.item);
  assert.equal(ready.first.action,"Решить загадку");
});
