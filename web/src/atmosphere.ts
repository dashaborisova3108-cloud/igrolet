import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';

// Periodic noise avoids a seam on the sky dome. Bake once per chapter.
export function atmosphere(scene:Scene, sky:Color3, light:Color3, seed:number,compact=false){
 const w=compact?1024:2048,h=w/2;
 const tex=new DynamicTexture('sky',{width:w,height:h},scene,false);
 const ctx=tex.getContext() as CanvasRenderingContext2D;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const grid=Float32Array.from({length:65536},random);
 const smooth=(x:number)=>x*x*(3-2*x);
 function noise(x:number,y:number,n:number){
   const i=x|0,j=y|0,a=smooth(x-i),b=smooth(y-j);
   const p=i%n,q=(i+1)%n,k=j*256&65535,l=(k+256)&65535;
   return (grid[p+k]*(1-a)+grid[q+k]*a)*(1-b)+(grid[p+l]*(1-a)+grid[q+l]*a)*b;
 }
 const zenith=sky.multiply(new Color3(.11,.29,.73));
 // Keep dark palettes dark when the key light is bright.
 const daylight=Math.min(1,sky.toLuminance()*1.38);
 const horizon=Color3.Lerp(sky,light,.12+.64*daylight);
 const deep=sky.multiply(new Color3(.36,.48,.75));
 const img=ctx.createImageData(w,h);
 for(let y=0;y<h;y++){
   const v=1-y/h;
   const tint=Color3.Lerp(horizon,v<.64?zenith:deep,Math.min(1,Math.abs(v-.64)*3.1));
   for(let x=0;x<w;x++){
     const u=x/w,i=(y*w+x)*4;
     const f=noise(u*16,v*21,16)*.51+noise(u*32,v*55,32)*.27+noise(u*64,v*88,64)*.14+noise(u*128,v*180,128)*.08;
     const cloud=Math.max(0,f-.42)*Math.max(0,1-Math.abs(v-.51)*4)*(.38+1.62*daylight);
     img.data[i]=255*(tint.r+cloud*(light.r-tint.r));
     img.data[i+1]=255*(tint.g+cloud*(light.g-tint.g));
     img.data[i+2]=255*(tint.b+cloud*(light.b-tint.b));
     img.data[i+3]=255;
   }
 }
 ctx.putImageData(img,0,0);
 ctx.fillStyle=light.toHexString();
 for(let i=0;i<(compact?540:1650);i++){
   const x=random()*w,y=(.23+random()*.49)*h,r=.4+random()**6*1.6;
   ctx.globalAlpha=.25+.7*random();
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
   if(r>1.65){ctx.fillRect(x-.4,y-4,.8,8);ctx.fillRect(x-4,y-.4,8,.8)}
 }
 tex.update();return tex;
}
