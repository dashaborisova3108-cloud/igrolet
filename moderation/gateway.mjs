import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';

const port = Number(process.env.IGROLET_GATEWAY_PORT || 3001);
const upstream = Number(process.env.IGROLET_UPSTREAM_PORT || 3002);
const moderatorPort = Number(process.env.IGROLET_MOD_PORT || 8787);
const codex = process.env.GENERATION_MODE === 'codex';
const createKey = codex ? process.env.IGROLET_CREATE_KEY : undefined;
const limit = 16_384;

if (port === upstream) throw new Error('Gateway and upstream must use different ports.');
if (codex && !createKey) {
  throw new Error('Use the same IGROLET_CREATE_KEY as the Codex queue.');
}

function error(res, status, code, message, retryable = false) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify({ error: { code, message, retryable } }));
}

function allowedToModerate(req) {
  if (!createKey) return true;
  const presented = Buffer.from(req.headers['x-igrolet-create'] ?? '');
  const expected = Buffer.from(createKey);
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}

function forward(req, res, body) {
  const outgoing = http.request({
    hostname: '127.0.0.1', port: upstream, path: req.url,
    method: req.method, headers: req.headers,
  }, (reply) => {
    res.writeHead(reply.statusCode, reply.headers);
    reply.on('error', () => res.destroy());
    reply.pipe(res);
  });
  outgoing.on('error', () => {
    if (res.headersSent) return res.destroy();
    error(res, 502, 'SERVER_UNAVAILABLE', 'Сервер игр пока недоступен.', true);
  });
  res.on('close', () => outgoing.destroy());
  if (body === undefined) req.pipe(outgoing);
  else outgoing.end(body);
}

async function route(req, res) {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (req.method !== 'POST' || path !== '/api/games/generate' ||
      !req.headers['content-type']?.includes('application/json')) {
    return forward(req, res);
  }
  if (!allowedToModerate(req)) {
    return error(res, 401, 'UNAUTHORIZED', 'Для создания игры открой личную ссылку с компьютера.');
  }
  const parts = [];
  let bytes = 0;
  // Keep the connection writable so an oversized request receives a JSON 413.
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    bytes += part.length;
    if (bytes > limit) {
      req.resume();
      return error(res, 413, 'REQUEST_TOO_LARGE', 'Запрос слишком большой.');
    }
    parts.push(part);
  }
  const body = Buffer.concat(parts);
  let idea;
  try {
    idea = JSON.parse(body.toString('utf8'))?.idea;
  } catch {
    return forward(req, res, body);
  }
  if (typeof idea !== 'string' || !idea.trim() || idea.length > 2000) {
    return forward(req, res, body);
  }

  try {
    const check = await fetch(`http://127.0.0.1:${moderatorPort}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: idea }),
      signal: AbortSignal.timeout(8000),
    });
    if (check.status === 400) {
      return error(res, 400, 'INVALID_REQUEST', 'Введите идею обычным текстом.');
    }
    if (!check.ok) throw new Error('Moderation unavailable');
    const verdict = await check.json();
    if (verdict.allowed === false) {
      return error(res, 422, 'CONTENT_REWRITE', 'Переформулируй идею без мата, оскорблений и травли.');
    }
    if (verdict.allowed !== true) throw new Error('Invalid verdict');
  } catch {
    return error(res, 503, 'MODERATION_UNAVAILABLE', 'Проверка текста пока недоступна.', true);
  }
  return forward(req, res, body);
}

const server = http.createServer((req, res) => {
  route(req, res).catch(() => {
    if (res.headersSent) return res.destroy();
    error(res, 400, 'INVALID_REQUEST', 'Некорректный запрос.');
  });
});
server.requestTimeout = 15_000;
server.listen(port, '127.0.0.1', () => {
  console.log(`Generation gateway: http://127.0.0.1:${port}/ → :${upstream}`);
});
