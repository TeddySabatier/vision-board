// Change VERSION here and in js/version.js each time any file of the app changes: phones then fetch the new one.
const VERSION = '11';
const CACHE = 'vision-board-' + VERSION;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/map.css',
  'fonts/gabarito-latin-wght-normal.woff2', 'fonts/gabarito-latin-ext-wght-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png',
  ...['app', 'version', 'text', 'maker', 'ui-maker', 'ground', 'ui-dom', 'ui-nav', 'ui-board', 'ui-goal', 'ui-goals', 'ui-map', 'ui-photos', 'ui-save', 'ui-slice', 'map', 'rhythm', 'store', 'slice', 'photos', 'board', 'files'].map(n => `js/${n}.js`),
];

// ?v= so that no server in between can hand out a file of the version before
const grab = (cache, url) => fetch(new Request(`${url}?v=${VERSION}`, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return cache.put(url, r); });

let began = 0;
self.addEventListener('install', e => e.waitUntil((async () => {
  began = Date.now();
  const cache = await caches.open(CACHE);
  await Promise.all(SHELL.map(u => grab(cache, u)));
  await self.skipWaiting(); // the page decides when to reload, see worker() in js/app.js
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  let old = false; // versions 1 to 6 waited for a tap on a message that was easy to miss
  for (const k of await caches.keys()) if (k.startsWith('vision-board-') && k !== CACHE) { old ||= /-[1-6]$/.test(k); await caches.delete(k); }
  await self.clients.claim();
  // only right after opening: later, something may be in the middle of being written or saved
  if (old && Date.now() - began < 6000) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
