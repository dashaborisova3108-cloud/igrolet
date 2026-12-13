
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';
import { createCodexWorkshop } from './codex/workshop.mjs';
import { buildGame } from './codex/plan.mjs';
import { makeArtwork } from './codex/workshop-art.mjs';
import { getPublishedGame, isPublishedArtwork, publishGame } from './publications.mjs';
import { requireDraftHeroImage } from './hero-access.mjs';
import { readHeroPng } from './hero-storage.mjs';
import { artSlots } from '../web/src/workshop-sequence.ts';

const scene = (title, item, challenge) => ({
  title, background:'Коралловый риф с водорослями и твёрдой полкой', item,
  itemArt:'Светящийся предмет с гладкой поверхностью', target:'Коралловые ворота',
  targetArt:'Ворота из коралла с круглым медальоном', activated:'Проход открыт',
  action:'Открыть проход', start:'Найди предмет на рифе', carrying:'Подойди к воротам',
  completed:'На рифе снова светло', challenge,
});
const plan = {
  title:'Риф снова светится', heroName:'Оська', heroArt:'Дружелюбный оранжевый осьминог',
  platformArt:'Низкая каменная полка с кораллами', style:'Мягкая гуашь, бирюза и коралловые акценты',
  first:scene('Первый риф','Жемчужина','sequence'),
  second:scene('Глубокая бухта','Светящийся гребень','pairs'),
};
const idea = 'Осьминог хочет вернуть свет на риф';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const rectangle = (width,height,background) => sharp({create:{width,height,channels:4,background}}).png().toBuffer();

