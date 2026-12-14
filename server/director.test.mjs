import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verify} from './studio/probe.mjs';
const logic=`let a=0;
function bot(){return{x:1,y:0,a:a%(15+level)===0}}
function step(dt,u){if(u.a===(a%(15+level)===0))a+=u.x;return a/750}
function frame(){return{eye:[0,0,-10],look:[0,0,0],objects:Array(8).fill(['box',a,0,0,1,1,1,'#993344',0,0,0])}}`;
const check=program=>verify({chapters:Array(12),program});
test('director replays inputs independently and separates simulated time',async()=>{
 const report=await check(logic);assert.equal(report.activeSteps,9000);assert.equal(report.realTimeVerified,false);
});
test('reject automatic, short, broken and cheating games',async()=>{
 await assert.rejects(check(logic.replace('return a/750','return 1')),/idle/);
 await assert.rejects(check(logic.replace('750','300')),/7200/);
 await assert.rejects(check(logic.replace('box','script')),/bad object/);
 await assert.rejects(check(logic.replace('return{x','if(a===0)a=735;return{x')),/diverged/);
});
test('VM has no access to the host and stops infinite loops',async()=>{
 await assert.rejects(check('process.exit();'+logic),/process/);
 await assert.rejects(check('while(true){}'+logic),/interrupted/);
});
test('Reject padding, duplicate solutions and decorative action',async()=>{
 await assert.rejects(check(logic.replace('750','1000')),/Too long/);
 await assert.rejects(check(logic.replaceAll('15+level','15')),/identical chapter/);
 await assert.rejects(check(logic.replace('if(u.a===(a%(15+level)===0))','')),/Action button/);
 await assert.rejects(check(logic.replaceAll('15+level','300')),/identical input/);
});
test('Reject excess geometry or materials before offering the game',async()=>{
 await assert.rejects(check(logic.replace('Array(8)','Array(181)')),/object count/);
 await assert.rejects(check(logic.replace("'#993344'","'#'+a.toString(16).padStart(6,'0')").replace('a/750','a/2200')),/colours/);
});
