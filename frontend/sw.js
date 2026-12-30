// Works offline (Dec 2026): keeps a copy of FreeBoard's own files (pages, scripts, styles,
// fonts, icons) so the app opens with no signal. Your data is not kept here: api.js keeps
// that, and /api/* always goes straight to the internet.
// Network first: with internet you always get the newest files, and the copy is refreshed.
// Change VERSION to drop old copies.
const VERSION = 'fb-v1';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    try {
      // the app page plus every script, style and icon it links to
      const res = await fetch('/app', { cache: 'no-store' });
      if (!res.ok) return;
      const html = await res.clone().text();
      await cache.put('/app', res);
      const urls = new Set();
      for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)){
        const u = new URL(m[1], self.location.origin + '/app');
        if (u.origin === self.location.origin && !u.pathname.startsWith('/api/')) urls.add(u.pathname + u.search);
      }
      await Promise.all([...urls].map(u => cache.add(u).catch(() => {})));
    } catch (_) {}
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if ((url.origin !== self.location.origin && !fonts) || url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      // /app?add=… or /add/<code>: open the saved app page
      if (req.mode === 'navigate'){ const app = await cache.match('/app'); if (app) return app; }
      throw err;
    }
  })());
});

// Friend request notifications (push.js switches them on, the backend's push.py sends them)
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch (_) {}
  e.waitUntil(self.registration.showNotification(m.title || 'New friend request', {
    body: m.body || 'Someone wants to add you to their board.',
    icon: '/icons/logo-192.png',
    tag: 'request-' + (m.from || ''),                     // asking again replaces the old one
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find(c => /^\/app(\.html)?$/.test(new URL(c.url).pathname));
    if (open){ open.postMessage({ type: 'fb-requests' }); try { return await open.focus(); } catch (_) {} }
    return self.clients.openWindow('/app?requests=1');
  })());
});