test('Codex workshop repairs only a rejected asset, keeps art through correction, and serves the saved game', async t => {
  const priorFetch = globalThis.fetch;
  const settings = { SUPABASE_URL:'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY:'test-only', IGROLET_MOD_PORT:'8787' };
  const oldSettings = Object.fromEntries(Object.keys(settings).map(key => [key,process.env[key]]));
  Object.assign(process.env,settings);
  t.after(() => {
    globalThis.fetch = priorFetch;
    Object.entries(oldSettings).forEach(([key,value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  });
  const drafts = new Map(), blobs = new Map(), artLinks = new Map(), published = new Map();
  let block = true;
  globalThis.fetch = async (target, options) => {
    const url = new URL(target);
    if (url.pathname === '/moderate') {
      const results = JSON.parse(options.body).fields.map(({path}) => ({
        path, decision:block && path === 'game.stages[1].title' ? 'rewrite' : 'allow',
      }));
      return Response.json({allowed:results.every(entry => entry.decision === 'allow'),results});
    }
    const filename = /^\/storage\/v1\/object\/hero-art\/(.+)\.png$/.exec(url.pathname);
    if (filename) {
      if (options.method === 'POST') {
        blobs.set(filename[1],options.body);
        return new Response(null,{status:201});
      }
      return new Response(blobs.get(filename[1]));
    }
    const value = key => url.searchParams.get(key)?.slice(3);
    const data = options.body ? JSON.parse(options.body) : null;
    if (url.pathname === '/rest/v1/drafts') {
      if (options.method === 'POST') {
        const row = {...data,id:randomUUID(),revision:1,updated_at:'2026-12-13'};
        drafts.set(row.id,row);
        return Response.json([row]);
      }
      if (url.searchParams.get('limit') === '0') return Response.json([]);
      const row = drafts.get(value('id'));
      return Response.json(row && row.edit_token_hash === value('edit_token_hash') ? [row] : []);
    }
    if (url.pathname === '/rest/v1/hero_assets') {
      if (options.method === 'POST') {
        if (!artLinks.has(data.draft_id)) artLinks.set(data.draft_id,new Set());
        artLinks.get(data.draft_id).add(data.hash);
        return Response.json([data]);
      }
      const owned = [...(artLinks.get(value('draft_id')) ?? [])];
      const requested = url.searchParams.get('hash');
      return Response.json(owned.filter(id => requested === 'eq.'+id || requested?.slice(4,-1).split(',').includes(id)).map(hash => ({hash})));
    }
    if (url.pathname === '/rest/v1/igrolet_publications') {
      if (data) {
        published.set(data.id,data);
        return Response.json([data]);
      }
      return Response.json([...published.values()].filter(row => !value('id') || row.id === value('id')));
    }
    throw new Error('Unplanned fetch: '+url.pathname);
  };

  const bg0 = await rectangle(960,480,'#107a82');
  const bg1 = await rectangle(960,480,'#274c75');
  const tile = await rectangle(120,100,'#e6b450');
  const atlas = await sharp({create:{width:900,height:600,channels:4,background:'#00000000'}})
    .composite(Array.from({length:6}, (_, i) => ({input:tile,left:(i%3)*300+90,top:Math.floor(i/3)*300+100})))
    .png().toBuffer();
  const revised = await rectangle(960,480,'#233c60');
  const drawCalls = [];
  let reviews = 0;
  const turn = async (prompt, options) => {
    if (options.draw) {
      drawCalls.push(prompt);
      return [bg0,bg1,atlas,revised][drawCalls.length - 1];
    }
    assert.ok(options.images?.length, 'the renderer must not be called for the story in hybrid mode');
    reviews++;
    assert.equal(options.images.length,2);
    for (const file of options.images) {
      const preview = await sharp(await readFile(file)).metadata();
      assert.equal(preview.width,960);
      assert.equal(preview.height,480);
    }
    return {issues:reviews === 1 ? [{slot:'background1',reason:'Подними линию пола'}] : []};
  };

  const key = 'a'.repeat(48);
  const privateWorkshop = createCodexWorkshop(key,{turn});
  assert.throws(() => privateWorkshop.start({idea},'wrong'), {code:'WORKSHOP_INVITE_REQUIRED'});
  let storyCalls = 0;
  const workshop = createCodexWorkshop(undefined,{turn,publicCreation:true,
    planStory:async ({idea:supplied}) => { assert.equal(supplied,idea); storyCalls++; return plan; }});
  const request = workshop.start({idea});
  assert.match(request.jobToken,/^[a-f0-9]{48}$/);
  assert.throws(() => workshop.get(request.jobId,'wrong'), {code:'JOB_NOT_FOUND'});
  let result;
  for (let i=0;i<200;i++) {
    result = workshop.get(request.jobId,request.jobToken);
    if (result.status === 'ready' || result.status === 'failed') break;
    await delay(15);
  }
  assert.equal(result.status,'ready',result.message);
  assert.equal(result.jobToken,undefined);
  assert.equal(reviews,2);
  assert.equal(storyCalls,1);
  assert.equal(drawCalls.length,4);
  assert.match(drawCalls[3],/Подними линию пола/);
  assert.equal(drafts.size,1);
  assert.equal(artLinks.get(result.access.draftId).size,new Set(Object.values(result.artwork)).size);
  assert.equal(result.artwork.background0,'/api/hero-art/'+hash(await sharp(bg0).flatten({background:'#152335'}).png().toBuffer())+'.png');
  assert.equal(result.artwork.background1,'/api/hero-art/'+hash(await sharp(revised).flatten({background:'#152335'}).png().toBuffer())+'.png');
  const {draftId,editToken} = result.access;
  await requireDraftHeroImage(draftId,editToken,result.artwork.background1);
  assert.ok((await readHeroPng(result.artwork.background1)).length > 0);
  assert.equal(Object.keys(result.artwork).length,artSlots.length);

  const game = structuredClone(result.game);
  game.hero.customSprite = result.artwork.hero;
  game.stages[0].background = result.artwork.background0;
  game.stages[1].background = result.artwork.background1;
  game.stages[0].item.image = result.artwork.item0;
  game.stages[1].item.image = result.artwork.item1;
  game.stages[0].platform.image = result.artwork.platform;
  game.stages[0].target.closedImage = game.stages[0].target.openImage = result.artwork.exit;
  game.stages[1].target.closedImage = game.stages[1].target.openImage = result.artwork.target;
  const input = {title:result.title,idea,themeId:null,authorNickname:'Лёт',game};
  await assert.rejects(publishGame(input,{draftId,token:editToken}),{code:'CONTENT_REWRITE'});
  assert.equal(published.size,0);
  const corrected = structuredClone(input);
  corrected.game.stages[1].title = 'Светлая бухта';
  block = false;
  const publication = await publishGame(corrected,{draftId,token:editToken});
  const snapshot = await getPublishedGame(publication.publishedGame.id);
  assert.equal(snapshot.game.stages[1].title,'Светлая бухта');
  assert.deepEqual(snapshot.game.stages.map(stage => stage.challenge),['sequence','pairs']);
  const revisedHash = result.artwork.background1.split('/').pop().replace('.png','');
  assert.ok(await isPublishedArtwork(snapshot.id,revisedHash));
  assert.equal(snapshot.game.stages[1].background,'/api/public-art/'+snapshot.id+'/'+revisedHash+'.png');
  assert.ok((await readHeroPng(result.artwork.background1)).equals(blobs.get(revisedHash)));

  let limitedCalls = 0;
  const economical = createCodexWorkshop(key,{
    planStory:async () => plan, manualArtReview:true, economicalArt:true,
    turn:async () => { limitedCalls++; return bg0; },
  });
  const queued = economical.start({idea},key);
  assert.equal(economical.start({idea},key).jobId,queued.jobId);
  let failed;
  for (let i=0;i<100;i++) {
    failed = economical.get(queued.jobId,key);
    if (failed.status === 'failed') break;
    await delay(15);
  }
  assert.equal(failed.status,'failed');
  assert.match(failed.message,/Автоповторы отключены/);
  assert.equal(failed.request,undefined);
  assert.equal(limitedCalls,1);
});

test('private demo allows manual review after three drawing calls and deterministic composition', async () => {
  const bg0 = await rectangle(960,480,'#107a82');
  const bg1 = await rectangle(960,480,'#274c75');
  const tile = await rectangle(120,100,'#e6b450');
  const atlas = await sharp({create:{width:900,height:600,channels:4,background:'#00000000'}})
    .composite(Array.from({length:6}, (_, i) => ({input:tile,left:(i%3)*300+90,top:Math.floor(i/3)*300+100})))
    .png().toBuffer();
  const draws = [bg0,bg1,atlas];
  const steps = [];
  const art = await makeArtwork(plan,buildGame(plan,idea),{
    signal: AbortSignal.timeout(10_000), progress: label => steps.push(label), manualArtReview:true,
    turn: async (_prompt, options) => {
      assert.equal(options.draw,true);
      assert.ok(draws.length);
      return draws.shift();
    },
  });
  assert.equal(draws.length,0);
  assert.deepEqual(Object.keys(art).sort(), artSlots.map(([slot]) => slot).sort());
  assert.ok(steps.includes('Собираем сцены для ручной проверки'));
  assert.throws(() => createCodexWorkshop(undefined,{publicCreation:true,manualArtReview:true}), /только в закрытом демо/);
});

test('rejects repeated scenes before drawing anything', () => {
  const duplicate = {...plan, second:{...plan.second,item:plan.first.item}};
  assert.throws(() => buildGame(duplicate,idea),/разные сцены/);
});

test('economical artwork makes exactly two drawing calls and does not ask Codex for review', async () => {
  const bg0 = await rectangle(960,480,'#107a82');
  const bg1 = await rectangle(960,480,'#274c75');
  const board = await sharp({create:{width:960,height:960,channels:4,background:'#00000000'}})
    .composite([{input:bg0,top:0,left:0},{input:bg1,top:480,left:0}]).png().toBuffer();
  const tile = await rectangle(120,100,'#e6b450');
  const atlas = await sharp({create:{width:900,height:600,channels:4,background:'#00000000'}})
    .composite(Array.from({length:6}, (_, i) => ({input:tile,left:(i%3)*300+90,top:Math.floor(i/3)*300+100})))
    .png().toBuffer();
  const calls = [];
  const art = await makeArtwork(plan,buildGame(plan,idea),{
    signal: AbortSignal.timeout(10_000), progress: () => {}, manualArtReview:true, economicalArt:true,
    turn: async (prompt, options) => {
      assert.equal(options.draw,true);
      assert.equal(options.schema,undefined);
      calls.push(prompt);
      assert.ok(calls.length <= 2);
      assert.equal(options.images?.length ?? 0,calls.length - 1);
      return calls.length === 1 ? board : atlas;
    },
  });
  assert.equal(calls.length,2);
  assert.deepEqual(Object.keys(art).sort(), artSlots.map(([slot]) => slot).sort());
  assert.deepEqual([...await sharp(art.background0).extract({left:10,top:10,width:1,height:1}).removeAlpha().raw().toBuffer()],[16,122,130]);
  assert.deepEqual([...await sharp(art.background1).extract({left:10,top:10,width:1,height:1}).removeAlpha().raw().toBuffer()],[39,76,117]);
  let failedCalls = 0;
  await assert.rejects(makeArtwork(plan,buildGame(plan,idea),{
    signal: AbortSignal.timeout(10_000), progress: () => {}, manualArtReview:true, economicalArt:true,
    turn: async () => ++failedCalls === 1 ? board : bg0,
  }), {code:'WORKSHOP_ART_INCOMPLETE'});
  assert.equal(failedCalls,2);
});
