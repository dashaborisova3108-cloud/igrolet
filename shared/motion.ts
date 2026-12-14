import type { Mission } from "./arcade.ts";

export const drift = (n:number) => [23,73,46,16,83,60,35][n%7]!;
export const lane = (n:number) => [66,42,84,66,42][n%5]!;
export function blockSlot(n:number,total:number) {
  let width=1;
  while(width*(width+1)/2<total)width++;
  let row=0;
  while(width>1 && n>=width){n-=width;row++;width--;}
  return {x:50+(n-(width-1)/2)*16,y:58-row*13};
}
export const required = (s:Mission) => s.kind==="deliver" ? s.items.length : s.kind==="navigate" ? s.items.length+1 : s.count;
export function beginMotion(s:Mission) {
  return {x:s.kind==="navigate"?15:50,y:66,progress:0,t:0,round:0,hit:0,lastCatchX:50,turn:0,angle:NaN};
}
export type Motion = ReturnType<typeof beginMotion>;
export function advance(s:Mission,m:Motion,dt:number,gas:boolean,axis:number) {
  if (m.progress>=required(s)) return;
  dt=Math.min(.05,Math.max(0,dt));
  m.hit=Math.max(0,m.hit-dt);
  if(s.kind==="drive"){
    m.y=Math.max(40,Math.min(85,m.y+axis*dt*62));
    if (!gas || m.hit>0) return;
    m.t+=dt/1.45;
    if(m.t>=.74 && m.t<.91 && Math.abs(m.y-lane(m.round))<12){
      m.hit=.5;m.t=0;
    } else if(m.t>=1){m.t=0;m.progress++;m.round++;}
  }
  if(s.kind==="catch"){
    m.x=Math.max(6,Math.min(94,m.x+axis*dt*74));
    m.t+=dt/2.1;
    if (m.t>=.77 && m.t<=.95 && Math.abs(m.x-m.lastCatchX)>3 && Math.abs(m.x-drift(m.round))<12){
      m.lastCatchX=m.x;m.progress++;m.t=0;m.round++;
    } else if (m.t>=1){m.t=0;m.round++;}
  }
}
export function stir(m:Motion,x:number,y:number) {
  if(Math.hypot(x,y)<6){m.angle=NaN;return;}
  const a=Math.atan2(y,x);
  if(Number.isFinite(m.angle)){
    const d=Math.atan2(Math.sin(a-m.angle),Math.cos(a-m.angle));
    if(Math.abs(d)<1.4)m.turn+=d;
    if(Math.abs(m.turn)>=Math.PI*2-.08){m.progress++;m.turn=0;}
  }
  m.angle=a;
}
