import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkLibrary} from './originality.mjs';
import {verify} from './probe.mjs';
const a={name:'plume',profile:[[-.5,0,0,0,0],[-.2,.2,.3,0,0],[.2,.11,.11,0,0],[.5,0,0,0,0]],lobes:0,twist:0,ripple:0};
const b={...a,name:'wave',accent:'#ffffff',twist:1};
test('Recolouring and renaming a saved form does not make it original',t=>{
 const dir=mkdtempSync(join(tmpdir(),'ig-art-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 writeFileSync(join(dir,'a'.repeat(64)+'.json'),JSON.stringify({kind:'director',design:{meshes:[a],program:"previous"}}));
 assert.throws(()=>checkLibrary({meshes:[b]},dir),/wave/);
 const newShape={...b,lobes:4,ripple:.2};
 checkLibrary({meshes:[newShape]},dir);
 assert.throws(()=>checkLibrary({meshes:[newShape],program:" previous "},dir),/Repeated game/);
});
test('Reject duplicate silhouettes and empty shapes before execution',async()=>{
 await assert.rejects(verify({meshes:[a,b]}),/Repeated silhouette/);
 await assert.rejects(verify({meshes:[{...a,profile:[]}]}),/empty profile/);
});
