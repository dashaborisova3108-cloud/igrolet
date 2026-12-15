import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { workshopText } from '../../shared/workshop-text.ts';
import { validateWalkGame } from '../../shared/walk/validate-walk-game.ts';
import { ApiError } from '../hero-errors.mjs';
import { moderatePublication } from '../moderation.mjs';
import { unsafe } from './blueprint.mjs';
import { databaseRequest } from '../supabase.mjs';
import { readHeroPng } from '../hero-storage.mjs';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const catalogFile = fileURLToPath(new URL('../.local/publications.sqlite', import.meta.url));

function send(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Нужен JSON.');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 65536) throw new ApiError(413, 'REQUEST_TOO_LARGE', 'Запрос слишком большой.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {}
  throw new ApiError(400, 'INVALID_JSON', 'Проверь данные игры.');
}

function text(value, limit, path) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || unsafe(value) || /[<>]/.test(value)) {
    const err = new ApiError(422, 'CONTENT_REWRITE', 'Переформулируй отмеченное поле.');
    err.fields = [{path, message:'Убери ссылки и контакты. Длина текста до ' + limit + ' знаков.'}];
    throw err;
  }
  return value.trim();
}

async function snapshot(body, api) {
  const {jobId, themeId, edits} = body;
  if (typeof jobId !== 'string' || !uuid.test(jobId) ||
      (themeId !== null && (typeof themeId !== 'string' || !/^[a-z0-9_-]{1,60}$/i.test(themeId)))) {
    throw new ApiError(400, 'INVALID_REQUEST', 'Открой готовую игру из мастерской.');
  }
  const title = text(body.title, 60, 'title');
  const idea = text(body.idea, 2000, 'idea');
  const authorNickname = text(body.authorNickname, 20, 'authorNickname');
  // Use only the game assembled by the worker. Clients submit editable strings.
  const reply = await fetch(api + '/api/jobs/' + jobId, {signal:AbortSignal.timeout(8000)});
  if (!reply.ok) throw new ApiError(404, 'JOB_NOT_FOUND', 'Открой игру в мастерской заново.');
  const {game, status} = await reply.json();
  const plan = game?.projectGame ?? game?.director ?? game?.tableGame;
  if (status !== 'ready' || !plan) throw new ApiError(422, 'INVALID_GAME', 'Игра ещё не готова.');
  const fields = [{path:'title', text:title}, {path:'idea', text:idea}, {path:'authorNickname', text:authorNickname}];
  for (const field of workshopText(game)) {
    const value = text(edits?.[field.path] ?? field.text, field.limit, field.path);
    field.set(value);
    fields.push({path:field.path, text:value});
  }
  game.title = plan.title = title;
  game.goal = plan.goal;
  if (game.director) game.hero.name = plan.hero.name;
  if (!validateWalkGame(game).ok) throw new ApiError(422, 'INVALID_GAME', 'Проверь задания и слова игры.');
  await moderatePublication(fields);
  if (existsSync(new URL('../.local/covers/' + jobId + '.png', import.meta.url))) {
    game.cover = {image:'/api/covers/' + jobId + '.png'};
  }
  return {title, idea, themeId, authorNickname, heroName:game.hero.name, game};
}

function localStore(file) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS publications (id TEXT PRIMARY KEY, digest TEXT UNIQUE, snapshot TEXT NOT NULL)');
  const get = db.prepare('SELECT snapshot FROM publications WHERE id = ?');
  const list = db.prepare('SELECT snapshot FROM publications ORDER BY rowid DESC');
  const insert = db.prepare('INSERT INTO publications VALUES (?, ?, ?) ON CONFLICT(digest) DO NOTHING');
  const byDigest = db.prepare('SELECT snapshot FROM publications WHERE digest = ?');
  return {
    list: () => list.all().map(row => JSON.parse(row.snapshot)),
    get(id) {
      const row = get.get(id);
      return row && JSON.parse(row.snapshot);
    },
    save(saved, digest) {
      const publishedGame = {...saved, id:randomUUID(), publishedAt:new Date().toISOString()};
      insert.run(publishedGame.id, digest, JSON.stringify(publishedGame));
      return JSON.parse(byDigest.get(digest).snapshot);
    },
    close: () => db.close(),
  };
}

