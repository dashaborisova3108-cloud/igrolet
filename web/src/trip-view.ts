import {CreateSphere} from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import {CreateDisc} from "@babylonjs/core/Meshes/Builders/discBuilder";
import {Engine} from "@babylonjs/core/Engines/engine";
import {Scene} from "@babylonjs/core/scene";
import {FreeCamera} from "@babylonjs/core/Cameras/freeCamera";
import {Vector3} from "@babylonjs/core/Maths/math.vector";
import {Color3,Color4} from "@babylonjs/core/Maths/math.color";
import {HemisphericLight} from "@babylonjs/core/Lights/hemisphericLight";
import {DirectionalLight} from "@babylonjs/core/Lights/directionalLight";
import {CreateGround} from "@babylonjs/core/Meshes/Builders/groundBuilder";
import {CreateIcoSphere} from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import {CreateTorus} from "@babylonjs/core/Meshes/Builders/torusBuilder";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {Texture} from "@babylonjs/core/Materials/Textures/texture";
import {LoadAssetContainerAsync} from "@babylonjs/core/Loading/sceneLoader";
import {VertexBuffer} from "@babylonjs/core/Buffers/buffer";
import {VertexData} from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/loaders/glTF/glTFFileLoader";
import {terrain,type Drive,type Expedition} from "../../shared/expedition";

