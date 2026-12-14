import test from 'node:test';
import assert from 'node:assert/strict';
import {readJsonResponse} from '../src/api-response.mjs';

test('reads normal JSON responses',async()=>{
  assert.deepEqual(await readJsonResponse(new Response('{"id":"job-1"}',{headers:{'content-type':'application/json'}})),{id:'job-1'});
});

test('replaces an HTML fallback parse crash with an actionable message',async()=>{
  await assert.rejects(readJsonResponse(new Response('<!doctype html><html><body>Vite</body></html>',{headers:{'content-type':'text/html'}})),
    /Сервер генерации вернул страницу вместо данных/);
});

test('reports malformed JSON without leaking the response body',async()=>{
  await assert.rejects(readJsonResponse(new Response('{oops secret-token', {headers:{'content-type':'application/json'}})),
    error=>error.message==='Сервер генерации вернул некорректный ответ. Попробуй ещё раз.'&&!error.message.includes('secret-token'));
});
