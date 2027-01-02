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
    // joined files (build.mjs) never change under the same name: no need to ask the internet again
    if (url.origin === self.location.origin && url.pathname.startsWith('/build/')){
      const kept = await cache.match(req);
      if (kept) return kept;
    }
    try {
      let res = await fetch(req);
      // a joined file that wasn't there yet while a new version went live: ask the server itself again
      if (!res.ok && res.type !== 'opaque' && url.pathname.startsWith('/build/')) res = await fetch(req.url, { cache: 'reload' });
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

// Notifications (push.js switches them on; the backend's push.py and alerts.py send them)
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch (_) {}
  e.waitUntil((async () => {
    await self.registration.showNotification(m.title || 'FreeBoard', {
      body: m.body || 'Open FreeBoard to see what’s new.',
      icon: '/icons/logo-192.png',
      tag: m.tag || 'request-' + (m.from || ''),            // the same thing again replaces the old one
      renotify: true,
      data: { type: m.type || 'request', url: m.url || '' },
    });
    // "Send a test" in the bell window waits for this (push.js)
    if (m.type === 'test') for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'fb-test-here' });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const t = (e.notification.data && e.notification.data.type) || 'request';           // free time and announcements open Live
  if (t === 'admin'){                                                                // only ever sent to the admin
    const url = e.notification.data.url || '';
    return e.waitUntil(self.clients.openWindow(url.startsWith('https://') ? url : '/app'));
  }
  const go = t === 'game' ? ['fb-games', '/app?games=1'] : t === 'report' ? ['fb-reports', '/app?reports=1'] : t === 'free' || t === 'news' ? ['fb-live', '/app'] : ['fb-requests', '/app?requests=1'];
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).find(c => /^\/app(\.html)?$/.test(new URL(c.url).pathname));
    if (open){ open.postMessage({ type: go[0] }); try { return await open.focus(); } catch (_) {} }
    return self.clients.openWindow(go[1]);
  })());
});