export function view(canvas:HTMLCanvasElement,g:Expedition,k:number,d:Drive,fail:()=>void){
 const e=new Engine(canvas,true),scene=new Scene(e);
 const cam=new FreeCamera("camera",Vector3.Zero(),scene);cam.inputs.clear();cam.minZ=.1;
 const l=g.design.chapters[k],base='/api/studio/',route=g.rooms[k];
 const orange=/марс|пустын|песо/i.test(g.design.title+' '+l.title)||['brown_mud_03','sand_01'].includes(l.floor);
 const fog=Color3.FromHexString(orange?'#f1b58b':'#9abddd');
 scene.clearColor=Color4.FromColor3(fog);scene.fogColor=fog;scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=.005;
 const sky=new HemisphericLight("sky",new Vector3(0,1,0),scene);sky.intensity=.78;
 const sun=new DirectionalLight('sun',new Vector3(.5,-1,.3),scene);sun.intensity=1.6;sun.diffuse=new Color3(1,.83,.68);
 function material(id:string,n:number,bump=true){
  const mat=new StandardMaterial(id,scene);
  const texture=(suffix:string)=>{const t=new Texture(base+id+suffix+'.jpg',scene,false,false,undefined,undefined,fail);t.uScale=t.vScale=n;return t};
  mat.diffuseTexture=texture('');if(bump)mat.bumpTexture=texture('_nor');
  mat.specularColor=Color3.Black();if(orange)mat.diffuseColor=new Color3(1,.255,.135);return mat;
 }
 const floor=CreateGround('land',{width:640,height:640,subdivisions:192,updatable:true},scene);
 floor.material=material(l.floor,40);
 const p=floor.getVerticesData(VertexBuffer.PositionKind)!,normal=floor.getVerticesData(VertexBuffer.NormalKind)!;
 const rock=CreateIcoSphere('basalt',{subdivisions:2,flat:true},scene);
 rock.material=material('rock_wall_02',1,false);rock.isVisible=false;
 const orb=CreateSphere('sun',{diameter:25},scene);
 const hot=new StandardMaterial('sunlight',scene);hot.disableLighting=true;hot.emissiveColor=new Color3(1,.95,.76);orb.material=hot;orb.applyFog=false;
 const ridges=Array.from({length:625},(_,i)=>rock.createInstance('ridge'+i));
 let cx=Infinity,cz=Infinity;
 function landscape(){
   if(Math.hypot(d.x-cx,d.z-cz)<70)return;
   cx=Math.round(d.x/32)*32;cz=Math.round(d.z/32)*32;
   floor.position.set(cx,0,cz);
   for(let i=0;i<p.length;i+=3)p[i+1]=terrain(cx+p[i],cz+p[i+2]);
   VertexData.ComputeNormals(p,floor.getIndices()!,normal);
   floor.updateVerticesData(VertexBuffer.PositionKind,p,true);floor.updateVerticesData(VertexBuffer.NormalKind,normal);
   ridges.forEach((r,i)=>{
     const col=Math.round(cx/20)+i%25-12,row=Math.round(cz/20)+Math.floor(i/25)-12;
     const rand=(n:number)=>Math.sin(col*352.67+row*89.25+n*73.9);
     const x=col*20+rand(1)*8,z=row*20+rand(2)*8;
     let prev={x:0,z:0};
     let gap=Infinity;
     for(const m of route){
       const dx=m.x-prev.x,dz=m.z-prev.z;
       const t=Math.max(0,Math.min(1,((x-prev.x)*dx+(z-prev.z)*dz)/(dx*dx+dz*dz)));
       gap=Math.min(gap,Math.hypot(x-prev.x-t*dx,z-prev.z-t*dz));prev=m
     }
     const size=gap<9 ? .08:Math.min(gap*.33,17)*(.59+.4*rand(4));
     r.position.set(x,terrain(x,z)-size*.18,z);
     r.scaling.set(size*1.35,size*(1.15+.82*rand(3)),size);
     r.rotation.set(rand(7)*.4,rand(6)*2,rand(8)*.45);
   })
 }
 const mat=new StandardMaterial('signal',scene);mat.disableLighting=true;mat.emissiveColor=Color3.FromHexString('#93ffec');
 const gate=CreateTorus('gate',{diameter:9,thickness:.38,tessellation:48},scene);gate.material=mat;gate.rotation.x=Math.PI/2;
 const shadow=CreateDisc('shadow',{radius:.73,tessellation:30},scene);
 shadow.rotation.x=Math.PI/2;
 const shade=new StandardMaterial('shade',scene);shade.alpha=.28;shade.diffuseColor=Color3.Black();shadow.material=shade;
 let closed=false;
 async function load(name:string,height:number){
   const model=await LoadAssetContainerAsync(base+name+'.glb',scene);
   if(closed)return;
   model.addAllToScene();
   const root=model.meshes[0],box=root.getHierarchyBoundingVectors(true);
   const scale=height/box.max.subtract(box.min).y;
   root.scaling.scaleInPlace(scale);
   const idle=model.animationGroups.find(a=>/idle/i.test(a.name)),run=model.animationGroups.find(a=>/running/i.test(a.name));
   let moving=false;
   for(const a of model.animationGroups)a.stop();idle?.start(true);
   return (x:number,z:number,yaw:number,speed:number,lift=0)=>{
     root.position.set(x,terrain(x,z)-box.min.y*scale+.04+lift,z);
     root.rotationQuaternion=null;root.rotation.y=yaw+(name==='Robot'?Math.PI:0);
     if(moving!==(Math.abs(speed)>0.1)){
       moving=!moving;(moving?idle:run)?.stop();(moving?run:idle)?.start(true)
     }
   }
 }
 const observer=new ResizeObserver(()=>e.resize());observer.observe(canvas);
 const ready=Promise.all([load(g.design.hero,g.design.hero==='Robot'?2.4:1.55),load(l.relic,2.1),g.design.hero==='Robot'?load('Robot',.87):undefined]);
 return {ready,dispose(){closed=true;observer.disconnect();scene.dispose();e.dispose()},
 draw([hero,object,rider]:Awaited<typeof ready>){
   landscape();const m=route[d.index];if(!m)return;
   const y=terrain(d.x,d.z),s=Math.sin(d.yaw),c=Math.cos(d.yaw);
   hero?.(d.x,d.z,d.yaw,d.speed);
   rider?.(d.x,d.z,d.yaw,0,2.30+Math.sin(performance.now()*.012)*Math.min(.06,Math.abs(d.speed)*.006));
   orb.position.set(d.x+Math.sin(l.heading*Math.PI/180+.32)*330,58,d.z+Math.cos(l.heading*Math.PI/180+.32)*330);
   shadow.position.set(d.x,y+.08,d.z);
   gate.position.set(m.x,terrain(m.x,m.z)+3,m.z);gate.rotation.y=Math.atan2(d.x-m.x,d.z-m.z);
   object?.(m.x,m.z,gate.rotation.y+Math.PI,0);
   cam.position.set(d.x-s*8,y+4.4,d.z-c*8);
   cam.setTarget(new Vector3(d.x+s*7,y+1.15,d.z+c*7));
   scene.render();
 }};
}