export function supabaseStore(request = databaseRequest) {
  const table = 'igrolet_publications';
  async function get(id) {
    const rows = await request(table, {query:{select:'snapshot', id:'eq.' + id, limit:1}});
    return rows[0]?.snapshot;
  }
  return {
    get,
    async list() {
      const rows = await request(table, {query:{select:'snapshot', order:'published_at.desc,id.desc', limit:40}});
      return rows.map(row => row.snapshot);
    },
    async save(saved, digest) {
      // UUIDv8 from the snapshot hash keeps retries idempotent across restarts.
      const id = [digest.slice(0,8), digest.slice(8,12), '8' + digest.slice(13,16),
        'a' + digest.slice(17,20), digest.slice(20,32)].join('-');
      const publishedAt = new Date().toISOString();
      const rows = await request(table, {
        method:'POST', ignoreDuplicates:true, query:{select:'snapshot'},
        body:{id, published_at:publishedAt, snapshot:{...saved,id,publishedAt}, art_hashes:[]},
      });
      const result = rows[0]?.snapshot ?? await get(id);
      if (result?.id !== id) throw new ApiError(503, 'PUBLICATION_STORAGE_UNAVAILABLE', 'Не удалось подтвердить публикацию.');
      return result;
    },
  };
}

export function reviewCatalog({api, publicOrigin, createKey, file}) {
  const cloud = !file && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const store = cloud ? supabaseStore() : localStore(file ?? catalogFile);
  const previous = cloud && existsSync(catalogFile) ? localStore(catalogFile) : null;
  async function handle(req, res, next) {
    const path = new URL(req.url, 'http://localhost').pathname;
    const art = /^\/api\/public-art\/([a-f0-9-]{36})\/([a-f0-9]{64})\.png$/.exec(path);
    if (cloud && art && uuid.test(art[1]) && ['GET', 'HEAD'].includes(req.method)) {
      const rows = await databaseRequest('igrolet_publications', {
        query:{select:'id', id:'eq.' + art[1], art_hashes:'cs.{' + art[2] + '}', limit:1},
      });
      if (!rows.length) throw new ApiError(404, 'ARTWORK_NOT_FOUND', 'Картинка не найдена.');
      const png = await readHeroPng('/api/hero-art/' + art[2] + '.png');
      res.writeHead(200, {'Content-Type':'image/png', 'Content-Length':png.length,
        'Cache-Control':'public, max-age=3600', 'X-Content-Type-Options':'nosniff'});
      return res.end(req.method === 'HEAD' ? undefined : png);
    }
    if (req.method === 'GET' && path === '/api/games') {
      const games = await store.list();
      if (previous) {
        const ids = new Set(games.map(game => game.id));
        games.push(...previous.list().filter(game => !ids.has(game.id)));
        games.sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
      }
      return send(res, 200, {games});
    }
    const id = path.slice('/api/games/'.length);
    if (req.method === 'GET' && path.startsWith('/api/games/') && uuid.test(id)) {
      const publishedGame = await store.get(id) ?? previous?.get(id);
      if (!publishedGame) throw new ApiError(404, 'GAME_NOT_FOUND', 'Игра не найдена.');
      return send(res, 200, {publishedGame});
    }
    if (req.method !== 'POST' || !['/api/games/generate','/api/games/publish'].includes(path)) return next();
    if (req.headers.origin !== publicOrigin) throw new ApiError(403, 'ORIGIN_NOT_ALLOWED', 'Открой мастерскую по общей ссылке.');
    const body = await readJson(req);
    if (path === '/api/games/generate') {
      const idea = text(body.idea, 2000, 'idea');
      await moderatePublication([{path:'idea', text:idea}]);
      const response = await fetch(api + path, {
        method:'POST', headers:{'Content-Type':'application/json','X-Igrolet-Create':createKey},
        body:JSON.stringify({idea, themeId:body.themeId}), signal:AbortSignal.timeout(10000),
      });
      return send(res, response.status, await response.json());
    }
    const saved = await snapshot(body, api);
    const digest = createHash('sha256').update(JSON.stringify(saved)).digest('hex');
    send(res, 201, {publishedGame:await store.save(saved, digest)});
  }
  return {
    name:'igrolet-review-catalog',
    configurePreviewServer(server) {
      server.httpServer?.once('close', () => {
        previous?.close();
        store.close?.();
      });
      server.middlewares.use((req,res,next) => {
        handle(req,res,next).catch(err => {
          const known = err instanceof ApiError;
          const status = known ? err.status : 503;
          send(res, status, {error:{
            code:known ? err.code : 'WORKSHOP_UNAVAILABLE', retryable:status >= 500,
            message:known ? err.message : 'Мастерская временно недоступна.', fields:known ? err.fields : undefined,
          }});
        });
      });
    },
  };
}
