import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {FresnelParameters} from '@babylonjs/core/Materials/fresnelParameters';
import {Color3} from '@babylonjs/core/Maths/math.color';
import type {Scene} from '@babylonjs/core/scene';
import type {Sculpture} from '../../shared/studio-director';

export function sculpt(s:Sculpture,scene:Scene,seed:number,compact=false){
 const data=new VertexData(),pos:number[]=[],idx:number[]=[],normals:number[]=[],colors:number[]=[],uv:number[]=[];
 const sides=compact?Math.max(20,s.lobes*4):Math.max(32,s.lobes*6), controls=s.profile;
 const density=compact?3:4;
 const rows=(controls.length-1)*density;
 const {sin,cos,PI}=Math;
 // Shape-preserving Hermite spline. No overshoot at narrow sections.
 const slope=(a:number,b:number)=>a*b<=0?0:2*a*b/(a+b);
 const section=(i:number,u:number)=>controls[i].map((a,k)=>{
   const b=controls[i+1][k],v=b-a;
   const m=i?slope(a-controls[i-1][k],v):v;
   const n=i+2<controls.length?slope(v,controls[i+2][k]-b):v;
   return a+(b-a)*u*u*(3-2*u)+m*u*(1-u)**2-n*u*u*(1-u);
 });
 const phase=seed%719*.073;
 const row=(i:number,j:number)=>i*sides+(j%sides);
 for(let i=0;i<=rows;i++){
   const k=Math.min(controls.length-2,Math.floor(i/density));
   const [y,rx,rz,x,z]=section(k,i/density-k);
   for(let j=0;j<sides;j++){
     const a=j/sides*PI*2,t=a+y*s.twist;
     const lobe=s.lobes?cos(s.lobes*t):0;
     const weave=sin(7*a+phase+5*y)*cos(3*a+17*y+phase)+.35*sin(13*a+36*y+phase);
     const f=(1+s.ripple*lobe)*(1+s.grain*weave*.65);
     pos.push(x+rx*cos(a)*f,y,z+rz*sin(a)*f);
     const strata=sin(y*45+weave*2+phase)+.42*cos(y*95+weave*3);
     const detail=s.material==='stone'||s.material==='bark'? .059*strata:.014*weave;
     const tone=.85+.27*y+.06*lobe+.28*weave*s.grain+detail;
     colors.push(tone,tone,tone+.024,1);uv.push(j/sides,i/rows);
     if(i<rows)idx.push(row(i,j),row(i,j+1),row(i+1,j),row(i,j+1),row(i+1,j+1),row(i+1,j));
   }
 }
 for(const i of [0,rows]){
   const [y,rx,rz,x,z]=controls[i?controls.length-1:0];
   if(rx*rz===0)continue;
   const c=pos.length/3;pos.push(x,y,z);uv.push(.5,.5);colors.push(1,1,1,1);
   for(let j=0;j<sides;j++)idx.push(c,row(i,j+(i?0:1)),row(i,j+(i?1:0)));
 }
 VertexData.ComputeNormals(pos,idx,normals);
 data.positions=pos;data.indices=idx;data.normals=normals;data.colors=colors;data.uvs=uv;
 const mesh=new Mesh(s.name,scene);data.applyToMesh(mesh);return mesh;
}

export function finish(mat:StandardMaterial,s:Sculpture){
 const rim=Color3.FromHexString(s.accent);
 const polished=['metal','crystal','ceramic'].includes(s.material);
 const shine=s.material==='metal'? .78:polished? .46:s.material==='velvet'? .17:.06;
 mat.specularColor=rim.scale(shine);mat.specularPower=polished?52:14;
 mat.emissiveColor=mat.diffuseColor.scale(s.material==='luminous'? .44:.08);
 const fresnel=mat.emissiveFresnelParameters=new FresnelParameters();
 fresnel.leftColor=rim.scale(s.material==='luminous'? .51:polished? .32:.16);
 fresnel.rightColor=mat.emissiveColor;fresnel.power=polished?3:2.5;
 if(s.material==='luminous'){
   fresnel.isEnabled=false;
   mat.emissiveColor=mat.diffuseColor.scale(.84);
   mat.diffuseColor.scaleInPlace(.23);
 }
 mat.backFaceCulling=false;mat.twoSidedLighting=true;
}
