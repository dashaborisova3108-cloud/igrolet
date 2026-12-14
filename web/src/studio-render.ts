import {Engine} from "@babylonjs/core/Engines/engine";
import {Scene} from "@babylonjs/core/scene";
import {FreeCamera} from "@babylonjs/core/Cameras/freeCamera";
import {Vector3} from "@babylonjs/core/Maths/math.vector";
import {Color3,Color4} from "@babylonjs/core/Maths/math.color";
import {HemisphericLight} from "@babylonjs/core/Lights/hemisphericLight";
import {DirectionalLight} from "@babylonjs/core/Lights/directionalLight";
import {ShadowGenerator} from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import {CreateBox} from "@babylonjs/core/Meshes/Builders/boxBuilder";
import {CreateGround} from "@babylonjs/core/Meshes/Builders/groundBuilder";
import {CreateTorus} from "@babylonjs/core/Meshes/Builders/torusBuilder";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {Texture} from "@babylonjs/core/Materials/Textures/texture";
import {LoadAssetContainerAsync} from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/loaders/glTF/glTFFileLoader";
import type {Campaign,State} from "../../shared/studio";
import {ready} from "../../shared/studio";
const base='/api/studio/';
export function render(canvas:HTMLCanvasElement,c:Campaign,level:number,failed:()=>void){
 const r=c.rooms[level],ch=c.design.chapters[r.chapter],w=r.width;
 const engine=new Engine(canvas,true,{stencil:true},true);
 const scene=new Scene(engine);
 const top=c.design.dimension==='2d', stylized=c.design.style==='illustrated';
 scene.clearColor=new Color4(.035,.08,.105,1);
 const camera=new FreeCamera("camera",new Vector3(0,20,-10),scene);
 camera.inputs.clear();
 camera.mode=1;
 const hemi=new HemisphericLight("sky",new Vector3(.3,1,.4),scene);
 hemi.intensity=.64;hemi.groundColor=new Color3(.38,.33,.32);
 const sun=new DirectionalLight("sun",new Vector3(-.6,-1,.3),scene);
 sun.intensity=1.45;sun.diffuse=new Color3(1,.87,.69);
 function surface(name:string,n:number,bump=false){
   const mat=new StandardMaterial(name,scene);
   function tex(end:string){
    const t=new Texture(base+name+end+'.jpg',scene,false,false,undefined,undefined,failed);
    t.uScale=t.vScale=n;return t;
   }
   mat.diffuseTexture=tex('');if(bump&&!stylized)mat.bumpTexture=tex('_nor');
   mat.specularColor=new Color3(.09,.09,.09);
   if(stylized)mat.emissiveColor=new Color3(.16,.12,.08);
   return mat;
 }
 const ground=CreateGround("ground",{width:w+36,height:w+36},scene);
 ground.material=surface(ch.floor,13,true);
 sun.position=new Vector3(12,20,-6);
 sun.shadowMinZ=1;sun.shadowMaxZ=55;sun.orthoLeft=-w;sun.orthoRight=w;sun.orthoTop=w;sun.orthoBottom=-w;
 const shadows=top?null:new ShadowGenerator(1024,sun);
 if(shadows){shadows.usePercentageCloserFiltering=true;shadows.bias=.001;shadows.normalBias=.012;ground.receiveShadows=true}
 const position=(i:number,y=0)=>new Vector3(i%w-(w-1)/2,y,(w-1)/2-Math.floor(i/w));
 const rock=CreateBox("rock",{width:1,height:.43,depth:1},scene);
 rock.material=surface('rock_wall_02',1);
 rock.receiveShadows=true;
 rock.isVisible=false;
 for(let i=0;i<r.cells.length;i++)if(r.cells[i]==='#'){
   const wall=rock.createInstance('wall');wall.position=position(i,.19);
   wall.scaling.y=1+.22*Math.sin(i*12.33);
   wall.rotation.y=(i%4)*Math.PI/2;
   shadows?.addShadowCaster(wall);
 }
 function glow(hex:string){
   const mat=new StandardMaterial(hex,scene);
   mat.disableLighting=true;mat.emissiveColor=Color3.FromHexString(hex);return mat;
 }
 const gold=glow('#ffe272'),green=glow('#75ffbe'),off=glow('#654d48'),blue=glow('#55dfff');
 function ring(i:number,d=.87){
   const m=CreateTorus('halo',{diameter:d,thickness:.084,tessellation:30},scene);
   m.position=position(i,.04);m.material=gold;return m;
 }
 const marks=r.points.map(i=>ring(i)),exit=ring(r.exit),pawn=ring(r.start,.99);
 pawn.material=blue;
 const target=CreateBox('exit',{size:.38},scene);target.position=position(r.exit,.34);target.material=green;
 const slots=marks.map(()=>[] as import('@babylonjs/core/node').Node[]);
 let startAnim:(running:boolean)=>void=()=>{};
 let closed=false;
 async function load(name:string,hero:boolean){
   const container=await LoadAssetContainerAsync(base+name+'.glb',scene);
   if(closed){container.dispose();return}
   const root=container.meshes[0];
   const box=root.getHierarchyBoundingVectors(true);
   const size=box.max.subtract(box.min);
   const scale=(hero ? 1.17:.63)/Math.max(size.x,size.y,size.z);
   for(let i=0;i<(hero?1:marks.length);i++){
     const copy=container.instantiateModelsToScene();
     const obj=copy.rootNodes[0] as import('@babylonjs/core/Meshes/transformNode').TransformNode;
     obj.scaling.scaleInPlace(scale);
     obj.parent=hero?pawn:marks[i];
     for(const m of obj.getChildMeshes())shadows?.addShadowCaster(m,false);
     if(hero)pawn.rotation.y=Math.PI/2;
     obj.position.y=-box.min.y*scale;
     if(!hero)slots[i].push(obj);
     if(hero&&copy.animationGroups.length){
       let last=-1;
       startAnim=running=>{
         const idx=running&&copy.animationGroups.length>1?1:0;
         if(last===idx)return;
         copy.animationGroups[last]?.stop();copy.animationGroups[idx].start(true);last=idx;
       }
     }
   }
 }
 const loads=[load(ch.relic,false)];
 if(c.design.hero!=='first-person')loads.push(load(c.design.hero,true));
 Promise.all(loads).catch(()=>{if(!closed)failed()});
 const resize=()=>engine.resize();
 const observer=new ResizeObserver(resize);observer.observe(canvas);
 const labels=canvas.parentElement!.querySelectorAll<HTMLElement>('.studio-pin');
 let oldMask=-1,oldCargo=-1,oldSlots=0;
 return {
   draw(state:State,d:number,t:number){
     if(closed)return;
     const at=position(state.at,.02);
     if(d){
       Vector3.LerpToRef(at,position(state.at+d,.02),t,at);
       pawn.rotation.y=d===1?Math.PI/2:d===-1?-Math.PI/2:d===w?Math.PI:0;
     }
     startAnim(!!d);
     pawn.position.copyFrom(at);
     const aspect=engine.getRenderWidth()/engine.getRenderHeight();
     const half=top?Math.max(w/2+.5,(w/2+.5)/aspect):Math.min(6,Math.max(2.6,2.4/aspect));
     camera.orthoLeft=-half*aspect;camera.orthoRight=half*aspect;
     camera.orthoBottom=-half;camera.orthoTop=half;
     const clip=(v:number,margin:number)=>{const max=Math.max(0,w/2+.6-margin);return Math.max(-max,Math.min(max,v))};
     const focus=top?Vector3.Zero():new Vector3(clip(at.x,half*aspect),0,clip(at.z+.65,half*1.37));
     camera.position.copyFrom(focus).addInPlace(new Vector3(0,13,top?-.001:-12));
     camera.setTarget(focus);
     if(oldMask!==state.mask||oldCargo!==state.cargo||slots[0].length!==oldSlots){
       oldMask=state.mask;oldCargo=state.cargo;oldSlots=slots[0].length;
       marks.forEach((m,i)=>{
         const active=!!((state.mask|state.cargo)&(1<<i));
         m.material=active?(r.rule==="lights"?green:off):gold;
         for(const obj of slots[i])obj.setEnabled(!active||r.rule==="lights");
       });
     }
     exit.material=target.material=ready(r,state)||state.cargo?green:blue;
     scene.render();
     const viewport=camera.viewport.toGlobal(canvas.clientWidth,canvas.clientHeight);
     labels.forEach((l,i)=>{
       const pt=Vector3.Project((marks[i]??exit).position,ground.getWorldMatrix(),scene.getTransformMatrix(),viewport);
       l.style.left=pt.x+'px';l.style.top=(pt.y-(top?8:24))+'px';
       l.hidden=!!(state.mask&(1<<i))&&r.rule!=='lights';
     });
   },
   dispose(){closed=true;observer.disconnect();scene.dispose();engine.dispose()}
 }
}
