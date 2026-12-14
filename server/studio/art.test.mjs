import {test} from 'node:test';
import assert from 'node:assert/strict';
import {material} from './material.mjs';
import {checkFrame} from '../../shared/director.ts';
test('material requests stay on the Poly Haven CDN and reject invalid responses',async()=>{
 let calls=0;
 const request=async(url,opt)=>{
   calls++;
   assert.equal(new URL(url).hostname,'dl.polyhaven.org');
   assert.equal(opt.redirect,'error');
   return new Response('not an image');
 };
 for(const name of ['../test','https://invalid','tile?s','asphalt_02'])assert.equal(await material(name,request),undefined);
 assert.equal(calls,1);
});
test('hybrid scenes enforce model and instance limits',()=>{
 const frame=n=>({eye:[0,1,-1],look:[0,0,0],objects:Array.from({length:n},()=>['ToyCar',0,0,0,1,1,1,'#ffeeee',0,0,0])});
 assert.doesNotThrow(()=>checkFrame(frame(8),['ToyCar','Dune']));
 assert.throws(()=>checkFrame(frame(13),['ToyCar','Dune']),/too many GLB/);
 assert.throws(()=>checkFrame(frame(8),['Dune']),/bad object/);
});
