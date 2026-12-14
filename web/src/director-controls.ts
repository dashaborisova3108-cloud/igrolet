export type Control = 'ArrowUp'|'ArrowDown'|'ArrowLeft'|'ArrowRight'|'Space';
export type DirectorInput = {x:-1|0|1;y:-1|0|1;a:boolean};
const keys: Record<string,Control> = {
 ArrowUp:'ArrowUp',ArrowDown:'ArrowDown',ArrowLeft:'ArrowLeft',ArrowRight:'ArrowRight',
 KeyW:'ArrowUp',KeyS:'ArrowDown',KeyA:'ArrowLeft',KeyD:'ArrowRight',Space:'Space',
};
export const keyboardControl=(code:string):Control|undefined=>keys[code];

export function stickInput(x:number,y:number,cardinal=false){
 const scale=1/Math.max(1,Math.hypot(x,y));
 const dx=x*scale,dy=y*scale;
 const horizontal=Math.abs(dx)>.34,vertical=Math.abs(dy)>.34;
 const controls:Control[]=[];
 if(horizontal&&(!cardinal||!vertical||Math.abs(dx)>=Math.abs(dy)))controls.push(dx>0?'ArrowRight':'ArrowLeft');
 if(vertical&&(!cardinal||!horizontal||Math.abs(dy)>Math.abs(dx)))controls.push(dy>0?'ArrowDown':'ArrowUp');
 return {controls,x:dx,y:dy};
}
const sign=(n:number)=>Math.sign(n) as -1|0|1;
export class DirectorControls {
 private held=new Map<string,Set<Control>>();
 private pending=new Map<Control,number>();
 private serial=0;
 private latest=new Map<Control,number>();

 set(source:string,controls:Control[]){
   const previous=this.held.get(source), next=new Set(controls);
   for(const c of next)if(!previous?.has(c)){this.latest.set(c,++this.serial);this.pending.set(c,this.serial)}
   // Steering through a different sector overrides earlier unconsumed direction
   // inputs from this source, but lifting the stick preserves a short tap.
   if(source==='stick'&&next.size)for(const c of previous??[])if(!next.has(c)&&![...this.held].some(([k,set])=>k!==source&&set.has(c)))this.pending.delete(c);
   if(next.size)this.held.set(source,next);else this.held.delete(source);
 }
 clear(){this.held.clear();this.pending.clear();this.latest.clear();this.serial=0}
 private read(cardinal:boolean,includeTaps:boolean):DirectorInput {
   const seen=new Set<Control>();
   for(const held of this.held.values())for(const k of held)seen.add(k);
   // A released tap is only needed on an axis not currently being steered.
   // In particular, pressing left after a brief right press never cancels itself out.
   if(includeTaps)for(const group of [['ArrowLeft','ArrowRight'],['ArrowDown','ArrowUp'],['Space']] as Control[][]){
     if(group.some(k=>seen.has(k)))continue;
     const c=group.filter(k=>this.pending.has(k)).sort((a,b)=>(this.pending.get(b)??0)-(this.pending.get(a)??0))[0];
     if(c)seen.add(c);
   }
   const x=sign(Number(seen.has('ArrowRight'))-Number(seen.has('ArrowLeft')));
   const y=sign(Number(seen.has('ArrowUp'))-Number(seen.has('ArrowDown')));
   const horizontal=(this.latest.get(x>0?'ArrowRight':'ArrowLeft')??0);
   const vertical=(this.latest.get(y>0?'ArrowUp':'ArrowDown')??0);
   return {x:cardinal&&x&&y&&vertical>horizontal?0:x,y:cardinal&&x&&y&&horizontal>=vertical?0:y,a:seen.has('Space')};
 }
 hasHeldMotion(){const u=this.read(false,false);return !!(u.x||u.y)}
 hasInput(){const u=this.read(false,true);return !!(u.x||u.y||u.a)}
 take(cardinal=false){const u=this.read(cardinal,true);this.pending.clear();return u}
}

// Generated games are authored and verified at exactly 10 simulation steps per
// second. A single idle-to-input edge can spend the upcoming tick early, but
// never creates an extra tick, and a stalled/tab-throttled frame never bursts.
export const DIRECTOR_STEP_MS=100;
export const DIRECTOR_EARLY_MS=45;
export class DirectorClock {
 private due:number|null=null;
 reset(){this.due=null}
 tick(now:number,wakeFromIdle=false){
   if(this.due===null)this.due=now;
   if(now<this.due-(wakeFromIdle?DIRECTOR_EARLY_MS:0))return false;
   this.due=now>this.due+30?now+DIRECTOR_STEP_MS:this.due+DIRECTOR_STEP_MS;
   return true;
 }
}
