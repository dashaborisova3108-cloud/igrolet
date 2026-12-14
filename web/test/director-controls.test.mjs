import test from 'node:test';
import assert from 'node:assert/strict';
import {DirectorClock,DirectorControls,keyboardControl,stickInput} from '../src/director-controls.ts';

test('WASD and arrows have independent keyboard releases',()=>{
 const input=new DirectorControls();
 assert.equal(keyboardControl('KeyD'),'ArrowRight');
 input.set('keyboard:KeyD',['ArrowRight']);
 input.set('keyboard:ArrowRight',['ArrowRight']);
 assert.equal(input.take().x,1);
 input.set('keyboard:KeyD',[]);
 assert.equal(input.take().x,1);
 input.set('keyboard:ArrowRight',[]);
 assert.deepEqual(input.take(),{x:0,y:0,a:false});
});
test('a short touch reaches one simulation step and holding stays active',()=>{
 const input=new DirectorControls();
 input.set('touch:4',['Space']);
 input.set('touch:4',[]);
 assert.equal(input.take().a,true);
 assert.equal(input.take().a,false);
 input.set('touch:8',['Space']);
 for(let i=0;i<5;i++)assert.equal(input.take().a,true);
 input.clear();
 assert.equal(input.take().a,false);
});
test('moving joystick sectors does not carry a stale turn; grid touch is dominant-axis only',()=>{
 const input=new DirectorControls();
 const first=stickInput(.4,-1,true),second=stickInput(.98,.64,true);
 assert.deepEqual(first.controls,['ArrowUp']);
 assert.deepEqual(second.controls,['ArrowRight']);
 input.set('stick',first.controls);
 input.set('stick',second.controls);
 assert.deepEqual(input.take(true),{x:1,y:0,a:false});
 input.set('stick',[]);
 assert.deepEqual(input.take(true),{x:0,y:0,a:false});
});
test('a fresh direction beats a released opposite tap and grid keyboard does not move diagonally',()=>{
 const input=new DirectorControls();
 input.set('keyboard:KeyA',['ArrowLeft']);
 input.set('keyboard:KeyA',[]);
 input.set('keyboard:KeyD',['ArrowRight']);
 input.set('keyboard:KeyW',['ArrowUp']);
 assert.deepEqual(input.take(true),{x:0,y:1,a:false});
 assert.deepEqual(input.take(false),{x:1,y:1,a:false}); // legacy programs retain discrete diagonals
});
test('an idle edge samples at most 45ms early and consumes the upcoming quantum',()=>{
 const clock=new DirectorClock();
 assert.equal(clock.tick(0),true);
 assert.equal(clock.tick(54,true),false);
 assert.equal(clock.tick(55,true),true);
 assert.equal(clock.tick(100),false);
 assert.equal(clock.tick(154,true),false);
 assert.equal(clock.tick(155,true),true);
 assert.equal(clock.tick(200),false);
 assert.equal(clock.tick(300),true);
});
test('throttled frame executes one step, not a burst and pause can clear the deadline',()=>{
 const clock=new DirectorClock();
 assert.equal(clock.tick(1),true);
 assert.equal(clock.tick(5020),true);
 assert.equal(clock.tick(5020),false);
 assert.equal(clock.tick(5080),false);
 assert.equal(clock.tick(5120),true);
 clock.reset();
 assert.equal(clock.tick(20000),true);
 assert.equal(clock.tick(20002),false);
});
