// Private preview of the lab build. Never loads the paid Studio designer.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve, extname, sep} from 'node:path';
import {labHandler} from './lab.mjs';
import {planPreview} from './preview-planner.mjs';
import {serveStudio} from './studio/package.mjs';

const dist = fileURLToPath(new URL('../web/dist-preview', import.meta.url));
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.json':'application/json', '.webmanifest':'application/manifest+json',
  '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp',
  '.wasm':'application/wasm', '.svg':'image/svg+xml', '.woff2':'font/woff2'
};

export function preview({origin, request, moderate}) {
  const publicOrigin = new URL(origin).origin;
  const handle = labHandler({publicOrigin, request, moderate, localPlanner:planPreview});
  return createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    function error(status,message) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({error:{message}}));
    }
    try {
      const url = new URL(req.url, publicOrigin);
      const path = decodeURIComponent(url.pathname);
      if (path === '/api' || path.startsWith('/api/')) {
        req.url = path;
        if (path === '/api/games/generate' && req.method === 'POST' ||
            path.startsWith('/api/studio/jobs/') && req.method === 'GET') {
          return await handle(req,res);
        }
        // Only the isolated preview store and approved Studio resources.
        if (serveStudio(req,res)) return;
        return error(404,'Такого запроса нет.');
      }
      if (!['GET','HEAD'].includes(req.method)) return error(405,'Нужен запрос на чтение.');
      const file = resolve(dist, path === '/' ? 'index.html' : '.'+path);
      const type = types[extname(file)];
      if (!file.startsWith(dist+sep) || !type) return error(404,'Файл не найден.');
      let contents = await readFile(file);
      if (file === resolve(dist,'index.html')) {
        contents = contents.toString().replace('<html ', '<html data-local-preview ');
      }
      res.writeHead(200,{'Content-Type':type});
      res.end(req.method === 'HEAD' ? undefined : contents);
    } catch (e) {
      if (!res.headersSent) error(e.code === 'ENOENT' ? 404 : 400,'Не удалось открыть запрос.');
      else res.end();
    }
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT || 3000);
  const external = process.env.IGROLET_PREVIEW_ORIGIN;
  if (external && (!external.startsWith('https://') || !process.env.IGROLET_STUDIO_DIR))
    throw new Error('Use an authenticated HTTPS preview and an isolated IGROLET_STUDIO_DIR');
  const origin = external || 'http://127.0.0.1:'+port;
  preview({origin}).listen(port, external ? '0.0.0.0' : '127.0.0.1', () => console.log('Private Qwen preview',port));
}
