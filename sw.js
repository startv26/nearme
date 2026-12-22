/* NearMe service worker: receives web push and shows the notification. */
const SHELL = './';
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './favicon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open('nearme-shell-v1');
      await cache.addAll(SHELL_FILES).catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== 'nearme-shell-v1').map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Offline fallback: serve the cached app shell when the network is gone.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(req);
        } catch {
          const cache = await caches.open('nearme-shell-v1');
          return (await cache.match(SHELL)) || (await cache.match('./index.html')) || Response.error();
        }
      })(),
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'NearMe', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'NearMe';
  const options = {
    body: data.body || '',
    tag: data.tag || undefined,
    dir: 'rtl',
    lang: 'ar',
    icon: './favicon.svg',
    badge: './favicon.svg',
    data: { url: data.url || './#/' },
  };
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Let an open tab know a push arrived, so the app can refresh.
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clients.forEach((c) => c.postMessage({ type: 'nearme-push', payload: data }));
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './#/';
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of clients) {
        if ('focus' in c) {
          c.postMessage({ type: 'nearme-open', url });
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
