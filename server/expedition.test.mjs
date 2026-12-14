import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileTrip,wantsTrip} from './studio/expedition.mjs';
import {reviewDesign} from './studio/review.mjs';
import {newDrive,advanceDrive,jobs} from '../shared/expedition.ts';
const make=()=>({title:'Марс',hero:'Robot',dimension:'3d',style:'realistic',ending:'Путь завершён!',chapters:Array.from({length:12},(_,i)=>({title:'Глава '+i,goal:'Найди цель.',floor:'sand_01',relic:'Robot',mission:jobs[i%5],heading:30,turn:25,distance:280}))});
test('expedition input selects open route and respects explicit 2D',()=>{
 assert.ok(wantsTrip('роботы на Марсе'));assert.ok(!wantsTrip('роботы 2D'));
 const c=compileTrip(make(),'марс');
 const short=make();
 short.chapters=short.chapters.slice(0,6).map(ch=>({...ch,distance:260}));
 const timed=compileTrip(short,'марс');
 assert.ok(timed.minimumMs>=900000&&timed.minimumMs<1080000);
 for(const [k,r] of c.rooms.entries()){
   const d=newDrive(c.design.chapters[k]);
   advanceDrive(d,r,.08,0,0); assert.equal(d.index,0);
   let count=0;
   for(let i=0;i<8000&&d.index<8;i++){
     const target=r[d.index];
     d.yaw=Math.atan2(target.x-d.x,target.z-d.z);
     advanceDrive(d,r,.08,1,0);
     if(d.waiting){
       const n=d.index;
       advanceDrive(d,r,.08,1,0);assert.equal(d.index,n);
       count++;d.index++;d.waiting=false;
     }
   }
   assert.equal(d.index,8);
   assert.equal(count,['rescue','cargo','survey'].includes(r[0].action)?8:0);
 }
});
test('recheck all generated text after replacing a rejected chapter',async()=>{
 const p=make(),old=structuredClone(p);
 let n=0;
 await reviewDesign(p,async f=>{
   assert.equal(f.length,26);
   if(++n===1)throw Object.assign(Error(),{code:'CONTENT_REWRITE',fields:[{path:'studio.6'}]});
 });
 assert.equal(n,2);assert.equal(p.chapters[2].title,'Переход 3');
 p.chapters[2].title=old.chapters[2].title;assert.deepEqual(p,old);
});
test('moderation errors cannot bypass checks',async()=>{
 await assert.rejects(reviewDesign(make(),async()=>{throw Object.assign(Error(),{code:'CONTENT_REWRITE',fields:[{path:'studio.6'}]})}),{code:'STUDIO_REJECTED',stage:'model'});
 await assert.rejects(reviewDesign(make(),async()=>{throw Error('offline')}),/offline/);
});
