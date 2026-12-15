import { DatabaseSync } from 'node:sqlite';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { digest } from './assemble.mjs';
import { assembleAny } from './director.mjs';
import { unsafe } from './blueprint.mjs';
import { assembleRoute, yodaRouteTheme } from './space-route.mjs';

const leaseMs=60_000, maxAttempts=2, deadline=15*60_000;
function problem(status,code,message) {throw Object.assign(new Error(message),{status,code});}
function authenticate(value,secret) {
  const given=Buffer.from(value || ''),expected=Buffer.from(secret);
  if(given.length!==expected.length || !timingSafeEqual(given,expected))
    problem(401,'UNAUTHORIZED','Для создания игры открой личную ссылку с компьютера.');
}
export function createQueue({file,workerKey,createKey,onReady,now=Date.now}) {
  if(!workerKey || workerKey.length<32 || !createKey || createKey.length<24 || workerKey===createKey)
    throw Error('Set separate IGROLET_WORKER_KEY (32+) and IGROLET_CREATE_KEY (24+)');
  if(file!==':memory:') mkdirSync(dirname(file),{recursive:true});
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, created INTEGER NOT NULL, idea TEXT, theme TEXT,
      status TEXT NOT NULL DEFAULT 'queued', attempt INTEGER NOT NULL DEFAULT 0,
      lease TEXT, expires INTEGER, game TEXT, checksum TEXT, design TEXT
    );
    CREATE INDEX IF NOT EXISTS waiting ON jobs(status,created);`);
  const sql=(q,...args)=>db.prepare(q).run(...args);
  const row=(q,...args)=>db.prepare(q).get(...args);
  function expire(t) {
    sql(`UPDATE jobs SET status='failed',idea=NULL,lease=NULL WHERE
      (status IN ('queued','running') AND created<=?) OR
      (status='running' AND expires<=? AND attempt>=?)`, t-deadline,t,maxAttempts);
    sql("UPDATE jobs SET status='queued',lease=NULL WHERE status='running' AND expires<=?",t);
    sql("DELETE FROM jobs WHERE status='failed' AND created<?",t-86400000);
  }
  function handle(method,path,headers,body={}) {
    const t=now();
    if(method==='POST' && path==='/api/games/generate') {
      authenticate(headers['x-igrolet-create'],createKey);
      if(typeof body?.idea!=='string' || !body.idea.trim() || body.idea.length>2000 ||
        (body.themeId!==undefined && (typeof body.themeId!=='string'|| !/^[a-z0-9_-]{1,60}$/i.test(body.themeId))) || unsafe(body.idea))
        problem(400,'INVALID_REQUEST','Расскажи о герое и цели без контактов и ссылок.');
      expire(t);
      if(row("SELECT count(*) n FROM jobs WHERE status IN ('queued','running')").n>=8 ||
          row("SELECT count(*) n FROM jobs WHERE created>?",t-3600000).n>=30)
        problem(429,'BUSY','Слишком много заявок. Попробуй позже.');
      const id=randomUUID();
      sql("INSERT INTO jobs(id,created,idea,theme) VALUES(?,?,?,?)",id,t,body.idea.trim(),body.themeId??null);
      return [202,{jobId:id,status:'queued'}];
    }
    const lookup=path.match(/^\/api\/jobs\/([a-f0-9-]{36})(\/game\.json|\/design\.json)?$/);
    if(method==='GET' && lookup) {
      expire(t);
      const job=row('SELECT status,attempt,game,design,checksum FROM jobs WHERE id=?',lookup[1]);
      if(!job || (lookup[2] && job.status!=='ready')) problem(404,'NOT_FOUND','Игра пока недоступна.');
      if(lookup[2]) return [200,JSON.parse(lookup[2]==='/game.json'?job.game:job.design)];
      if(job.status==='ready') return [200,{status:'ready',game:JSON.parse(job.game),sha256:job.checksum}];
      if(job.status==='failed' && job.design==='NO_LICENSED_BACKGROUNDS')
        return [200,{status:'failed',message:'Не нашлись два подходящих фона с открытой лицензией. Попробуй назвать место точнее.'}];
      return [200,{status:job.status,attempt:job.attempt}];
    }
    if(method!=='POST' || !path.startsWith('/api/worker/')) problem(404,'NOT_FOUND','Адрес не найден.');
    authenticate(headers.authorization,'Bearer '+workerKey);
    expire(t);
    if(path==='/api/worker/claim') {
      const job=row(`UPDATE jobs SET status='running',attempt=attempt+1,lease=?,expires=?
        WHERE id=(SELECT id FROM jobs WHERE status='queued' ORDER BY created LIMIT 1)
        RETURNING id,idea,theme AS themeId,attempt,lease`,randomUUID(),t+leaseMs);
      if(job){
        // Only mechanic identifiers cross job boundaries.
        job.recent=db.prepare("SELECT design FROM jobs WHERE status='ready' ORDER BY created DESC LIMIT 10").all().flatMap(({design})=>{
          const p=JSON.parse(design);
          if(p?.kind==='story')return [p.rounds.map(r=>r.play.move).join('/')];
          if(p?.chapters && p.genre)return [p.chapters.flatMap(c=>c.tasks.map(t=>t.kind)).join('/')];
          return p?.kind?[p.kind]:[];
        });
      }
      return [200,{job:job??null}];
    }
    const match=path.match(/^\/api\/worker\/([a-f0-9-]{36})\/(heartbeat|complete|fail)$/);
    if(!match) problem(404,'NOT_FOUND','Адрес не найден.');
    const [,id,op]=match;
    const job=row("SELECT lease,attempt,status,checksum,theme,idea FROM jobs WHERE id=?",id);
    if(op==='complete' && job?.status==='ready' && job.checksum===body?.sha256 && job.lease===body?.lease)
      return [200,{ok:true}];
    if(!job || job.status!=='running'||job.lease!==body?.lease) problem(409,'LOST_LEASE','Задание уже закрыто или выдано повторно.');
    if(op==='heartbeat') sql("UPDATE jobs SET expires=? WHERE id=?",t+leaseMs,id);
    if(op==='fail') {
      const failed=job.attempt>=maxAttempts;
      const reason = body.reason === 'NO_LICENSED_BACKGROUNDS' ? body.reason : null;
      sql("UPDATE jobs SET status=?,lease=NULL,idea=CASE WHEN ? THEN NULL ELSE idea END,design=? WHERE id=?",
        failed?'failed':'queued',Number(failed),reason,id);
    }
    if(op==='complete') {
      let game;
      try { game=job.theme === yodaRouteTheme ? assembleRoute(body.plan) : assembleAny(body.plan); }
      catch {problem(422,'INVALID_GAME','Проверка игры не пройдена.');}
      if(digest(game)!==body.sha256 || (body.game !== undefined && digest(body.game)!==body.sha256))
        problem(422,'CHECKSUM','Сборки игры различаются.');
      const saved=sql(`UPDATE jobs SET status='ready',game=?,design=?,checksum=?,idea=NULL
        WHERE id=? AND lease=? AND status='running' AND expires>?`,
        JSON.stringify(game),JSON.stringify(body.plan),body.sha256,id,body.lease,now());
      if(!saved.changes) problem(409,'LOST_LEASE','Истекло время выполнения.');
      onReady?.(id,job.idea,body.plan);
    }
    return [200,{ok:true}];
  }
  return {handle,close:()=>db.close()};
}
