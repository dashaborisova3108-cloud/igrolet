import test from 'node:test';
import assert from 'node:assert/strict';
import {validateVisual,textureInfo,sceneArtReport} from '../../shared/director-presentation.mjs';
import {linkFrameObjects,cameraClearance,turnBetween} from '../src/director-motion.mjs';
const v={style:'storybook',texture:'stone',surface:'floor',hero:'hero',priority:['lamp'],models:[],movement:'grid'};
test('support surface, hero and target references must name real distinct assets',()=>{
 const names=['floor','hero','lamp'].map(name=>({name}));
 assert.doesNotThrow(()=>validateVisual(v,names));
 for(const bad of [{...v,surface:'gone'},{...v,surface:'hero'},{...v,priority:['hero']},{...v,models:['ToyCar']}])
  assert.throws(()=>validateVisual(bad,names));
 assert.throws(()=>validateVisual({...v,models:['Fox']},[...names,{name:'Fox'}]));
});
test('licensed texture source and authored fallback are distinguished',()=>{
 assert.equal(textureInfo('snow').license,'CC0-1.0');assert.equal(textureInfo('arbitrary'),null);
 assert(sceneArtReport(undefined,[]).fallbacks.length);
});
const o=(kind,x,color='#abcdef')=>[kind,x,1,0,1,1,1,color,0,0,0];
test('reordering does not steal static objects; unique grid hero interpolates a full cell',()=>{
 const previous={objects:[o('tile',0),o('tile',1),o('hero',0)]};
 const now={objects:[o('hero',1),o('tile',1),o('tile',0)]};
 const linked=linkFrameObjects(now,previous);
 assert.equal(linked[0],previous.objects[2]);assert.equal(linked[1],previous.objects[1]);assert.equal(linked[2],previous.objects[0]);
 const far=linkFrameObjects({objects:[o('hero',8)]},previous);assert.equal(far[0],undefined);
});
test('camera lift is finite, bounded and does not move simulation objects',()=>{
 const frame={eye:[0,2,8],look:[0,1,0],objects:[o('hero',0),['wall',0,2,4,4,5,1,'#aaaaaa',0,0,0]]};
 const snapshot=JSON.stringify(frame);
 const lift=cameraClearance(frame,'hero',new Set());
 assert(lift>=0&&lift<=3.2);assert.equal(JSON.stringify(frame),snapshot);
 assert(Math.abs(Math.abs(turnBetween(3.12,-3.12,.5))-Math.PI)<.04);
});
