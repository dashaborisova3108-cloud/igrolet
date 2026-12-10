import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { ideaOptions } from '../src/game.ts';

const host = process.env.GAME_API_HOST || '127.0.0.1';
const port = Number(process.env.GAME_API_PORT || 3001);
const authorizationKey = process.env.GIGACHAT_AUTH_KEY?.trim();
const model = process.env.GIGACHAT_MODEL || 'GigaChat-2';
const caFile = process.env.GIGACHAT_CA_FILE;

if (caFile) {
  setDefaultCACertificates([...getCACertificates('default'), readFileSync(caFile, 'utf8')]);
}

const shortText = { type: 'string' };
const choice = {
  type: 'object',
  properties: { label: shortText, consequence: shortText, findsClue: { type: 'boolean' } },
  required: ['label', 'consequence', 'findsClue'],
};
const gameSchema = {
  type: 'object',
  properties: {
    title: shortText,
    scenes: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          text: shortText,
          choices: { type: 'array', minItems: 2, maxItems: 2, items: choice },
        },
        required: ['text', 'choices'],
      },
    },
    endings: {
      type: 'object',
      properties: { withClues: shortText, withoutClues: shortText },
      required: ['withClues', 'withoutClues'],
    },
  },
  required: ['title', 'scenes', 'endings'],
};

const systemPrompt = [
  'Создай интерактивное приключение для ребёнка семи лет на русском языке.',
  'Используй выбранные место, героя и цель. Заголовок до 60 символов.',
  'Ровно три сцены: найти подсказку, преодолеть препятствие, принять решение.',
  'На сцену 1–2 коротких предложения (до 180 символов).',
  'Дай ровно два разных действия (label до 45 символов) и опиши непосредственный результат каждого (consequence до 120 символов).',
  'В каждой сцене одно действие даёт герою подсказку (findsClue=true), второе — нет.',
  'Перемешивай порядок действий. Следующая сцена должна подходить к обоим результатам предыдущей.',
  'Напиши два разных добрых финала (до 180 символов каждый).',
  'withClues — герой собрал минимум 2 подсказки, withoutClues — собрал меньше и находит другой путь к цели.',
  'Без жестокости, запугивания, опасных инструкций, рекламы, ссылок и просьб о личных данных.',
].join(' ');

async function gigachatGame(idea) {
  const tokenResponse = await fetch('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + authorizationKey,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      RqUID: randomUUID(),
    },
    body: new URLSearchParams({ scope: process.env.GIGACHAT_SCOPE || 'GIGACHAT_API_PERS' }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!tokenResponse.ok) throw new Error('GigaChat OAuth: HTTP ' + tokenResponse.status);
  const { access_token: token } = await tokenResponse.json();
  if (!token) throw new Error('GigaChat OAuth: missing access token');

  const response = await fetch('https://api.giga.chat/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Место: ${idea.place}. Герой: ${idea.hero}. Цель: ${idea.goal}.` },
      ],
      response_format: { type: 'json_schema', schema: gameSchema, strict: true },
      stream: false,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error('GigaChat generation: HTTP ' + response.status);
  const completion = (await response.json()).choices?.[0];
  if (completion?.finish_reason !== 'stop') throw new Error('GigaChat generation: incomplete answer');
  const game = JSON.parse(completion.message.content);
  if (!isGame(game)) throw new Error('GigaChat generation: invalid game');
  return game;
}

function isText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
    && !/(https?:\/\/|www\.|[<>])/iu.test(value);
}

function isChoice(value) {
  return isText(value?.label, 45) && isText(value.consequence, 120)
    && typeof value.findsClue === 'boolean';
}

function isScene(value) {
  if (!isText(value?.text, 180) || !Array.isArray(value.choices) || value.choices.length !== 2) {
    return false;
  }
  const [first, second] = value.choices;
  return isChoice(first) && isChoice(second) && first.findsClue !== second.findsClue
    && first.label.trim() !== second.label.trim()
    && first.consequence.trim() !== second.consequence.trim();
}

function isGame(value) {
  return isText(value?.title, 60) && Array.isArray(value.scenes) && value.scenes.length === 3
    && value.scenes.every(isScene) && isText(value.endings?.withClues, 180)
    && isText(value.endings.withoutClues, 180)
    && value.endings.withClues.trim() !== value.endings.withoutClues.trim();
}

async function readIdea(request) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 2048) return null;
    chunks.push(chunk);
  }

  try {
    const idea = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return idea && Object.entries(ideaOptions).every(([key, options]) => options.includes(idea[key]))
      ? idea
      : null;
  } catch {
    return null;
  }
}

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/generate') {
    return send(response, 404, { error: 'Такого запроса нет.' });
  }

  try {
    const idea = await readIdea(request);
    if (!idea) return send(response, 400, { error: 'Выбери место, героя и цель из списка.' });
    if (!authorizationKey) {
      return send(response, 503, { error: 'На сервере ещё не настроен ключ GigaChat.' });
    }

    return send(response, 200, await gigachatGame(idea));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Generation failed');
    return send(response, 502, { error: 'Не удалось создать игру. Попробуй ещё раз.' });
  }
}).listen(port, host, () => {
  console.log(`Game API: http://${host}:${port}`);
});
