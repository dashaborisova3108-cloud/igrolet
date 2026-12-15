import { mirrorLayout } from "./levels.mjs";

export function robot(api, seed) {
  const presets = [
    {s:[0,3], goal:[3,0], mirrors:[[3,3,1]], title:'Первый луч'},
    {s:[0,3], goal:[5,4], mirrors:[[2,3,1],[2,1,1],[5,1,0]], title:'Три поворота'},
    {s:[0,4], goal:[7,3], mirrors:[[2,4,0],[2,0,1],[6,0,0],[6,3,1],[4,2,0]], title:'Ложный поворот'},
    {s:[0,4], goals:[[4,0],[5,3]], mirrors:[[2,4,1],[2,0,1],[5,0,0],[4,4,0],[6,2,0],[1,1,1]], title:'Две звезды'},
    {s:[0,4], goals:[[1,2],[4,3],[7,0]], mirrors:[[1,4,1],[1,1,1],[3,1,0],[3,3,0],[6,3,1],[6,0,1],[3,4,0],[7,2,1],[5,1,1],[4,4,0]], title:'Созвездие станции'}
  ];
  const layouts = presets.map((layout,index)=>mirrorLayout(seed,index,layout));
  const gx=174,gy=100,w=69;
  const X=x=>gx+w*(x+.5), Y=y=>gy+w*(y+.5);
  let index=0, selected=0, mirrors, beam, lit=false, countdown=0, time=0, done=false;
  const current=()=>layouts[index];
  const targets=()=>current().goals||[current().goal];
  function trace(){
    const {s}=current(), goals=targets(); let [x,y]=s,dx=1,dy=0;
    const points=[[x,y]], seen=new Set(), hits=new Set();
    for(let i=0;i<80;i++){
      x+=dx; y+=dy; points.push([x,y]);
      if(x<0||x>7||y<0||y>4) break;
      const hit=goals.findIndex(([a,b])=>a===x&&b===y);
      if(hit>=0)hits.add(hit);
      if(hits.size===goals.length)return {points,hits,success:true};
      const sign=x+','+y+','+dx+','+dy;
      if(seen.has(sign))break;
      seen.add(sign);
      const m=mirrors.find(a=>a[0]===x&&a[1]===y);
      if(m) [dx,dy]=m[2]? [dy,dx]:[-dy,-dx];
    }
    return {points,hits,success:false};
  }
  function load(){
    selected=0; lit=false; countdown=0;
    mirrors=current().mirrors.map(m=>m.slice());beam=trace();
    if(beam.success){
      for(const m of mirrors){
        m[2]=1-m[2];beam=trace();
        if(!beam.success) break;
        m[2]=1-m[2];
      }
    }
    api.stage(index+1,layouts.length);
    api.message(targets().length>1 ? 'Проведи один луч через все звёзды. Лишние зеркала могут увести луч.' : 'Поворачивай зеркала, пока луч не попадёт в звезду.');
  }
  function rotate(i){
    if(done||lit||!mirrors[i])return;
    selected=i; mirrors[i][2]=1-mirrors[i][2]; beam=trace();
    if(beam.success){
      lit=true; countdown=1.5;
      api.message(index===layouts.length-1?'Все комнаты освещены!':'Звезда зажглась! Открываем следующую комнату…');
    }else{
      api.message(targets().length>1 ? 'Зажглось '+beam.hits.size+' из '+targets().length+'. Меняй путь луча, чтобы он задел все звёзды.' : 'Посмотри, куда ушёл луч, и поверни нужное зеркало.');
    }
  }
  function star(c,x,y,r){
    c.beginPath();
    for(let i=0;i<10;i++){let a=-Math.PI/2+i*Math.PI/5,k=i%2?r*.45:r; c.lineTo(x+k*Math.cos(a),y+k*Math.sin(a));}
    c.closePath();
  }
  const label=(c,txt,x,y,font,color)=>{c.fillStyle=color;c.font=font;c.fillText(txt,x,y);};
  function draw(c){
    c.save(); c.fillStyle='#101121';c.fillRect(0,0,900,540);
    for(let i=0;i<120;i++){let x=i*157%900,y=(i*i*39+55)%540; c.fillStyle=i%8?'#4b5480':'#bfc9ff';c.globalAlpha=.35+(1+Math.sin(i+time))*.18;c.fillRect(x,y,i%8?1.5:2.5,i%8?1.5:2.5);}
    c.globalAlpha=1;
    label(c,'НЕБЕСНАЯ СТАНЦИЯ',36,49,'bold 17px sans-serif','#a6b0f7');
    label(c,current().title,36,82,'bold 27px sans-serif','#f4f3ff');
    const bg=c.createLinearGradient(0,100,0,450);bg.addColorStop(0,'#2d3767');bg.addColorStop(1,'#1b2143'); c.fillStyle=bg;c.fillRect(gx-10,gy-10,w*8+20,w*5+20);c.strokeStyle='#626ba9';c.lineWidth=3;c.strokeRect(gx-10,gy-10,w*8+20,w*5+20);
    for(let y=0;y<5;y++)for(let x=0;x<8;x++){
      c.fillStyle=(x+y)%2?'#303a62':'#293458'; c.fillRect(gx+x*w+2,gy+y*w+2,w-4,w-4);
      c.fillStyle='#485582'; c.fillRect(gx+x*w+6,gy+y*w+6,w-12,1);
    }
    const [sx,sy]=current().s;
    c.fillStyle='#101b31'; c.fillRect(X(sx)-25,Y(sy)-21,50,42);
    c.fillStyle='#456b9d'; c.fillRect(X(sx)-22,Y(sy)-17,32,34);
    c.fillStyle='#8bf8ff'; c.fillRect(X(sx)+13,Y(sy)-12,9,24);
    for(const [x,y] of mirrors){c.fillStyle='#151f38';c.fillRect(X(x)-25,Y(y)-25,50,50);c.strokeStyle='#6174a8';c.lineWidth=2;c.strokeRect(X(x)-25,Y(y)-25,50,50);}
    c.save(); c.beginPath();c.rect(gx,gy,w*8,w*5);c.clip();c.lineJoin='round';c.lineCap='round';
    c.beginPath();beam.points.forEach(([x,y],i)=>i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y)));
    for(let i=0;i<3;i++){c.lineWidth=[15,7,3][i];c.strokeStyle=['#57e4ff33','#4bdfff','#edfcff'][i];c.stroke();}
    c.restore();
    mirrors.forEach(([x,y,flip],i)=>{
      const xx=X(x),yy=Y(y); c.save();c.translate(xx,yy);c.rotate(flip?Math.PI/4:-Math.PI/4);
      c.strokeStyle='#172749';c.lineWidth=11;c.lineCap='round';c.beginPath();c.moveTo(-25,0);c.lineTo(25,0);c.stroke();
      c.strokeStyle='#c2e9ff';c.lineWidth=6;c.stroke();c.strokeStyle='#ffffff';c.lineWidth=2;c.stroke();c.restore();
      if(selected===i){c.strokeStyle='#f8c67c';c.lineWidth=2;c.setLineDash([6,5]);c.strokeRect(xx-29,yy-29,58,58);c.setLineDash([]);}
    });
    targets().forEach(([tx,ty],i)=>{
      const on=beam.hits.has(i);
      c.save();c.translate(X(tx),Y(ty));
      if(on){c.shadowColor='#ffe585';c.shadowBlur=18+4*Math.sin(time*8);}
      star(c,0,0,on?27:23); c.fillStyle=on?'#ffde72':'#60678e';c.fill();c.strokeStyle=on?'#fff5b4':'#c4c6ee';c.lineWidth=3;c.stroke();c.restore();
    });
    if(targets().length>1) label(c,'Звёзды: '+beam.hits.size+' / '+targets().length,662,69,'bold 17px sans-serif','#ffd780');
    c.save();c.translate(88,450+3*Math.sin(time*3));c.lineJoin='round';
    c.fillStyle='#7595cb'; c.fillRect(-21,9,42,30);
    c.beginPath(); c.ellipse(0,-5,32,25,0,0,Math.PI*2);c.fillStyle='#eeeefe';c.fill();
    c.beginPath(); c.ellipse(2,-4,25,17,0,0,Math.PI*2);c.fillStyle='#172545';c.fill();
    c.fillStyle='#78f1ef';c.fillRect(-9,-7,5,9);c.fillRect(9,-7,5,9);
    c.strokeStyle='#cccdf1';c.lineWidth=3;c.beginPath();c.moveTo(0,-29);c.lineTo(-5,-41);c.stroke();c.fillStyle='#78f1ef';c.beginPath();c.arc(-6,-42,5,0,Math.PI*2);c.fill();c.restore();
    label(c,'Нажми на зеркало, чтобы повернуть его',174,490,'bold 20px sans-serif','#e6e9ff');
    label(c,'Клавиатура: стрелки выбирают зеркало, Enter или пробел поворачивает',174,519,'15px sans-serif','#a6b0d7');
    c.restore();
  }
  load();
  return {
    draw,
    help:()=> "Нажимай на зеркала, чтобы повернуть их. На клавиатуре: стрелки выбирают зеркало, пробел поворачивает.",
    update(dt){time+=dt;if(!lit||done)return;countdown-=dt;if(countdown>0)return;if(index===layouts.length-1){done=true;api.finish('Звезда зажглась! Станция снова сияет.');}else{index++;load();}},
    pointer(x,y){const i=mirrors.findIndex(([a,b])=>Math.abs(X(a)-x)<=32&&Math.abs(Y(b)-y)<=32);if(i!==-1)rotate(i);},
    key(key){
      if(done||lit)return;
      if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(key)){
        selected=(selected+mirrors.length+(['ArrowRight','ArrowDown'].includes(key)?1:-1))%mirrors.length;
      }else if(['Enter',' ','Space','Spacebar'].includes(key))rotate(selected);
    }
  };
}
