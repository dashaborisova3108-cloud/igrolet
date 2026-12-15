import test from 'node:test';
import assert from 'node:assert/strict';
import {tableKind,tableFallback,validTablePlan,randomBoard,findMatches,hasMove,adjacent,swapTiles,refillBoard,placeLayer} from '../../shared/table-game.ts';
import {resolveIntent} from './intent.mjs';
import {assembleAny} from './director.mjs';
import {validateWalkGame} from '../../shared/walk/validate-walk-game.ts';
import {tableSchema,checkTable} from './table.mjs';

test('table ideas launch their own games without a director hero',()=>{
  for(const [idea,kind] of [['сборать пирамидку','stack'],['три в ряд с камнями','match3'],['слова из букв','words']]){
    assert.equal(tableKind(idea),kind);
    const plan=tableFallback(kind,'garden');
    assert.ok(validTablePlan(plan));checkTable(plan,tableSchema(kind,'garden'));
    const game=assembleAny(plan);
    assert.equal(game.director,undefined);assert.equal(game.tableGame.kind,kind);
    assert.ok(validateWalkGame(game).ok);
    assert.equal(validateWalkGame({...game,tableGame:{...plan,rounds:[]}}).ok,false);
  }
  assert.equal(tableKind('Кот исследует лес'),null);
  assert.equal(tableKind('хочу поиграть в слова'),'words');
});
test('model-selected action takes precedence and an offline request keeps its playable mechanic',async()=>{
  const signal=new AbortController().signal;
  const idea='кот исследует волшебные камни';
  const planned=await resolveIntent({idea},signal,async(job)=>{assert.equal(job.idea,idea);
    return {plan:{action:'swap_adjacent_tiles',actorIcon:'🐈',targetIcon:'💎'}};});
  assert.equal(planned.kind,'match3');
  for(const [text,kind] of [['соединять буквы пальцем','words'],['хочу кроссворд','crossword'],
    ['кот ловит бабочек','catch'],['поменять соседние камни, чтобы собрать линию','match3'],['посетить замок','explore']]){
    assert.equal((await resolveIntent({idea:text},signal,async()=>{throw Error('offline')})).kind,kind);
  }
  const crossword=tableFallback('crossword','forest');
  assert.ok(validTablePlan(crossword));
  assert.equal(validTablePlan({...crossword,rounds:['ЛИС','РОТ','МУХА'].map(word=>({word,title:'Сетка',hint:'Вопрос'}))}),false);
});
test('boards start without matches and always have a legal swap',()=>{
  for(let i=0;i<200;i++){
    const board=randomBoard();
    assert.equal(findMatches(board).length,0);assert.ok(hasMove(board));
    const next=refillBoard(board,[0,1,2]);assert.equal(next.length,36);
  }
  assert.equal(adjacent(5,6),false);assert.equal(adjacent(5,11),true);
  assert.deepEqual(swapTiles([1,2],0,1),[2,1]);
});
test('stack snaps, trims and rejects misses',()=>{
  const base={x:.5,w:.6};
  assert.deepEqual(placeLayer(base,{x:.51,w:.6}),base);
  assert.ok(placeLayer(base,{x:.7,w:.6}).w<base.w);
  assert.equal(placeLayer({x:.1,w:.1},{x:.9,w:.1}),null);
});
