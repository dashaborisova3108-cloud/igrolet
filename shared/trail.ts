export type Chapter={title:string;goal:string;hint:string;place:string;terrain:string;time:string;route:string;challenge:'memory'|'rhythm'|'pairs'|'order';item:string};
export type TrailPlan={title:string;hero:string;ending:string;chapters:Chapter[]};
export type TrailGame={id:string;kind:'trail';design:TrailPlan};
export const dt=1/120;
export function random(seed:number){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
export function route(c:Chapter,level:number){
 const seed=Array.from(c.title+c.goal).reduce((a,b)=>Math.imul(31,a)+b.charCodeAt(0),level+1);
 const rand=random(seed);
 const side=8+Math.floor(level/3);
 const tiles=[{x:0,y:0,w:6,gate:0,wall:false}];
 for(let i=1;i<=side*3;i++){
   const prev=tiles[i-1];
   const part=(i-1)%side;
   const wall=part===(c.route==='towers'?1:c.route==='ravine'?4:3)||(c.route==='towers'&&part===5);
   const gate=part===side-1?(i/side):0;
   const gap=wall?0:1+Math.floor(rand()*(level<2?2:3));
   const rise=wall?3+Math.floor(rand()*2):prev.wall?-2:prev.y< -4?1:prev.y>2?-2:Math.floor(rand()*3)-1;
   tiles.push({x:prev.x+prev.w+gap,y:prev.y+rise,w:gate?6:5+Math.floor(rand()*2),gate,wall});
 }
 return tiles;
}
export function player(){return {x:2,y:0,vx:0,vy:0,ground:0,checkpoint:0,climb:false,coyote:0,buffer:0,gate:0,falls:0,done:false}}
export type Runner=ReturnType<typeof player>;
export type World=ReturnType<typeof route>;
export function advance(p:Runner,tiles:World,dir:number,up:boolean,jump:boolean,duck=false){
 const here=tiles[p.checkpoint];
 if(p.done)return 0;
 p.buffer=jump ? .14:Math.max(0,p.buffer-dt);
 p.coyote=p.ground>=0 ? .1:Math.max(0,p.coyote-dt);
 const speed=dir*(duck?2:5.15);
 const accel=(p.ground>=0?49:25)*dt;
 p.vx+=Math.max(-accel,Math.min(accel,speed-p.vx));
 if(p.buffer>0&&p.coyote>0&&!duck){
   p.vy=11.2;p.buffer=p.coyote=0;p.ground=-1;
 }
 const nx=p.x+p.vx*dt;
 const wall=tiles.find(b=>b.wall&&p.x<=b.x-.24&&nx>=b.x-.26&&p.y<b.y&&p.y>=b.y-5);
 p.climb=!!wall&&up;
 if(wall){
   p.vx=0;p.x=wall.x-.25;
   if(p.climb){
     p.ground=-1;p.vy=0;p.y+=3.8*dt;
     if(p.y>=wall.y){p.x=wall.x+.48;p.y=wall.y;p.ground=tiles.indexOf(wall);p.climb=false;p.buffer=0}
     return 0;
   }
 }else p.x=Math.max(.4,nx);
 const start=p.y;
 p.vy=Math.max(-20,p.vy-26*dt);p.y+=p.vy*dt;p.ground=-1;
 for(const [i,b] of tiles.entries()){
   if(p.x<b.x-.12||p.x>b.x+b.w+.12)continue;
   if(start>=b.y&&p.y<=b.y&&p.vy<=0){
     p.y=b.y;p.vy=0;p.ground=i;
     if(i>p.checkpoint)p.checkpoint=i;
     if(b.gate>p.gate&&p.x>=b.x+1.6)return b.gate;
     if(b.gate===3&&p.gate===3&&p.x>=b.x+4.4)p.done=true;
     break;
   }
 }
 // A gate locks the route even if the player jumps over its marker.
 const stop=tiles.find(b=>b.gate===p.gate+1);
 if(stop&&p.x>stop.x+3.5){p.x=stop.x+3.5;p.vx=0}
 if(p.y<here.y-5){
   p.x=here.x+.85;p.y=here.y;p.vx=p.vy=p.buffer=0;p.ground=p.checkpoint;p.falls++;
 }
 return 0;
}
export function verifyTrail(plan:TrailPlan){
 const steps=plan.chapters.map((chapter,level)=>{
   const tiles=route(chapter,level),p=player();
   for(let i=0;i<120*90;i++){
     const here=tiles[p.checkpoint],next=tiles[p.checkpoint+1];
     const jump=!!next&&!next.wall&&p.ground>=0&&p.x>=here.x+here.w-.18;
     const gate=advance(p,tiles,1,true,jump);
     if(gate)p.gate=gate;
     if(p.falls)throw Error('Недоступная платформа '+level+' / '+p.checkpoint);
     if(p.done&&p.gate===3)return i+1;
   }
   throw Error('Нет выхода из главы '+level);
 });
 return {travelSeconds:Math.round(steps.reduce((a,b)=>a+b,0)*dt),challenges:steps.length*3,realTimeVerified:false};
}
