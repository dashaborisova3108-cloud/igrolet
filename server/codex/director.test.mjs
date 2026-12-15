import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleDirector} from './director.mjs';
import {validDirector, worlds, waypoint} from '../../shared/director.ts';
import {validateWalkGame} from '../../shared/walk/validate-walk-game.ts';
import {flatFallback} from './flat-fallback.mjs';
import {runCodex} from './run.mjs';

const fixture = {
  format:'director-v1',title:'Сад колокольчиков',goal:'Найди семена у старого дуба, посади их на клумбе и полей, чтобы вырастить редкий цветок.',
  hero:{name:'Кот',shape:'cat',fur:'#D58948',accent:'#FFF1C9'},world:'garden',
  chapters:[0,1,2].map((n)=>({title:'Полянка '+n,tasks:[
    {kind:'search',name:'Клумба',hint:'Осмотри клумбу'},
    {kind:'collect',name:'Семя',hint:'Возьми семя'},
    {kind:'deliver',name:'Грядка',hint:'Посади семя'},
    {kind:'activate',name:'Полив',hint:'Включи полив'}
  ]})),win:'Цветок раскрылся'
};
test('all worlds produce a valid saved game with the original director route',()=>{
  for(const world of worlds) {
    const plan={...fixture,world};
    assert.ok(validDirector(plan));
    const game=assembleDirector(plan);
    assert.deepEqual(game.director,plan);
    assert.equal(game.goal,plan.goal);
    assert.ok(validateWalkGame(game).ok);
  }
});
test('rejects impossible inventory and invalid chapters',()=>{
  const bad=structuredClone(fixture);
  bad.chapters[0].tasks[1].kind='visit';
  assert.equal(validDirector(bad),false);
  assert.throws(()=>assembleDirector(bad));
  assert.equal(validDirector({...fixture,chapters:[]}),false);
});
test('all interaction points are distinct and inside the playable area',()=>{
  const p=[0,1,2,3].map(i=>waypoint(i));
  assert.equal(new Set(p.map(({x,z})=>x+','+z)).size,4);
  assert.ok(p.every(({x,z})=>Math.abs(x)<19 && Math.abs(z)<16));
});
test('offline fallback creates playable side-scroller plans for different ideas',()=>{
  for(const idea of ['Робот чинит часы на вокзале','Кот ищет цветок в саду',
    'Пингвин исследует ледяную обсерваторию','Осьминог зажигает маяк в море',
    'Мишка печёт пряники']) {
    const plan=flatFallback({idea});
    assert.equal(plan.format,'director-flat-v1');
    assert.ok(validDirector(plan));
    assert.ok(validateWalkGame(assembleDirector(plan)).ok);
  }
});
