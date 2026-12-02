// FreeBoard service worker: makes FreeBoard installable as an app and opens it fast.
// Always tries the network first, so a new version on Vercel shows up straight away;
// the saved copy is only used when there's no internet. Never touches /api (live data, login).
const CACHE = 'freeboard-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        return new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>FreeBoard</title>' +
          '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#101d17;color:#f3efe3;font:16px system-ui;text-align:center">' +
          '<div><h2 style="margin:0 0 6px">You’re offline</h2><p style="color:#a9c9ae;margin:0">FreeBoard needs the internet to show who’s free.</p></div>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
      throw err;
    }
  })());
});
