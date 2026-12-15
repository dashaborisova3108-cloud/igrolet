import test from 'node:test';
import assert from 'node:assert/strict';
import {selectAssets,inferGenre} from './asset-resolver.mjs';
import {selectedSchema} from './director.mjs';
import {validAssetSelection,characters,textureLibrary} from '../../shared/asset-library.ts';
import {combatTurn,scrambled,wordFor,worldWords,voxelBlueprint,blockTypes} from '../../shared/genre-rules.ts';

test('ideas select distinct genres and licensed assets',()=>{
  const cases=[
    ['Котёнок заботится о драконе в саду','care','cat','garden'],
    ['Лягушка сортирует пары в лесу','matching','frog','forest'],
    ['Робот строит дом из блоков в городе','craft','robot','city'],
    ['Лисёнок угадывает слово на Марсе','words','fox','space'],
    ['Дракон исследует горы','explore','dragon','mountains']
  ];
  for(const [idea,genre,heroAsset,world] of cases){
    const selection=selectAssets({idea,id:'a'});
    assert.equal(inferGenre(idea),genre);
    assert.equal(selection.heroAsset,heroAsset);
    assert.equal(selection.world,world);
    assert.ok(validAssetSelection(heroAsset,selection.textureId));
    assert.ok(characters[heroAsset].file && textureLibrary[selection.textureId].color);
    assert.deepEqual(selectedSchema(selection).properties.genre.enum,[genre]);
  }
});
test('combat and word challenges have reachable wins',()=>{
  let state={hp:100,enemy:90,potions:3,guarding:false};
  for(let i=0;i<3;i++) state=combatTurn(state,'attack');
  assert.equal(state.enemy,0); assert.ok(state.hp>0);
  for(const world of Object.keys(worldWords)){
    const word=wordFor(world,1,2);
    assert.equal(scrambled(word).sort().join(''),[...word].sort().join(''));
  }
});
test('voxel recipes use available blocks and vary by chapter',()=>{
  const patterns=[0,1,2].map(voxelBlueprint);
  assert.equal(new Set(patterns.map(p=>JSON.stringify(p))).size,3);
  for(const p of patterns) {
    assert.equal(p.length,9);
    for(const type of blockTypes) assert.ok(Math.ceil(p.filter(x=>x===type).length/3)<=3);
  }
});
