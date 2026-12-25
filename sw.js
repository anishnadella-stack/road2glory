'use strict';
// v38 service worker: lets "Add to Home Screen" launch Road to Glory like an app and keeps it starting with a weak signal.
// Code, pages and styles are network-first (a new version shows up on the next launch, never a stale build); the big
// player-model files are cache-first per version. Only this site's own files are cached: accounts, saves and 1v1 traffic
// (Firebase, Google) always go straight to the network and are never stored here.
const V = 'rtg-v38', MODEL = /\.(glb|gz)(\.\d+)?$|player\.json$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.includes('/saves/')) return;
  if (MODEL.test(u.pathname)) {
    e.respondWith(caches.open(V).then(async (c) => (await c.match(r)) || fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; })));
    return;
  }
  e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)).catch(() => {}); } return res; })
    .catch(() => caches.match(r).then((m) => m || (r.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
