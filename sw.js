const CACHE_PREFIX = 'my-social-pwa-';
const CACHE_NAME = CACHE_PREFIX + 'v7';
const APP_SCOPE = self.registration.scope;

// Display server-delivered Web Push messages even when the app is closed.
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text?.() || '' }; }
  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'My Social';
  const options = {
    body: typeof payload.body === 'string' ? payload.body : 'You have a new update.',
    icon: new URL('icon-192.png', APP_SCOPE).href,
    badge: new URL('icon-192.png', APP_SCOPE).href,
    tag: typeof payload.tag === 'string' ? payload.tag : undefined,
    renotify: false,
    data: { url: typeof payload.url === 'string' ? payload.url : APP_SCOPE },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const requested = event.notification.data?.url;
  let target = APP_SCOPE;
  try {
    const parsed = new URL(requested || APP_SCOPE, APP_SCOPE);
    if (parsed.origin === self.location.origin && parsed.href.startsWith(APP_SCOPE)) target = parsed.href;
  } catch { /* Keep the app-scope fallback. */ }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
const APP_SHELL = [
  APP_SCOPE,
  new URL('manifest.webmanifest', APP_SCOPE).href,
  new URL('icon.svg', APP_SCOPE).href
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Always check the network first for the app shell and executable assets.
  // This prevents an old cached bundle from keeping the UI stuck on a prior release.
  const isAppCode = request.mode === 'navigate' ||
    request.destination === 'script' ||
    request.destination === 'style' ||
    url.pathname.includes('/assets/');

  if (isAppCode) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match(APP_SCOPE))
    );
    return;
  }

  // Cache-first for non-executable resources, with network fallback.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
