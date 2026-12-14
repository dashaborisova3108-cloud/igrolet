import test from "node:test";
import assert from "node:assert/strict";
import {advance,beginMotion,stir,blockSlot,required,drift} from "../shared/motion.ts";
import {verifyArcade} from "../shared/arcade.ts";

const stage={kind:"drive",actor:"🚗",target:"🏠",items:["🚧"],instruction:"Объедь препятствия",count:3};
const plan={hero:"🚗",prize:"🏅",world:"city",title:"Поездка домой",ending:"Приехали!",stages:[stage]};
test("arcade accepts data, rejects broken stages, URLs and impossible counts",()=>{
  assert.equal(verifyArcade(plan),plan);
  for(const patch of [{count:0},{count:1.5},{items:[]},{actor:"https://example.com"},{kind:"unknown"}])
    assert.throws(()=>verifyArcade({...plan,stages:[{...stage,...patch}]}));
});
test("driving requires gas and steering",()=>{
  const m=beginMotion(stage);
  for(let i=0;i<80;i++)advance(stage,m,.05,false,0);
  assert.equal(m.t,0);
  for(let i=0;i<26;i++)advance(stage,m,.05,true,0);
  assert.ok(m.hit>0);assert.equal(m.progress,0);
  m.y=42;
  for(let i=0;i<43;i++)advance(stage,m,.05,true,0);
  assert.equal(m.progress,1);
});
test("idle bucket never completes, each catch counts once",()=>{
  const s={...stage,kind:"catch"},m=beginMotion(s);
  for(let i=0;i<600;i++)advance(s,m,.05,false,0);
  assert.equal(m.progress,0);
  m.x=drift(m.round);
  for(let i=0;i<100;i++)advance(s,m,.05,false,0);
  assert.equal(m.progress,1);
});
test("mixing requires a circle, not small repeated movements",()=>{
  const m=beginMotion(stage);
  for(let i=0;i<200;i++)stir(m,20,i%2);
  assert.equal(m.progress,0);
  for(let i=0;i<=36;i++)stir(m,20*Math.cos(i*Math.PI/18),20*Math.sin(i*Math.PI/18));
  assert.equal(m.progress,1);
});
test("assembly slots are reachable and distinct; navigation must reach final goal",()=>{
  for(let total=1;total<=10;total++){
    const slots=Array.from({length:total},(_,i)=>blockSlot(i,total));
    assert.equal(new Set(slots.map(p=>JSON.stringify(p))).size,total);
    assert.ok(slots.every(({x,y})=>x>=10&&x<=90&&y>=10&&y<=65));
  }
  assert.equal(required({...stage,kind:"navigate"}),2);
  assert.equal(required({...stage,kind:"deliver"}),1);
});
test("long campaigns are not truncated to five stages",()=>{
  const stages=Array.from({length:36},(_,i)=>({...stage,instruction:"Участок "+(i+1)}));
  assert.equal(verifyArcade({...plan,stages}).stages.length,36);
  assert.throws(()=>verifyArcade({...plan,stages:[...stages,{...stage,count:0}]}));
});
test("design brief includes active play budget and treats the idea as data",async()=>{
  const {prompt}=await import("./arcade.mjs");
  const input='текст "идеи"\\n';
  const content=prompt(input);
  assert.ok(content.includes("900 секунд"));
  assert.ok(content.endsWith(JSON.stringify(input)));
  assert.doesNotMatch(content,/например|для готовки|для пирамидальных|для пыльцы|1–5 последовательных/i);
});
