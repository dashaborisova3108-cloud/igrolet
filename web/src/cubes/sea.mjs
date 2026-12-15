import { reefLayout } from "./levels.mjs";

export function sea(api, seed) {
 const presets = [
  {name:'Тихая заводь', stones:[[410,130,375]], tip:'Подплыви к камню и сдвинь его в кольцо.'},
  {name:'Коралловый ручей', stones:[[275,111,374,235],[577,462,295,165]], tip:'У каждого камня теперь два кольца. Проследи за пузырьками: неверный путь уходит вверх.'},
  {name:'Пещера пузырей', stones:[[225,106,362,202],[475,458,263,365],[664,142,325,200]], tip:'Течение тянет вправо. Найди три верных поворота и меняй неудачные направления.'},
  {name:'Риф с обратным течением', stones:[[185,447,355,204],[341,82,250,389],[540,444,350,195],[692,90,241,396]], tip:'В нижней части рифа течение идёт назад. Розовые пузырьки показывают, где поток теряется.'},
  {name:'Сад за водоворотом', stones:[[166,101,352,201],[328,465,236,362],[495,105,347,197],[670,464,268,395]], tip:'Обплыви большой водоворот сбоку. Восстанови весь маршрут воды до цветка.'}
 ];
 const levels = presets.map((layout,index)=>reefLayout(seed,index,layout));
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 let level=0, stones, diver, aim, time=0, sand, bloom, hold, done, plants=[], bubbles=[];
 const started = () => {
  const d=levels[level];
  stones=d.stones.map(([x,y,dest,wrong])=>({x,y,dest,wrong,selected:undefined,moving:false}));
  diver={x:116,y:264};aim=null;sand=1;bloom=0;hold=0;
  api.stage(level+1, levels.length);api.message(d.name+'. '+d.tip);
 };
 const use=(s, socket) => {
  if(s.moving||s.selected===socket) return;
  s.moving=true;s.selected=socket;aim=null;
  api.message('Осьминожек толкает камень. Следи за пузырьками!');
 };
 started();
 for(let i=0;i<32;i++) plants.push([i*31,Math.sin(i*12)*12+36,Math.cos(i*7)]);
 for(let i=0;i<35;i++) bubbles.push([i*177%900,i*111%540,2+i%4]);
 function pointer(x,y) {
  if(done||hold) return;
  for(const s of stones){
   let socket=[s.dest,s.wrong].find(v=>v!==undefined&&Math.hypot(x-s.x,y-v)<32);
   if(socket===undefined&&near(s,{x,y})<27)socket=s.selected===s.dest?s.wrong:s.dest;
   if(socket===undefined||s.selected===socket||s.moving)continue;
   if(near(diver,s)<64)use(s,socket);
   else aim={x:s.x-38,y:s.y,s,socket};
   return;
  }
  aim={x:clamp(x,25,875),y:clamp(y,42,495)};
 }
 function key(key) {
  if(done||hold) return;
  if([' ','Space','Spacebar','Enter','KeyE','e','у'].includes(key)){
   const s=stones.find(s=>!s.moving&&near(diver,s)<64);
   if(s){const first=s.wrong!==undefined&&Math.abs(diver.y-s.wrong)<Math.abs(diver.y-s.dest)?s.wrong:s.dest;use(s,s.selected===undefined?first:s.selected===s.dest?(s.wrong??s.dest):s.dest);}
   else api.message('Подплыви к камню поближе и нажми пробел.');
  }
 }
 function update(dt){
  time+=dt;if(done)return;
  if(hold){hold+=dt;if(hold>1.5){if(level===levels.length-1){done=true;api.finish('Все пять цветков на рифе раскрылись!');}else{level++;started();}}return;}
  const keys=api.keys;
  const on=(...a)=>a.some(k=>keys.has(k));
  let dx=Number(on('ArrowRight','d','D','KeyD','в'))-Number(on('ArrowLeft','a','A','KeyA','ф')),dy=Number(on('ArrowDown','s','S','KeyS','ы'))-Number(on('ArrowUp','w','W','KeyW','ц'));
  if(dx||dy) aim=null;
  if(aim){
   if(aim.s && near(diver,aim.s)<62) use(aim.s,aim.socket);
   else if(near(diver,aim)<4) aim=null;
   else{dx=aim.x-diver.x;dy=aim.y-diver.y;}
  }
  if(dx||dy){const m=Math.hypot(dx,dy);diver.x=clamp(diver.x+175*dt*dx/m,24,876);diver.y=clamp(diver.y+175*dt*dy/m,42,495);}
  if(level>=2&&!aim&&diver.y>170&&diver.y<430){
   const drift=level===3&&diver.y>325?-43:level===4?51:31;
   diver.x=clamp(diver.x+drift*dt,24,876);
  }
  if(level===4){
   const dx0=diver.x-573,dy0=diver.y-178,d=Math.hypot(dx0,dy0);
   if(d<70&&d>1){
    diver.x+=(-dy0/d*62+dx0/d*28)*dt;
    diver.y+=(dx0/d*62+dy0/d*28)*dt;
   }
  }
  const aligned=s=>s.selected===s.dest&&!s.moving;
  for(const s of stones) if(s.moving){
   if(Math.abs(s.y-s.selected)<130*dt){s.y=s.selected;s.moving=false;
    api.message(stones.every(aligned)?'Поток дошёл! Он смывает песок с бутона.':aligned(s)?'Камень на месте. Проверь следующий участок.':'Путь изменился. Если видишь розовые пузырьки, переставь камень.');
   }else s.y+=Math.sign(s.selected-s.y)*130*dt;
  }
  if(stones.every(aligned)){   if(sand>0){sand=Math.max(0,sand-dt/2.1);if(sand===0) api.message('Бутон чистый. Течение помогает ему раскрыться.');}
   else {bloom=Math.min(1,bloom+dt/2.1);if(bloom===1){hold=0.01;api.message('Цветок раскрылся!');}}
  }
 }
 const ell=(c,x,y,w,h,col)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();};
 function ripple(c,x1,y1,x2,y2,active){
  c.strokeStyle=active?'rgba(147,243,240,.56)':'rgba(147,243,240,.23)';
  c.lineWidth=active?2.3:1.6;c.setLineDash(active?[]:[7,7]);
  for(let i=-1;i<=1;i++){c.beginPath();c.moveTo(x1,y1+i*8);c.quadraticCurveTo((x1+x2)/2,y1+i*8,x2,y2+i*8);c.stroke();}
  c.setLineDash([]);
  if(active)for(let i=0;i<5;i++){
   let f=(time*.65+i*.21)%1;ell(c,x1+(x2-x1)*f,y1+(y2-y1)*f*f,2.4+i%2,2.4+i%2,'#acfff7');
  }
 }
 function draw(c){
  let g=c.createLinearGradient(0,0,0,540);g.addColorStop(0,'#1cb8bc');g.addColorStop(.4,'#146e91');g.addColorStop(1,'#153e62');c.fillStyle=g;c.fillRect(0,0,900,540);
  for(let i=0;i<7;i++){
   let v=i*145+Math.sin(time+i)*13;
   c.fillStyle='rgba(173,255,225,.065)';c.beginPath();c.moveTo(v,0);c.lineTo(v+45,0);c.lineTo(v+180,445);c.lineTo(v+90,440);c.fill();
  }
  for(const [x,y,r] of bubbles)ell(c,(x+Math.sin(time+y)*9+900)%900,(y-time*(8+r*2)%540+540)%540,r,r,'rgba(200,254,248,.26)');
  c.fillStyle='#377e77';c.beginPath();c.moveTo(0,430);c.quadraticCurveTo(150,478,374,452);c.quadraticCurveTo(626,433,900,454);c.lineTo(900,540);c.lineTo(0,540);c.fill();
  c.fillStyle='#b88f66';c.beginPath();c.moveTo(0,470);c.quadraticCurveTo(222,525,410,487);c.quadraticCurveTo(667,465,900,484);c.lineTo(900,540);c.lineTo(0,540);c.fill();
  for(const [x,h,b] of plants){c.strokeStyle=b>0?'#62b39e':'#4f8e93';c.lineWidth=3;c.beginPath();c.moveTo(x,515);c.quadraticCurveTo(x+b*10,490,x+Math.sin(time*1.6+x)*7,515-h);c.stroke();}
  let px=53,py=379,active=true;
  ell(c,47,379,28,21,'#2c5773');ell(c,58,379,14,13,'#6be8d9');
  for(const s of stones){
   ripple(c,px,py,s.x,s.selected??s.dest,active);
   if(active&&s.selected===s.wrong&&!s.moving&&s.wrong!==undefined){
    const y=s.wrong,x=s.x;
    c.strokeStyle='#ffb7cf';c.setLineDash([6,7]);c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+52,y,x+71,y-59);c.stroke();c.setLineDash([]);
    for(let i=0;i<5;i++){const f=(time*.7+i*.22)%1;ell(c,x+71*f,y-59*f*f,3,3,'#ffb7cf');}
   }
   px=s.x;py=s.dest;active=active&&s.selected===s.dest&&!s.moving;
  }
  ripple(c,px,py,798,337,active);
  if(level>=2)for(let y of [195,412])for(let x=80;x<875;x+=97){
   const d=level===3&&y===412?-1:1;
   c.strokeStyle='rgba(180,245,249,.42)';c.beginPath();c.moveTo(x-13*d,y);c.lineTo(x+10*d,y);c.lineTo(x+4*d,y-5);c.moveTo(x+10*d,y);c.lineTo(x+4*d,y+5);c.stroke();
  }
  if(level===4)for(let k=0;k<4;k++){
   c.strokeStyle='rgba(171,247,247,.51)';c.lineWidth=2;c.beginPath();c.arc(573,178,15+k*15,time*2+k*.5,time*2+k*.5+4.4);c.stroke();
  }
  const fx=798,fy=343;
  c.strokeStyle='#7edca2';c.lineWidth=7;c.beginPath();c.moveTo(fx,490);c.quadraticCurveTo(fx-22,438,fx,fy);c.stroke();
  c.fillStyle='#79c38d';c.beginPath();c.moveTo(fx-5,436);c.quadraticCurveTo(fx-42,420,fx-40,406);c.quadraticCurveTo(fx-19,402,fx-5,436);c.fill();
  for(let i=0;i<6;i++){c.save();c.translate(fx,fy);c.rotate(i*Math.PI/3);ell(c,0,-12-bloom*19,13+bloom*6,20+bloom*8,i%2?'#f68ab7':'#ffc0d6');c.restore();}
  ell(c,fx,fy,10,10,'#ffe47c');
  if(sand>0){ell(c,fx,fy+17,51*sand,32*sand,'#ba9b69');for(let i=0;i<9;i++)ell(c,fx+Math.sin(i*25)*39*sand,fy+15+Math.cos(i*9)*19*sand,2,2,'#e3bf8a');}
  for(const s of stones){
   for(const y of [s.dest,s.wrong].filter(v=>v!==undefined)){
    c.strokeStyle=s.selected===y?'#c5ffcf':'#fbe5a0';c.lineWidth=2;c.setLineDash(s.selected===y?[]:[5,5]);c.beginPath();c.arc(s.x,y,28,0,Math.PI*2);c.stroke();c.setLineDash([]);
    if(s.selected!==y){c.strokeStyle='rgba(225,252,238,.5)';c.beginPath();c.moveTo(s.x,s.y);c.lineTo(s.x,y);c.stroke();}
   }
   ell(c,s.x,s.y+5,23,20,'#234666');ell(c,s.x,s.y,23,19,s.selected!==undefined?'#607c83':'#687894');ell(c,s.x-7,s.y-7,10,5,'#9dacba');
  }
  const {x,y}=diver;
  c.strokeStyle='#ed8153';c.lineWidth=6;c.lineCap='round';
  for(let i=0;i<8;i++){let q=i-3.5;c.beginPath();c.moveTo(x+q*4,y+11);c.quadraticCurveTo(x+q*8,y+32,x+q*7+Math.sin(time*8+i)*5,y+22);c.stroke();}
  ell(c,x,y,23,22,'#ff9b64');ell(c,x-7,y-9,11,8,'#ffbd87');
  for(const d of [-7,7]){ell(c,x+d,y+2,4,5,'#fff7e6');ell(c,x+d+1,y+3,2,3,'#2a4057');}
  c.fillStyle='#ecfff5';c.font='bold 17px sans-serif';c.fillText(levels[level].name,26,34);
  c.textAlign='right';c.fillText('Цветок: '+Math.round(bloom*100)+'%',874,34);c.textAlign='left';
 }
 return {update,draw,pointer,key,help:()=> 'Коснись кольца, чтобы сдвинуть в него камень. Розовые пузырьки значат тупик. На клавиатуре: стрелки и пробел у камня.'};
}
