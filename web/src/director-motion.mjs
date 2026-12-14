// Positional matches instead of array slots: procedural scenes often recenter a window of tiles.
export const MAX_LINK_DISTANCE=.90;
const bucket=(x,y,z)=>Math.floor(x)+'/'+Math.floor(y)+'/'+Math.floor(z);
const key=o=>o[0]+'|'+o[7].toLowerCase();
export function linkFrameObjects(now,previous){
 if(now===previous)return now.objects;
 const bins=new Map(),claimed=new Set(),counts=new Map(),oldGroups=new Map();
 for(const o of now.objects)counts.set(key(o),(counts.get(key(o))??0)+1);
 for(const o of previous.objects){const k=key(o),a=oldGroups.get(k)??[];a.push(o);oldGroups.set(k,a);}

 for(const old of previous.objects){
  const k=key(old)+'|'+bucket(old[1],old[2],old[3]);
  const b=bins.get(k); if(b)b.push(old);else bins.set(k,[old]);
 }
 // Match exact/static objects first to keep a moving subject from stealing their slot.
 const out=new Array(now.objects.length),pending=[];
 for(let i=0;i<now.objects.length;i++){
  const o=now.objects[i],k=key(o)+'|'+bucket(o[1],o[2],o[3]);
  const m=bins.get(k)?.find(b=>!claimed.has(b)&&Math.hypot(o[1]-b[1],o[2]-b[2],o[3]-b[3])<.025);
  if(m){out[i]=m;claimed.add(m)}else pending.push(i);
 }
 for(const i of pending){
  const o=now.objects[i],k=key(o)+'|';
  let best=MAX_LINK_DISTANCE**2, match=null;
  const unique=oldGroups.get(key(o));
  if(counts.get(key(o))===1&&unique?.length===1&&!claimed.has(unique[0])&&Math.hypot(o[1]-unique[0][1],o[2]-unique[0][2],o[3]-unique[0][3])<=2.1){
   out[i]=unique[0];claimed.add(unique[0]);continue;
  }
  for(let x=Math.floor(o[1]-.90);x<=Math.floor(o[1]+.90);x++)
   for(let y=Math.floor(o[2]-.90);y<=Math.floor(o[2]+.90);y++)
    for(let z=Math.floor(o[3]-.90);z<=Math.floor(o[3]+.90);z++)
     for(const b of bins.get(k+x+'/'+y+'/'+z)??[]){
       if(claimed.has(b))continue;
       const d=(o[1]-b[1])**2+(o[2]-b[2])**2+(o[3]-b[3])**2;
       if(d<best){best=d;match=b}
     }
  if(match){out[i]=match;claimed.add(match)}
 }
 return out;
}
export function turnBetween(a,b,t){
 const delta=Math.atan2(Math.sin(b-a),Math.cos(b-a));
 return a+delta*Math.min(1,t*1.35);
}

// Elevate only the view, not the simulation. Test the line to the focus objects
// at torso height. Floors and the immediate focal group don't count as blockers.
export function cameraClearance(frame,hero,priority){
 if(!hero)return 0;
 const heroObj=frame.objects.find(o=>o[0]===hero);
 const targets=[...(heroObj?[heroObj]:[]),...frame.objects.filter(o=>priority.has(o[0])).slice(0,2)];
 if(!targets.length)return 0;
 const e=frame.eye, d=Math.hypot(e[0]-frame.look[0],e[1]-frame.look[1],e[2]-frame.look[2]);
 if(!Number.isFinite(d)||d<.3)return 0;
 const cap=Math.min(3.2,d*.23);
 for(const gain of [0,cap*.40,cap*.70,cap]){
   const blocked=targets.some(o=>{
    const dx=o[1]-e[0],dz=o[3]-e[2],len=dx*dx+dz*dz;
    if(len<.2)return false;
    return frame.objects.some(p=>{
     if(p===o||p[0]===hero||priority.has(p[0])||p[5]<o[5]*.50)return false;
     const t=((p[1]-e[0])*dx+(p[3]-e[2])*dz)/len;
     if(t<=.12||t>=.81)return false;
     const x=e[0]+t*dx,y=(e[1]+gain)*(1-t)+(o[2]+o[5]*.24)*t,z=e[2]+t*dz;
     return Math.abs(x-p[1])<p[4]*.42&&Math.abs(z-p[3])<p[6]*.42&&Math.abs(y-p[2])<p[5]*.48;
    });
   });
   if(!blocked)return gain;
 }
 return cap;
}
