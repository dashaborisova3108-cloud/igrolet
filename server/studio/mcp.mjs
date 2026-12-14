import {directorOutputSchema,preflightDirector} from './director.mjs';
import {compactChapters,compactBrief} from './pacing.mjs';
import {checkLibrary} from './originality.mjs';
import {verify} from './probe.mjs';
import {tripSchema,compileTrip} from "./expedition.mjs";
import {createInterface} from 'node:readline';
import {compile, schema, models, floors} from './compiler.mjs';
const tools=[
  {name:'check_director',description:'Validate the full proposed Director JSON: structure, art references and all gameplay checks used by the server. Returns a precise error or compact report. Separate server moderation still applies.',inputSchema:directorOutputSchema()},
  {name:'playtest',description:'Simulate a QuickJS game and replay the bot inputs without bot. Returns activeSteps or first error. '+compactBrief,inputSchema:{type:'object',properties:{meshes:{type:'array',maxItems:26,items:{type:'object'}},program:{type:'string',maxLength:24000},levels:{type:'integer',...compactChapters}},required:['program','levels'],additionalProperties:false}},{name:'check_trip',description:'Validate an open world expedition',inputSchema:tripSchema},
  {name:'asset_catalog', description:'Licensed downloadable cached originals for Babylon.js',inputSchema:{type:'object',properties:{},additionalProperties:false}},
  {name:'check_campaign',description:'Compile the design and solve shortest routes. Pass the JSON design as an object.',inputSchema:schema}
];
for await(const line of createInterface({input:process.stdin})){
  let req;
  try {
    req=JSON.parse(line);
    if(req.id==null)continue;
    let result;
    if(req.method==='initialize')result={protocolVersion:req.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'igrolet',version:'1.0.0'}};
    else if(req.method==='tools/list')result={tools};
    else if(req.method==='ping')result={};
    else if(req.method==='tools/call'){
      let text;
      if(req.params.name==='check_director'){
        const report=await preflightDirector(req.params.arguments);
        text=JSON.stringify({ok:true,activeSteps:report.activeSteps,chapters:report.chapters,assets:report.assets});
      }
      else if(req.params.name==='playtest'){
        const {program,levels,meshes}=req.params.arguments;
        if(!Number.isInteger(levels)||levels<compactChapters.minimum||levels>compactChapters.maximum||typeof program!=='string'||program.length>24000)throw Error('invalid game');
        if(meshes)checkLibrary({meshes,program});
        text=JSON.stringify(await verify({program,meshes,chapters:Array(levels)},{compact:true}));
      }
      else if(req.params.name==='asset_catalog')text=JSON.stringify({models:[...models,'Robot'],floors,sources:['three.js','Khronos glTF-Sample-Assets','Poly Haven']});
      else if(req.params.name==='check_trip')text=JSON.stringify({minimumMs:compileTrip(req.params.arguments,'').minimumMs});
      else if(req.params.name==='check_campaign'){
        const {minimumMs,rooms}=compile(req.params.arguments);
        text=JSON.stringify({minimumMs,rooms:rooms.length,status:'needs_playtest'});
      }else throw Error('unknown tool');
      result={content:[{type:'text',text}]};
    }else throw Error('method');
    console.log(JSON.stringify({jsonrpc:'2.0',id:req.id,result}));
  }catch(e){
    if(req?.id!=null)console.log(JSON.stringify({jsonrpc:'2.0',id:req.id,result:{isError:true,content:[{type:'text',text:e.message}]}}));
  }
}
