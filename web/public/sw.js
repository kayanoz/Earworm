/* Earworm service worker: makes the app installable and usable offline.
 * - Pages: network first, falling back to the cached copy (so the app opens offline).
 * - Static build files, models, piano samples, runtime: cache first (they never change in place).
 */
const VERSION = 'earworm-v2';
const SHELL = ['/', '/learn', '/settings', '/song', '/concept', '/onboarding', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
const IMMUTABLE = /^\/(_next\/static|models|piano|litert|icons|demo)\//;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(caches.open(VERSION).then((c) => c.put(url.pathname, copy)).catch(() => undefined));
          }
          return res;
        } catch {
          const cache = await caches.open(VERSION);
          return (await cache.match(url.pathname)) || (await cache.match('/')) || Response.error();
        }
      })(),
    );
    return;
  }

  if (IMMUTABLE.test(url.pathname)) {
    event.respondWith(
      (async () => {
        try {
          const cache = await caches.open(VERSION);
          const hit = await cache.match(req, { ignoreSearch: true });
          if (hit) return hit;
          const res = await fetch(req);
          // Cache in the background; a full or unavailable cache must never break the response.
          if (res.ok && res.status === 200) event.waitUntil(cache.put(req, res.clone()).catch(() => undefined));
          return res;
        } catch {
          return fetch(req);
        }
      })(),
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ('focus' in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
