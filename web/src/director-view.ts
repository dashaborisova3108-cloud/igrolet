import {styles,textureInfo} from '../../shared/director-presentation.mjs';
import {linkFrameObjects,turnBetween,cameraClearance} from './director-motion.mjs';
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
import {apiBase} from './api-connection';
import {assets,type Frame,type Generated} from "../../shared/studio-director";
export function directorView(canvas:HTMLCanvasElement,g:Generated){
 const engine=new Engine(canvas,true),scene=new Scene(engine),design=g.design;
 const compact=window.matchMedia('(pointer:coarse)').matches||canvas.clientWidth<540;
 // Default lighting stays readable without depending on the GPU's shadow pass.
 // Keep a switch for GPU diagnostics and a genuinely unlit accessibility fallback.
 const lighting=new URLSearchParams(location.search).get('light');
 const safeLighting=lighting==='safe';
 scene.ambientColor=new Color3(.18,.18,.20);

 const batch=!!design.goals&&!!engine.getCaps().instancedArrays;
 if(compact)engine.setHardwareScalingLevel(Math.max(1,(window.devicePixelRatio||1)/1.35));
 const profile=design.visual?styles[design.visual.style]:null;
 const surface=textureInfo(design.visual?.texture);
 const hero=design.visual?.hero;
 const priority=new Set(design.visual?.priority??[]);
 const cam=new FreeCamera('view',Vector3.Zero(),scene);
 cam.inputs.clear();cam.minZ=.08;cam.maxZ=30000;
 const sky=Color3.FromHexString(design.sky);
 scene.clearColor=Color4.FromColor3(sky);scene.fogColor=sky;scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=.010;
 const sun=new DirectionalLight('sun',Vector3.FromArray(profile?.angle??[.65,-1,.4]),scene);sun.diffuse=Color3.FromHexString(design.light);sun.intensity=.89;
 const fill=new HemisphericLight('fill',Vector3.Up(),scene);fill.intensity=.74;fill.groundColor=new Color3(.36,.29,.35);
 const nodes:(TransformNode|undefined)[]=[];
 const mats=new Map<string,StandardMaterial>();
 const resources=new Map<string,Awaited<ReturnType<typeof LoadAssetContainerAsync>>>();
 const base=g.publicationId?apiBase+'/api/director/catalog/'+encodeURIComponent(g.publicationId)+'/assets/':'/api/studio/';
 const sculptures=new Map(design.meshes?.map(m=>[m.name,m]));
 const seed=parseInt((g.artSeed??g.id).slice(0,8),16);
 let textureFailed=false,textureDone=()=>{};
 const textureUrl=surface?base+surface.file:design.meshes?null:base+design.floor+'.jpg';
 const textureReady=textureUrl?new Promise<void>(resolve=>{textureDone=resolve;}):Promise.resolve();
 const texture=textureUrl?new Texture(textureUrl,scene,false,true,undefined,()=>textureDone(),()=>{
  textureFailed=true;
  for(const material of mats.values())if(material.diffuseTexture===texture)material.diffuseTexture=null;
  textureDone();
 }):null;
 const normalTexture=surface?.normal?new Texture(base+surface.normal,scene,false,true,undefined,()=>{},()=>{
  console.warn('Director: surface normal map unavailable:',surface.normal);
 }):null;
 if(normalTexture)normalTexture.level=compact?.55:.8;
 if(texture&&surface){texture.level=profile?.textureMix??.55;texture.anisotropicFilteringLevel=compact?2:4;}

 if(texture)texture.uScale=texture.vScale=surface?2:12;
 const look=g.heroLook;
 const wearable=look&&look.accessory!=='none'?new TransformNode('hero-accessory',scene):null;
 if(wearable&&look){
   const mat=new StandardMaterial('hero-accessory-color',scene);
   mat.diffuseColor=Color3.FromHexString(look.accent);
   mat.emissiveColor=mat.diffuseColor.scale(.28);
   const part=(type:string,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0)=>{
     const mesh=type==='ball'?CreateSphere('accessory',{diameter:1,segments:12},scene)
       :type==='ring'?CreateTorus('accessory',{diameter:1,thickness:.20,tessellation:18},scene)
       :type==='barrel'?CreateCylinder('accessory',{diameter:1,height:1,tessellation:16},scene)
       :CreateBox('accessory',{size:1},scene);
     mesh.parent=wearable;mesh.position.set(x,y,z);mesh.scaling.set(w,h,d);mesh.rotation.z=tilt;
     mesh.material=mat;mesh.isPickable=false;
   };
   switch(look.accessory){
     case 'scarf': part('ring',0,.19,0,1.04,.42,1.01);part('leaf',.24,.05,.5,.18,.38,.07,.18);break;
     case 'hat': part('barrel',0,.48,0,.98,.08,.91);part('barrel',0,.64,0,.71,.29,.68);break;
     case 'crown':
       part('barrel',0,.56,0,.72,.16,.68);
       for(const x of [-.25,0,.25])part('box',x,.69,.19,.11,.21-.18*Math.abs(x),.12);
       break;
     case 'glasses':
       for(const x of [-.23,.23])part('ball',x,.30,.49,.34,.19,.07);
       part('box',0,.29,.50,.23,.043,.05);break;
     case 'cape': part('box',0,-.06,-.53,.81,.63,.08);break;
     case 'backpack': part('ball',0,0,-.55,.65,.57,.30);break;
     case 'bow': part('ball',-.12,.31,.50,.27,.12,.08,.34);part('ball',.12,.31,.50,.27,.12,.08,-.34);break;
     case 'antennae': case 'ears':
       for(const side of [-1,1])part('ball',side*.29,.61,0,.19,.36,.15,side*-.3);
       break;
     case 'wings':
       for(const side of [-1,1])part('ball',side*.58,.07,-.41,.63,.33,.13,side*.52);
       break;
   }
 }
 const shadows=design.meshes&&!compact&&lighting==='shadows'?new ShadowGenerator(512,sun):null;
 if(design.meshes){
   if(shadows){shadows.usePercentageCloserFiltering=true;shadows.bias=.0004;shadows.normalBias=.018;shadows.setDarkness(.30);}
   scene.fogMode=Scene.FOGMODE_LINEAR;
   scene.fogColor=Color3.Lerp(sky,sun.diffuse,.15*sky.toLuminance());
   sun.intensity=profile?.sun??.72;fill.intensity=profile?.fill??.76;
   fill.groundColor=profile?new Color3(...profile.ground):new Color3(.47,.38,.59);

   sun.position.set(-24,40,-18);sun.shadowMinZ=.1;sun.shadowMaxZ=140;
   if(!compact&&!safeLighting&&design.meshes.some(m=>m.material==='luminous')){const glow=new GlowLayer('light',scene,{blurKernelSize:compact?22:38,mainTextureRatio:compact ? .32 : .5});
   glow.intensity=compact?.36:.46;
   glow.customEmissiveColorSelector=(_mesh,_sub,mat,result)=>{
     if(mat?.name.startsWith('lum:')){
       const light=(mat as StandardMaterial).emissiveColor;
       result.copyFromFloats(light.r,light.g,light.b,1);
     }
     else result.set(0,0,0,0);
   };
   }
   const backdrop=CreateSphere('dome',{diameter:2200,segments:30,sideOrientation:1},scene);
   backdrop.infiniteDistance=true;backdrop.applyFog=false;
   const skyMat=new StandardMaterial('gradient',scene);
   const tex=atmosphere(scene,sky,sun.diffuse,seed,compact);
   skyMat.disableLighting=true;skyMat.emissiveTexture=tex;backdrop.material=skyMat;
 }
 let closed=false;
 const modelReady=Promise.all(g.report.assets.map(async n=>{
   if(!assets.includes(n))throw Error('resource');
   try{
     const c=await LoadAssetContainerAsync(base+n+'.glb',scene);
     if(!closed)resources.set(n,c);else c.dispose();
   }catch(error){if(!closed)console.warn('Director: licensed model unavailable:',n,error);}
 }));
 const ready=Promise.all([modelReady,textureReady]);
 let needsRender=true;const resize=new ResizeObserver(()=>{engine.resize();needsRender=true;});resize.observe(canvas);
 const overlay=document.createElement('div');
 Object.assign(overlay.style,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'hidden'});
 if(design.visual)canvas.parentElement?.append(overlay);
 const markers=Array.from({length:3},()=>{const marker=document.createElement('span');
   Object.assign(marker.style,{display:'none',position:'absolute',transform:'translate(-50%,-50%)',
    background:'#241e31d9',border:'1px solid #fff3cc',borderRadius:'8px',color:'#fff8e4',
    font:'600 11px system-ui',padding:'2px 6px',whiteSpace:'nowrap'});
   overlay.append(marker);return marker;
 });
 const project=Vector3.Zero(),markerPos=Vector3.Zero(),identity=Matrix.Identity();
 function updateMarkers(points:{text:string;x:number;y:number;z:number}[]){
   if(!design.visual)return;
   const viewport=cam.viewport.toGlobal(canvas.clientWidth,canvas.clientHeight),w=canvas.clientWidth,h=canvas.clientHeight;
   const occupied:{x:number;y:number}[]=[];
   markers.forEach((marker,i)=>{
     const p=points[i];if(!p){marker.style.display='none';return;}
     Vector3.ProjectToRef(markerPos.set(p.x,p.y,p.z),identity,scene.getTransformMatrix(),viewport,project);
     if(project.z<0||project.z>1||project.x<24||project.x>w-24||project.y<52||project.y>h-16){
       marker.style.display='none';return;
     }
     marker.style.display='block';if(marker.textContent!==p.text)marker.textContent=p.text;
     let y=project.y;
     while(occupied.some(p=>Math.abs(p.x-project.x)<80&&Math.abs(p.y-y)<23))y-=25;
     if(y<52){marker.style.display='none';return;}
     occupied.push({x:project.x,y});
     marker.style.left=project.x.toFixed(1)+'px';marker.style.top=y.toFixed(1)+'px';
   });
 }
 let lastSnapshot='',targetSnapshot='';
 let linkedCurrent:Frame|null=null,linkedPrevious:Frame|null=null,linked:ReturnType<typeof linkFrameObjects>=[],lastLift=0,lift=0;
 const clearance=(frame:Frame)=>design.dimension==="3d"?cameraClearance(frame,hero,priority):0;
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
     instance.animationGroups.find(a=>/idle/i.test(a.name))?.start(true);
     root.onDisposeObservable.add(()=>instance.animationGroups.forEach(a=>a.dispose()));
     return root;
   }
   if(assets.includes(kind)){
     const root=new TransformNode(kind,scene);
     const fallback=new StandardMaterial('fallback:'+kind,scene);fallback.diffuseColor=new Color3(.65,.55,.43);
     const body=CreateSphere(kind+'-silhouette',{diameter:1,segments:12},scene);body.scaling.set(.55,.6,.4);body.position.y=-.10;body.material=fallback;body.parent=root;
     const head=CreateSphere(kind+'-head',{diameter:.42,segments:12},scene);head.position.set(0,.27,.06);head.material=fallback;head.parent=root;
     root.onDisposeObservable.add(()=>fallback.dispose());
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
     mesh.alwaysSelectAsActiveMesh=true;
     mesh.material=mats.get(key)!;
     const data=new Float32Array(260*16);
     mesh.thinInstanceSetBuffer('matrix',data,16,false);
     group={mesh,data,count:0};
     batches.set(key,group);
   }
   Quaternion.RotationYawPitchRollToRef(ry,rx,rz,rotation);
   Matrix.ComposeToRef(scaling.set(w,h,d),rotation,translation.set(x,y,z),world);
   world.copyToArray(group.data,group.count++*16);
 }
 return {ready,fallbacks:()=>[...g.report.assets.filter(n=>!resources.has(n)),...(textureFailed?['Покрытие сцены']:[])],dispose(){closed=true;overlay.remove();resize.disconnect();scene.dispose();engine.dispose()},
 draw(f:Frame,prev:Frame,t:number){
   const lerp=(a:number,b:number)=>a+(b-a)*t;
   if(f!==linkedCurrent)targetSnapshot=JSON.stringify(f);
   if(!needsRender&&t>=1&&targetSnapshot===lastSnapshot&&!resources.size)return;
   needsRender=false;
   lastSnapshot=t>=1?targetSnapshot:'';

   if(f!==linkedCurrent||prev!==linkedPrevious){linked=linkFrameObjects(f,prev);lastLift=clearance(prev);lift=clearance(f);linkedCurrent=f;linkedPrevious=prev;}
   const points:{text:string;x:number;y:number;z:number}[]=[];
   const marked=new Set<string>();
   cam.position.copyFrom(Vector3.Lerp(Vector3.FromArray(prev.eye),Vector3.FromArray(f.eye),t));
   cam.position.y+=lerp(lastLift,lift);
   const focus=Vector3.Lerp(Vector3.FromArray(prev.look),Vector3.FromArray(f.look),t);
   cam.setTarget(focus);
   if(design.meshes){
     const dist=Vector3.Distance(cam.position,focus);
     scene.fogStart=dist*(.96+(profile?.fog??0)*.5);scene.fogEnd=dist*(2.15-(profile?.fog??0)) + 1;
     if(safeLighting)scene.fogMode=Scene.FOGMODE_NONE;
     sun.position.copyFrom(focus).subtractInPlace(sun.direction.scale(42));
   }
   const ratio=canvas.clientWidth/Math.max(1,canvas.clientHeight);
   cam.fov=2*Math.atan(Math.tan(design.meshes ? .44 : .4)*Math.max(1,Math.min(2.15,1.3/ratio)));
   if(design.dimension==='2d'){
     cam.mode=1;cam.orthoLeft=-14;cam.orthoRight=14;cam.orthoTop=14*canvas.clientHeight/canvas.clientWidth;cam.orthoBottom=-cam.orthoTop;
   }
   for(const g of batches.values())g.count=0;
   wearable?.setEnabled(false);
   f.objects.forEach(([kind,x,y,z,w,h,d,color,rx,ry,rz],i)=>{
     const loaded=resources.has(kind), batched=batch&&!loaded&&!assets.includes(kind);
     if(!batched&&nodes[i]?.name!==kind){nodes[i]?.dispose();nodes[i]=build(kind)}
     if(batched&&nodes[i])nodes[i]?.setEnabled(false);
     const before=linked[i];
     if(before){
       x=lerp(before[1],x);y=lerp(before[2],y);z=lerp(before[3],z);
       if(Math.abs(rx-before[8])<3)rx=lerp(before[8],rx);
       ry=turnBetween(before[9],ry,t);
       if(Math.abs(rz-before[10])<3)rz=lerp(before[10],rz);
     }
     if(look&&kind===hero&&!assets.includes(kind)){
       if(look.color!=='original')color=look.color;
       w*=look.width;h*=look.height;d*=look.width;
       if(wearable&&!wearable.isEnabled()){
         wearable.setEnabled(true);
         wearable.position.set(x,y,z);wearable.rotation.set(rx,ry,rz);
         wearable.scaling.set(w,h,d);
       }
     }
     const important=kind===hero||priority.has(kind);
     if(important&&!marked.has(kind)&&points.length<3){
       marked.add(kind);
       points.push({text:kind===hero?'Ты':'Действие',x,y:y+h*.57+.16,z});
     }
     const m=nodes[i];
     if(!batched&&m){
       m.setEnabled(true);m.position.set(x,y,z);m.rotation.set(rx+(kind==='ring'?Math.PI/2:0),ry,rz);
       if(assets.includes(kind)){m.scaling.set(w,h,d);return}
       m.scaling.set(w,kind==='ring'?d:h,kind==='ring'?h:d);
     }
     const key=kind+color.toLowerCase();
     if(!mats.has(key)){
       if(mats.size>=1024)throw Error('palette');
       const spec=sculptures.get(kind);
       const mat=new StandardMaterial(spec?.material==='luminous'?'lum:'+key:key,scene);mat.diffuseColor=Color3.FromHexString(color);mat.specularColor=new Color3(.035,.035,.035);
       if(surface?kind===design.visual?.surface:kind==='ground'){
        mat.diffuseTexture=textureFailed?null:texture;
        if(surface?.normal)mat.bumpTexture=normalTexture;
       }
       if(kind==='glow'||kind==='ring'){mat.disableLighting=true;mat.emissiveColor=mat.diffuseColor}
       if(spec)finish(mat,spec);
       if(profile&&!important)mat.diffuseColor=Color3.Lerp(mat.diffuseColor,sky,profile.wash);
       if(spec?.material!=='luminous'&&kind!=='glow'&&kind!=='ring'){
         const diffuse=mat.diffuseColor;
         mat.ambientColor=diffuse;
         mat.emissiveColor=diffuse.scale(important?(kind===hero?.30:.25):.16);
         if(safeLighting){
           mat.disableLighting=true;
           mat.emissiveColor=diffuse.scale(important?.97:.76);
           // No texture or shadow sampler is required in this recovery mode.
           mat.diffuseTexture=null;
         }
       }
       mats.set(key,mat);
     }
     if(batched)instance(key,kind,x,y,z,w,h,d,rx,ry,rz);
     else if(m)(m as ReturnType<typeof CreateBox>).material=mats.get(key)!;
   });
   for(let i=f.objects.length;i<nodes.length;i++)nodes[i]?.setEnabled(false);
   for(const {mesh,count} of batches.values()){
     mesh.setEnabled(count>0);
     if(count){
       mesh.thinInstanceCount=count;
       mesh.thinInstanceBufferUpdated('matrix');
     }
   }
   scene.render();
   updateMarkers(points);
 }};
}
