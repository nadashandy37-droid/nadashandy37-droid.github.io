const V = 'jz-v6';
const FILES = ['./', './index.html', './game.js', './three.module.min.js', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    const hit = await c.match(q, { ignoreSearch: true });
    if (hit) { e.waitUntil(fetch(q).then(r => { if (r && r.ok) return c.put(q, r.clone()); }).catch(() => {})); return hit; }
    try { const r = await fetch(q); if (r && r.ok) c.put(q, r.clone()); return r; }
    catch (err) {
      if (q.mode === 'navigate') { const h = (await c.match('./index.html')) || (await c.match('./')); if (h) return h; }
      return new Response('', { status: 504 });
    }
  })());
});
