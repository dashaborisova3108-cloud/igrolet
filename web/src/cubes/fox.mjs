import { riverLayout } from "./levels.mjs";

export function fox(api, seed) {
  const layouts = [
    {rows:[151,232,313,394], widths:[210,193,201,220], rate:.69, band:211, range:132, name:"Лесной ручей"},
    {rows:[125,196,267,338,409], widths:[163,192,158,179,164], rate:.86, band:247, range:120, name:"Каменистый перекат"},
    {rows:[115,179,243,307,371,435], widths:[147,171,139,166,141,163], rate:1.04, band:276, range:112, name:"Два быстрых течения"},
    {rows:[108,164,220,276,332,388,444], widths:[133,151,133,158,137,156,135], rate:1.19, band:291, range:106, name:"Дупло с ключом"}
  ];
  let keyX=450,chestX=450;
  let stage=0,time=0,logs=[],rows=[],player,jump=null,returning=false,won=false,notice=null,seeking=false;
  const near=(a,b)=>Math.abs(a-b);
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const top=67,bottom=484,DURATION=.25;
  const round=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r)};
  const ellipse=(g,x,y,rx,ry,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill()};
  const label=(g,s,x,y,c="#fff",size=21)=>{g.fillStyle=c;g.font="bold "+size+"px system-ui";g.textAlign="center";g.fillText(s,x,y)};
  function start(y=bottom,x=450){player={x,y,log:null,offset:0};jump=null}
  function level(){
    time=0;rows=[top,...layouts[stage].rows,bottom];
    ({logs,keyX,chestX}=riverLayout(seed,stage,layouts[stage]));
    start();
    api.stage(stage+1,layouts.length);api.message(stage===3?"Переправься, забери ключ и вернись к сундуку.":"Перепрыгни через реку и доберись до верхнего берега.");
  }
  function lx(l,t=time){
    const phi=t*l.rate+l.phase;
    const wave=l.curve===0?Math.sin(phi):l.curve===1?(2/Math.PI)*Math.asin(Math.sin(phi)):.85*Math.sin(phi)+.15*Math.sin(phi*3);
    return l.center+l.band*wave*l.side;
  }
  const rowIndex=y=>rows.indexOf(y);
  function landing(y,x=player.x){
    if(near(rowIndex(y),rowIndex(player.y))!==1)return null;
    const r=layouts[stage].range, dy=y-player.y;
    const reach=Math.sqrt(Math.max(0,r*r-dy*dy));
    const l=logs.find(v=>v.y===y);
    if(!l)return {x:clamp(x,Math.max(28,player.x-reach),Math.min(872,player.x+reach)),y};
    const c=lx(l),future=lx(l,time+DURATION), half=l.w/2-13;
    // The very same spot on the log must be in reach at takeoff and at landing.
    const lo=Math.max(-half,player.x-reach-c,player.x-reach-future);
    const hi=Math.min(half,player.x+reach-c,player.x+reach-future);
    return lo<=hi ? {x:future+clamp(x-c,lo,hi),y,log:l,offset:clamp(x-c,lo,hi)} : null;
  }
  function land(){
    player={x:jump.x,y:jump.y,log:jump.log??null,offset:jump.offset??0};
    if(player.log)player.x=lx(player.log)+player.offset;
    jump=null;
    if(!returning&&player.y===top){
      if(stage<layouts.length-1){stage++;level();}
      else if(near(player.x,keyX)<48){returning=true;seeking=false;api.message("Ключ найден! Возвращайся через реку к сундуку.");}
      else {seeking=true;api.message("Подойди к ключу на верхнем берегу.");}
    }else if(returning&&player.y===bottom){
      if(near(player.x,chestX)<48){won=true;api.finish("Ключ подошёл. Сундук открыт!");}
      else api.message("Подойди к сундуку на нижнем берегу.");
    }
  }
  function hop(target){
    if(jump||won||!target)return;
    jump={...target,sx:player.x,sy:player.y,t:0,d:DURATION};
    player.log=null;notice=null;
  }
  function blocked(){
    notice={x:player.x,y:player.y,t:.58};api.message("Далековато. Подожди, пока бревно подсветится.");
  }
  function step(x){
    if(jump||won)return;
    const shift=clamp(x-player.x,-64,64);
    if(player.log){
      player.offset=clamp(player.offset+shift,-player.log.w/2+13,player.log.w/2-13);
      player.x=lx(player.log)+player.offset;
    }else{
      player.x=clamp(player.x+shift,28,872);
      if(seeking&&player.y===top&&near(player.x,keyX)<48){returning=true;seeking=false;api.message("Ключ найден! Возвращайся через реку к сундуку.");}
      if(returning&&player.y===bottom&&near(player.x,chestX)<48){won=true;api.finish("Ключ подошёл. Сундук открыт!");}
    }
  }
  function pointer(x,y){
    if(won||jump)return;
    const idx=rowIndex(player.y), nearest=rows.reduce((s,v)=>near(v,y)<near(s,y)?v:s,rows[0]);
    if(nearest===player.y){step(x);return;}
    if(near(rowIndex(nearest),idx)!==1){api.message("Прыгать можно только в соседнее течение.");return;}
    const target=logs.find(l=>l.y===nearest);
    if(target&&near(lx(target),x)>target.w/2+20){api.message("Нажми на бревно, когда оно подсветится.");return;}
    const aim=landing(nearest,x);
    if(aim)hop(aim);else blocked();
  }
  function key(k){
    if(jump||won)return;
    if(k==="ArrowUp"||k==="ArrowDown"){
      const y=rows[rowIndex(player.y)+(k==="ArrowUp"?-1:1)];
      if(y!==undefined){const aim=landing(y);if(aim)hop(aim);else blocked();}
    }
    if(k==="ArrowLeft"||k==="ArrowRight")step(player.x+(k==="ArrowLeft"?-48:48));
  }
  function update(dt){
    if(won)return; time+=dt;
    if(notice){notice.t-=dt;if(notice.t<0)notice=null;}
    if(jump){jump.t+=dt;if(jump.t>=jump.d)land();}
    else if(player.log)player.x=lx(player.log)+player.offset;
  }
  function fox(g,x,y,h){
    ellipse(g,x+3,y+11,23,13,"#12312855");
    g.save();g.translate(x,y-h);
    g.save();g.rotate(-.63);ellipse(g,-19,10,14,25,"#b64f1b");ellipse(g,-19,24,10,9,"#fff0c8");g.restore();
    ellipse(g,-9,10,8,7,"#813e27");ellipse(g,9,10,8,7,"#813e27");
    ellipse(g,0,5,16,19,"#e77b26");
    for(let d of [-1,1]){g.beginPath();g.moveTo(d*6,-15);g.lineTo(d*17,-31);g.lineTo(d*22,-9);g.closePath();g.fillStyle="#d96b21";g.fill();g.beginPath();g.moveTo(d*10,-14);g.lineTo(d*16,-24);g.lineTo(d*19,-11);g.fillStyle="#f8b679";g.fill();}
    ellipse(g,0,-8,22,17,"#f69a35");ellipse(g,-9,-3,10,7,"#fff1c8");ellipse(g,9,-3,10,7,"#fff1c8");
    ellipse(g,-8,-10,2.4,3.3,"#26322c");ellipse(g,8,-10,2.4,3.3,"#26322c");ellipse(g,0,-1,4,3,"#35271f");g.restore();
  }
  function draw(g){
    let w=g.createLinearGradient(0,0,900,520);w.addColorStop(0,"#166f8b");w.addColorStop(.55,"#219da9");w.addColorStop(1,"#135d79");g.fillStyle=w;g.fillRect(0,0,900,540);
    for(const l of logs){
      const trend=Math.sign(lx(l,time+.04)-lx(l))||1;
      g.strokeStyle="#b1ffed32";g.lineWidth=1.5;g.setLineDash([6,14]);
      g.beginPath();g.moveTo(20,l.y+24);g.lineTo(880,l.y+24);g.stroke();g.setLineDash([]);
      for(let i=0;i<9;i++){
        const d=(i*107+(l.i+1)*42+trend*time*(13+l.rate*19))%963;
        const x=(d+963)%963-30, y=l.y+(i%2?25:-24);
        g.strokeStyle="#9af1ed7d";g.lineWidth=2;g.beginPath();g.moveTo(x-trend*15,y);g.lineTo(x,y);g.lineTo(x-trend*5,y-3);g.stroke();
      }
    }
    for(const north of [true,false]){
      const yy=north?0:449,h=north?92:91;let gr=g.createLinearGradient(0,yy,0,yy+h);
      gr.addColorStop(0,north?"#244938":"#548b4b");gr.addColorStop(1,north?"#6a9752":"#274938");
      g.fillStyle=gr;g.beginPath();g.moveTo(0,north?0:540);for(let x=0;x<=900;x+=20)g.lineTo(x,(north?93:453)+Math.sin(x*.022)*7);g.lineTo(900,north?0:540);g.closePath();g.fill();
      for(let i=0;i<43;i++){const x=(i*67+25)%900,y=yy+12+(i*29)%65;ellipse(g,x,y,15+i%11,6+i%8,i%2?"#82ad6837":"#243a253b");if(i%6===0){ellipse(g,x,y,5,4,"#fff2ab");ellipse(g,x,y,2,2,"#d4a641");}}
      for(let i=0;i<9;i++){let x=i*117+(i%2?7:-7),y=north?17:526;
        ellipse(g,x+6,y+5,41,23,"#16382d91");ellipse(g,x,y,36,23,"#204e3a");ellipse(g,x-8,y-6,24,15,"#377251");ellipse(g,x+9,y-9,15,12,"#4d8960");}
    }
    const idx=rowIndex(player.y);
    for(const l of logs){
      const x=lx(l),a=x-l.w/2;
      if(!jump&&landing(l.y)){
        g.strokeStyle="#f9edabbb";g.lineWidth=2;round(g,a-5,l.y-23,l.w+10,46,15);g.stroke();
      }
      g.fillStyle="#0c40495c";round(g,a-4,l.y-13,l.w+8,37,15);g.fill();
      const grad=g.createLinearGradient(0,l.y-18,0,l.y+18);grad.addColorStop(0,"#9f572d");grad.addColorStop(.47,"#c58248");grad.addColorStop(1,"#643d26");g.fillStyle=grad;round(g,a,l.y-17,l.w,34,11);g.fill();
      for(let i=0;i<4;i++){g.strokeStyle=i%2?"#6a3b2a88":"#edb5737e";g.lineWidth=1.8;g.beginPath();g.moveTo(a+12,l.y-12+i*7);g.bezierCurveTo(a+l.w*.3,l.y-15+i*8,a+l.w*.6,l.y-6+i*7,a+l.w-9,l.y-11+i*7);g.stroke();}
      ellipse(g,a+7,l.y,7,13,"#dfa263");ellipse(g,a+7,l.y,3,7,"#93613b");ellipse(g,a+l.w-8,l.y+4,8,3,"#8daf55");
    }
    if(stage===layouts.length-1){
      if(!returning){g.strokeStyle="#ffe19c";g.lineWidth=5;g.beginPath();g.arc(keyX,45,8,0,Math.PI*2);g.moveTo(keyX,53);g.lineTo(keyX,69);g.lineTo(keyX+10,69);g.moveTo(keyX,62);g.lineTo(keyX+7,62);g.stroke();}
      else {g.fillStyle="#ad602f";round(g,chestX-26,467,52,30,7);g.fill();g.strokeStyle="#ffd373";g.lineWidth=4;g.strokeRect(chestX-25,478,50,5);ellipse(g,chestX,484,4,6,"#fcebb4");}
    }else label(g,"↑  К следующей переправе",450,53,"#f6ffd8",18);
    if(notice){g.strokeStyle="#ffe19c99";g.lineWidth=2;g.beginPath();g.ellipse(notice.x,notice.y+12,21,9,0,0,Math.PI*2);g.stroke();}
    if(jump){const f=Math.min(1,jump.t/jump.d);fox(g,jump.sx+(jump.x-jump.sx)*f,jump.sy+(jump.y-jump.sy)*f,Math.sin(Math.PI*f)*30);}
    else fox(g,player.x,player.y,0);
    label(g,layouts[stage].name,450,530,"#efffd9",20);
  }
  level();
  return {update,draw,pointer,key,help:()=>"Прыгай только на подсвеченное бревно. Нажми на него или используй ↑ и ↓. Клавиши ← и → двигают лисёнка вдоль берега или бревна."};
}
