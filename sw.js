// Change VERSION each time any file of the app changes: phones then fetch the new one.
const VERSION = '6';
const CACHE = 'vision-board-' + VERSION;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/map.css',
  'fonts/gabarito-latin-wght-normal.woff2', 'fonts/gabarito-latin-ext-wght-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png',
  ...['app', 'text', 'ui-dom', 'ui-nav', 'ui-board', 'ui-goal', 'ui-goals', 'ui-map', 'ui-photos', 'ui-save', 'ui-slice', 'map', 'rhythm', 'store', 'slice', 'photos', 'board', 'files'].map(n => `js/${n}.js`),
];

const grab = (cache, url) => fetch(new Request(url, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return cache.put(url, r); });

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(SHELL.map(u => grab(cache, u)));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('vision-board-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
