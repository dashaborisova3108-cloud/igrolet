import {sculpt,finish} from './sculpt';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import {GlowLayer} from '@babylonjs/core/Layers/glowLayer';
import {atmosphere} from './atmosphere';
import {Engine} from "@babylonjs/core/Engines/engine";
import {Scene} from "@babylonjs/core/scene";
import {FreeCamera} from "@babylonjs/core/Cameras/freeCamera";
import '@babylonjs/core/Meshes/thinInstanceMesh';
import {Vector3,Matrix,Quaternion} from "@babylonjs/core/Maths/math.vector";
import {Color3,Color4} from "@babylonjs/core/Maths/math.color";
import {HemisphericLight} from "@babylonjs/core/Lights/hemisphericLight";
import {DirectionalLight} from "@babylonjs/core/Lights/directionalLight";
import {CreateBox} from "@babylonjs/core/Meshes/Builders/boxBuilder";
import {CreateSphere} from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import {CreateCylinder} from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import {CreateTorus} from "@babylonjs/core/Meshes/Builders/torusBuilder";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {Texture} from "@babylonjs/core/Materials/Textures/texture";
import {LoadAssetContainerAsync} from "@babylonjs/core/Loading/sceneLoader";
import {TransformNode} from "@babylonjs/core/Meshes/transformNode";
import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/loaders/glTF/glTFFileLoader";
import {assets,type Frame,type Generated} from "../../shared/director";
export function directorView(canvas:HTMLCanvasElement,g:Generated){
 const engine=new Engine(canvas,true),scene=new Scene(engine),design=g.design;
 const compact=window.matchMedia('(pointer:coarse)').matches||canvas.clientWidth<540;
 const batch=!!design.goals&&engine.getCaps().instancedArrays;
 const cam=new FreeCamera('view',Vector3.Zero(),scene);
 cam.inputs.clear();cam.minZ=.08;cam.maxZ=30000;
 const sky=Color3.FromHexString(design.sky);
 scene.clearColor=Color4.FromColor3(sky);scene.fogColor=sky;scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=.010;
 const sun=new DirectionalLight('sun',new Vector3(.65,-1,.4),scene);sun.diffuse=Color3.FromHexString(design.light);sun.intensity=.89;
 const fill=new HemisphericLight('fill',Vector3.Up(),scene);fill.intensity=.74;fill.groundColor=new Color3(.36,.29,.35);
 const nodes:TransformNode[]=[];
 const mats=new Map<string,StandardMaterial>();
 const resources=new Map<string,Awaited<ReturnType<typeof LoadAssetContainerAsync>>>();
 const base='/api/studio/';
 const sculptures=new Map(design.meshes?.map(m=>[m.name,m]));
 const seed=parseInt(g.id.slice(0,8),16);
 const texture=design.meshes&&!design.style?null:new Texture(base+(g.report.texture||design.floor+'.jpg'),scene);
 if(design.style){
   const [key,ambient,glow]={painted:[.53,1.08,.12],miniature:[.91,.73,.19],realistic:[1.15,.49,.07],cartoon:[.98,.86,.27]}[design.style];
   sun.intensity=key;fill.intensity=ambient;scene.ambientColor=sky.scale(glow);
 }
 if(texture)texture.uScale=texture.vScale=12;
 const shadows=design.meshes?new ShadowGenerator(compact?512:1024,sun):null;
 if(shadows){
   shadows.usePercentageCloserFiltering=true;shadows.bias=.0004;shadows.normalBias=.018;
   scene.fogMode=Scene.FOGMODE_LINEAR;
   scene.fogColor=Color3.Lerp(sky,sun.diffuse,.15*sky.toLuminance());
   if(!design.style){sun.intensity=.72;fill.intensity=.76;}
   fill.groundColor=new Color3(.47,.38,.59);
   sun.position.set(-24,40,-18);sun.shadowMinZ=.1;sun.shadowMaxZ=140;
   const glow=new GlowLayer('light',scene,{blurKernelSize:compact?22:38,mainTextureRatio:compact ? .32 : .5});
   glow.intensity=design.style==='cartoon'?.65:design.style==='realistic'?.24:.48;
   glow.customEmissiveColorSelector=(_mesh,_sub,mat,result)=>{
     if(mat?.name.startsWith('lum:')){
       const light=(mat as StandardMaterial).emissiveColor;
       result.copyFromFloats(light.r,light.g,light.b,1);
     }
     else result.set(0,0,0,0);
   };
   const backdrop=CreateSphere('dome',{diameter:2200,segments:30,sideOrientation:1},scene);
   backdrop.infiniteDistance=true;backdrop.applyFog=false;
   const skyMat=new StandardMaterial('gradient',scene);
   const tex=atmosphere(scene,sky,sun.diffuse,seed,compact);
   skyMat.disableLighting=true;skyMat.emissiveTexture=tex;backdrop.material=skyMat;
 }
 let closed=false;
 const ready=Promise.all(g.report.assets.map(async n=>{
   if(!assets.includes(n))throw Error('resource');
   const c=await LoadAssetContainerAsync(base+n+'.glb',scene);
   if(!closed)resources.set(n,c);
 }));
 const resize=new ResizeObserver(()=>engine.resize());resize.observe(canvas);
 const prototypes=new Map<string,ReturnType<typeof CreateBox>>();
 function build(kind:string){
   const container=resources.get(kind);
   if(container){
     const root=new TransformNode(kind,scene);
     const instance=container.instantiateModelsToScene();
     const mesh=instance.rootNodes[0] as TransformNode;
     const b=container.meshes[0].getHierarchyBoundingVectors(true);
     const scale=1/Math.max(.001,b.max.y-b.min.y);
     mesh.scaling.scaleInPlace(scale);mesh.position.copyFrom(b.min.add(b.max).scale(-scale/2));mesh.parent=root;
     for(const part of root.getChildMeshes())shadows?.addShadowCaster(part,false);
     instance.animationGroups.find(a=>/walk|idle/i.test(a.name))?.start(true);
     return root;
   }
   if(!prototypes.has(kind)&&sculptures.has(kind)){
     const template=sculpt(sculptures.get(kind)!,scene,seed+(design.goals?design.meshes!.findIndex(m=>m.name===kind):prototypes.size)*37,compact);
     template.isVisible=false;prototypes.set(kind,template);
   }
   if(!prototypes.has(kind)){
    const m=kind==='ball'||kind==='glow'?CreateSphere(kind,{segments:8},scene):kind==='cone'||kind==='cylinder'?CreateCylinder(kind,{diameterTop:kind==='cone'?0:1,tessellation:16},scene):kind==='ring'?CreateTorus(kind,{diameter:1,thickness:.07,tessellation:42},scene):CreateBox(kind,{},scene);
    m.isVisible=false;prototypes.set(kind,m);
   }
   const mesh=prototypes.get(kind)!.clone(kind);mesh.isVisible=true;
   if(shadows&&sculptures.get(kind)?.material!=='luminous'){mesh.receiveShadows=true;shadows.addShadowCaster(mesh,false)}return mesh;
 }
 // One draw per model/material combination. Reuse typed buffers across frames.
 const batches=new Map<string,{mesh:ReturnType<typeof CreateBox>,data:Float32Array,count:number}>();
 const world=Matrix.Identity(),translation=Vector3.Zero(),scaling=Vector3.One(),rotation=Quaternion.Identity();
 function instance(key:string,kind:string,x:number,y:number,z:number,w:number,h:number,d:number,rx:number,ry:number,rz:number){
   let group=batches.get(key);
   if(!group){
     const mesh=build(kind) as ReturnType<typeof CreateBox>;
     // Each thin-instance matrix buffer is attached to geometry, including for different colours of a model.
     mesh.makeGeometryUnique();
     mesh.material=mats.get(key)!;
     const data=new Float32Array(180*16);
     mesh.thinInstanceSetBuffer('matrix',data,16,false);
     group={mesh,data,count:0};
     batches.set(key,group);
   }
   Quaternion.RotationYawPitchRollToRef(ry,rx,rz,rotation);
   Matrix.ComposeToRef(scaling.set(w,h,d),rotation,translation.set(x,y,z),world);
   world.copyToArray(group.data,group.count++*16);
 }
 return {ready,dispose(){closed=true;resize.disconnect();scene.dispose();engine.dispose()},
 draw(f:Frame,prev:Frame,t:number){
   const lerp=(a:number,b:number)=>a+(b-a)*t;
   cam.position.copyFrom(Vector3.Lerp(Vector3.FromArray(prev.eye),Vector3.FromArray(f.eye),t));
   const focus=Vector3.Lerp(Vector3.FromArray(prev.look),Vector3.FromArray(f.look),t);
   cam.setTarget(focus);
   if(shadows){
     const dist=Vector3.Distance(cam.position,focus);
     scene.fogStart=dist*.96;scene.fogEnd=dist*2.15+1;
     sun.position.copyFrom(focus).subtractInPlace(sun.direction.scale(42));
   }
   const ratio=canvas.clientWidth/Math.max(1,canvas.clientHeight);
   cam.fov=2*Math.atan(Math.tan(shadows ? .44 : .4)*Math.max(1,Math.min(2.15,1.3/ratio)));
   if(design.dimension==='2d'){
     cam.mode=1;cam.orthoLeft=-14;cam.orthoRight=14;cam.orthoTop=14*canvas.clientHeight/canvas.clientWidth;cam.orthoBottom=-cam.orthoTop;
   }
   for(const g of batches.values())g.count=0;
   f.objects.forEach(([kind,x,y,z,w,h,d,color,rx,ry,rz],i)=>{
     const grouped=batch&&!resources.has(kind);
     if(grouped)nodes[i]?.setEnabled(false);
     if(!grouped&&nodes[i]?.name!==kind){nodes[i]?.dispose();nodes[i]=build(kind)}
     const before=prev.objects[i];
     if(before?.[0]===kind&&Math.hypot(before[1]-x,before[2]-y,before[3]-z)<8){
       x=lerp(before[1],x);y=lerp(before[2],y);z=lerp(before[3],z);
       if(Math.abs(rx-before[8])<3)rx=lerp(before[8],rx);
       if(Math.abs(ry-before[9])<3)ry=lerp(before[9],ry);
       if(Math.abs(rz-before[10])<3)rz=lerp(before[10],rz);
     }
     const m=nodes[i];
     if(!grouped){
       m.setEnabled(true);m.position.set(x,y,z);m.rotation.set(rx+(kind==='ring'?Math.PI/2:0),ry,rz);
       if(resources.has(kind)){m.scaling.setAll(h);return}
       m.scaling.set(w,kind==='ring'?d:h,kind==='ring'?h:d);
     }
     const key=kind+color.toLowerCase();
     if(!mats.has(key)){
       if(mats.size>=1024)throw Error('palette');
       const spec=sculptures.get(kind);
       const mat=new StandardMaterial(spec?.material==='luminous'?'lum:'+key:key,scene);mat.diffuseColor=Color3.FromHexString(color);mat.specularColor=new Color3(.035,.035,.035);
       if(kind==='ground'||kind===design.surface)mat.diffuseTexture=texture;
       if(kind==='glow'||kind==='ring'){mat.disableLighting=true;mat.emissiveColor=mat.diffuseColor}
       if(spec)finish(mat,spec);
       if(design.style==='painted'){mat.specularColor=Color3.Black();mat.emissiveColor.addInPlace(mat.diffuseColor.scale(.16))}
       if(design.style==='realistic'&&mat.emissiveFresnelParameters)mat.emissiveFresnelParameters.isEnabled=false;
       if(design.style==='cartoon')mat.diffuseColor=mat.diffuseColor.toLinearSpace().scale(1.15);
       mats.set(key,mat);
     }
     if(grouped)instance(key,kind,x,y,z,w,h,d,rx,ry,rz);
     else (m as ReturnType<typeof CreateBox>).material=mats.get(key)!;
   });
   for(let i=f.objects.length;i<nodes.length;i++)nodes[i]?.setEnabled(false);
   for(const {mesh,count} of batches.values()){
     mesh.setEnabled(count>0);
     if(count){
       mesh.thinInstanceCount=count;
       mesh.thinInstanceBufferUpdated('matrix');
       mesh.thinInstanceRefreshBoundingInfo();
     }
   }
   scene.render();
 }};
}
