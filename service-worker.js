const CACHE = 'checkmate-trail-11';
const CDN = 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js';
const FILES = [
  './', './index.html', './styles.css', './app.js', './board-engine.js', './puzzle.js',
  './storage.js', './feedback.js', './language.js', './round.js', './themes.js', './progression.js',
  './admin-client.js', './admin-panel.js', './curriculum.js', './lessons.js', './play-time.js',
  './levels.json', './basic-ii.json', './basic-iii.json', './manifest.webmanifest',
  './assets/fox-meadow.webp', './assets/icon-192.png', './assets/icon-512.png',
  './assets/theme-characters.webp', './assets/chess-1.4.0.mjs', './assets/trail-pieces.woff',
];

self.addEventListener('install', event => {
  const requests = FILES.map(file => new Request(file, {cache:'reload'}));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('checkmate-trail-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  if (request.url === CDN) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return cache.match('./assets/chess-1.4.0.mjs');
      }
    })());
    return;
  }
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './index.html' : request);
    return hit ?? fetch(request);
  })());
});
