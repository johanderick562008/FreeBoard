// FreeBoard no longer uses a service worker (the app-install feature was removed).
// This file stays for a while so browsers that saved the old one replace it with this,
// which clears the saved copies and removes itself. It can be deleted in a few months.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
  })());
});
