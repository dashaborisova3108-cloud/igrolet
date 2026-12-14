import {checkTrail} from './trail.mjs';
import {check} from "./director.mjs";
import {compileTrip} from "./expedition.mjs";
import {readFileSync,statSync} from "node:fs";
import {unzipSync,strFromU8} from 'fflate';
import {compile,model} from './compiler.mjs';
import {saveProject} from './package.mjs';
// Rebuild maps and use locally approved originals. Never extract user files.
const file=process.argv[2];
if(!file||statSync(file).size>150000000)throw Error('Provide a Studio ZIP up to 150 MB');
const files=unzipSync(readFileSync(file),{filter:f=>['manifest.json','design.json'].includes(f.name)&&f.originalSize<=65536});
const manifest=JSON.parse(strFromU8(files['manifest.json']));
const plan=JSON.parse(strFromU8(files['design.json']));
if(manifest.format!=='igrolet-studio-v1'||manifest.model!==model)throw Error('Unsupported project');
const game=manifest.kind==='trail'?await checkTrail(plan):manifest.kind==='director'?await check(plan,true):(manifest.kind==="expedition"?compileTrip:compile)(plan,plan.dimension+' '+(plan.style==='illustrated'?'рисованный':'реализм'));
if(game.id!==manifest.id)throw Error('Version mismatch');
saveProject(game);
console.log('/?studio='+game.id);
