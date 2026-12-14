import {advance,dt,player,route,type TrailPlan} from '../../shared/trail';

type Sprite={image:HTMLImageElement,x:number,y:number,w:number,h:number};
let cached:Promise<Map<string,Sprite>>|undefined;
export function getArt(){
 if(!cached)cached=(async()=>{
   const all=new Map<string,Sprite>();
   await Promise.all(['characters','backgrounds','tiles'].map(async name=>{
     const src='/trail/Spritesheets/spritesheet-'+name+'-double.';
     const image=new Image();image.src=src+'png';
     const [xml]=await Promise.all([fetch(src+'xml').then(r=>r.text()),image.decode()]);
     for(const el of new DOMParser().parseFromString(xml,'text/xml').querySelectorAll('SubTexture')){
       const n=(s:string)=>Number(el.getAttribute(s));
       all.set(el.getAttribute('name')!,{image,x:n('x'),y:n('y'),w:n('width'),h:n('height')});
     }
   }));
   return all;
 })().catch(e=>{cached=undefined;throw e});
 return cached;
}
export function gameScene(canvas:HTMLCanvasElement,art:Map<string,Sprite>,plan:TrailPlan,level:number,
 keys:Set<string>,paused:()=>boolean,onGate:(n:number)=>void,onFinish:()=>void,hint:(s:string)=>void){
 const ctx=canvas.getContext('2d')!,c=plan.chapters[level],tiles=route(c,level),p=player();
 let W=0,H=0,unit=0,camera=0,base=0,t=0,last=0,elapsed=0,id=0,facing=1,walk=0,notice='';
 const resize=new ResizeObserver(()=>{
   W=canvas.clientWidth;H=canvas.clientHeight;
   const dpr=Math.min(2,window.devicePixelRatio||1,Math.sqrt(2300000/Math.max(1,W*H)));
   canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
   unit=Math.min(W/10.8,H/9,Math.max(W/18,H/16));base=0;
 });resize.observe(canvas);
 const picture=(key:string,x:number,y:number,w:number,h=w)=>{
   const a=art.get(key);
   if(a)ctx.drawImage(a.image,a.x,a.y,a.w,a.h,x,y,w,h);
 };
 const palettes={day:['#57baf4','#d6f7ed'],sunset:['#865cca','#ffb776'],dusk:['#17357a','#a393ee'],dawn:['#8499ec','#ffdfab']};
 const [sky,haze]=palettes[c.time as keyof typeof palettes];
 function render(sec:number){
   const top=tiles[Math.max(p.ground,p.checkpoint)].y;
   const dest=H*.63+(p.climb?p.y:top)*unit;
   base=base?base+(dest-base)*(1-Math.exp(-7*sec)):dest;
   camera=Math.max(0,p.x*unit-W*.29);
   const bg=ctx.createLinearGradient(0,0,0,H);
   bg.addColorStop(0,sky);bg.addColorStop(.7,haze);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
   const size=Math.ceil(H*1.18);
   const layer=(asset:string,offset:number,y:number,s:number,alpha:number)=>{
     ctx.globalAlpha=alpha;
     for(let x=-Math.floor(offset)%s;x<W;x+=s)picture(asset,x,y,s,s);
     ctx.globalAlpha=1;
   };
   ctx.globalCompositeOperation='multiply';
   layer('background_fade_'+c.place,camera*.13,H*.82-Math.ceil(size*.86),Math.ceil(size*.86),.33);
   layer('background_color_'+c.place,camera*.28,H-size,size,c.time==='dusk' ? .68 : .93);
   ctx.globalCompositeOperation='screen';
   layer('background_clouds',camera*.08+t*4,-size*.37,size,.65);
   const cx=W*.76,cy=H*.28;
   const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,H*.31);
   glow.addColorStop(0,'#ffec92ce');glow.addColorStop(.21,'#ffd85d7a');glow.addColorStop(1,'#ffdc7100');
   ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
   ctx.globalCompositeOperation='source-over';
   picture('star',cx-H*.065,cy-H*.065,H*.13,H*.13);
   for(let i=0;i<42;i++){
     const x=((i*.618+t*.004)%1)*W,y=(i*.382%1)*H+Math.sin(i+t)*7;
     ctx.fillStyle='rgba(255,251,198,'+(.46+.36*Math.sin(t+i))+')';
     ctx.beginPath();ctx.arc(x,y,1+i%3*.55,0,Math.PI*2);ctx.fill();
   }
   const item=(name:string,x:number,y:number,k=1)=>picture(name,x-k*unit/2,y-k*unit,k*unit);
   for(const [i,b] of tiles.entries()){
     const left=Math.round(b.x*unit-camera),y=Math.round(base-b.y*unit);
     if(left>W+unit||left+b.w*unit<-unit)continue;
     const ground='terrain_'+c.terrain+'_block_';
     for(let j=0;j<b.w;j++){
       const side=j===0?'left':j===b.w-1?'right':'';
       const x=Math.round((b.x+j)*unit-camera);
       const width=Math.round((b.x+j+1)*unit-camera)-x;
       for(let r=0;y+r*unit<H;r++){
         const tile=r===0?'top'+(side?'_'+side:''):side||'center';
         picture(ground+tile,x,y+Math.round(r*unit),width+.5,Math.ceil(unit)+.5);
       }
     }
     if(b.wall){
       for(let a=0;a<b.y-tiles[i-1].y;a++)item(a?'ladder_middle':'ladder_top',left-.26*unit,y+(a+1)*unit);
     }
     if(!b.gate&&tiles[i+1]&&!tiles[i+1].wall){
       ctx.globalAlpha=.78;
       item('sign_right',left+unit*(b.w-.43),y,.63);
       ctx.globalAlpha=1;
     }
     if(b.gate){
       const x=left+2.25*unit;
       if(b.gate>p.gate){
         ctx.save();ctx.shadowColor='#ffe163';ctx.shadowBlur=22;
         item(c.item,x,y-unit*(.66+.11*Math.sin(t*3)),1.12);ctx.restore();
       }else item('flag_green_'+(t%1<.5?'a':'b'),x,y);
       if(b.gate===3)item('flag_yellow_'+(t%1<.5?'a':'b'),left+4.8*unit,y,1.35);
     }else{
       item(i===0?'bush':c.place==='desert'?'cactus':c.place==='mushrooms'?'mushroom_red':i%2?'grass':'bush',left+unit*.83,y,i===0?1:.75);
       item(i%2?'rock':'grass_purple',left+unit*(b.w-1.6),y,.46);
     }
   }
   const x=p.x*unit-camera,y=base-p.y*unit;
   if(p.ground>=0){
     ctx.fillStyle='#19253c45';ctx.beginPath();ctx.ellipse(x,y,unit*.54,unit*.095,0,0,Math.PI*2);ctx.fill();
   }
   const stride=Math.floor(walk*2)%2?'a':'b';
   const pose=p.climb?'climb_'+stride:p.ground<0?'jump':keys.has('down')?'duck':Math.abs(p.vx)>.12?'walk_'+stride:'idle';
   ctx.save();ctx.translate(x,y);ctx.scale(facing,1);
   const h=unit*(1.9+(pose==='idle' ? .023*Math.sin(3*t):0));
   picture('character_'+plan.hero+'_'+pose,-.95*unit,-h,1.9*unit,h);ctx.restore();
   const next=tiles[p.checkpoint+1];
   const tip=/стен|склон|башн|уступ/i.test(c.hint)?'Удерживай направление и прыгай у края':c.hint;
   const message=p.gate===3?'Доберись до золотого флага':next?.wall?'У стены держи ↑, чтобы карабкаться':p.falls&&p.x<tiles[p.checkpoint].x+1.6?'Разбегись и прыгни у края':level===0&&!p.checkpoint?'Иди вправо · прыгай у края':tip;
   if(message!==notice){notice=message;hint(message)}
 }
 function tick(now:number){
   const sec=last?Math.min(.075,(now-last)/1000):0;last=now;
   if(W&&H&&!paused()&&!document.hidden){
     elapsed+=sec;t+=sec;
     while(elapsed>=dt){
       elapsed-=dt;
       const dir=Number(keys.has('right'))-Number(keys.has('left'));
       if(dir)facing=dir;
       const gate=advance(p,tiles,dir,keys.has('up'),keys.delete('jump'),keys.has('down'));
       walk+=dt*(p.climb?4:Math.abs(p.vx));
       if(gate){onGate(gate);break}
       if(p.done){onFinish();return}
     }
     render(sec);
   }
   id=requestAnimationFrame(tick);
 }
 id=requestAnimationFrame(tick);
 return {solve(n:number){p.gate=n},stop(){cancelAnimationFrame(id);resize.disconnect()}};
}
