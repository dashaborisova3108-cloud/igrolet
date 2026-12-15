const CACHE = 'igrolet-install-v3';
const OFFLINE = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([OFFLINE, '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('igrolet-shell-') || (key.startsWith('igrolet-install-') && key !== CACHE))
        await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(async () =>
    (await caches.match(OFFLINE)) || new Response('Нет подключения к интернету', {
      status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    })));
});
