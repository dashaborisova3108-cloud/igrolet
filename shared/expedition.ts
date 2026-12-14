export const jobs=['rally','rescue','survey','cargo','slalom'] as const;
export type Job=typeof jobs[number];
export type Leg={title:string;goal:string;floor:string;relic:string;mission:Job;heading:number;distance:number;turn:number};
export type Journey={title:string;hero:'Robot'|'ToyCar';dimension:'3d';style:'illustrated'|'realistic';ending:string;chapters:Leg[]};
export type Marker={x:number;z:number;action:Job};
export type Expedition={design:Journey;id:string;model:string;rooms:Marker[][];minimumMs:number;status:'needs_playtest';kind:'expedition'};
export const maxSpeed=12,radius=7;
export function track(l:Leg){
  let x=0,z=0;
  return Array.from({length:8},(_,i)=>{
    const angle=(l.heading+l.turn*Math.sin(i*1.93))*Math.PI/180;
    x+=Math.sin(angle)*l.distance;z+=Math.cos(angle)*l.distance;
    const action=l.mission;
    return {x,z,action};
  });
}
export function newDrive(l:Leg){
  return {x:0,z:0,yaw:l.heading*Math.PI/180,speed:0,index:0,waiting:false,active:0};
}
export type Drive=ReturnType<typeof newDrive>;
export function advanceDrive(d:Drive,route:Marker[],dt:number,gas:number,steer:number){
  const goal=route[d.index];
  if(!goal||d.waiting||dt<=0)return;
  dt=Math.max(0,Math.min(dt,.08));
  d.yaw+=Math.max(-1,Math.min(1,steer))*dt*1.75;
  d.speed=Math.max(-4,Math.min(maxSpeed,d.speed+(gas?Math.sign(gas)*7:-Math.sign(d.speed)*Math.min(6,Math.abs(d.speed)/dt))*dt))||0;
  const length=d.speed*dt;
  d.x+=Math.sin(d.yaw)*length;d.z+=Math.cos(d.yaw)*length;
  d.active+=Math.abs(length)*1000/maxSpeed;
  const dist=Math.hypot(goal.x-d.x,goal.z-d.z);
  if(dist>(goal.action==='slalom'?3:radius))return;
  if(goal.action==='rally'||goal.action==='slalom')d.index++;
  else{d.speed=0;d.waiting=true}
}
export const terrain=(x:number,z:number)=>Math.sin(x*.021)*2.1+Math.cos(z*.035)*1.5+Math.sin((x+z)*.054)*.74+Math.sin(z*.009)*4;
