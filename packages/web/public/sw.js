// Budget's service worker. It keeps the app's own files so the app opens fast
// and works as an installed app. Pages are always fetched fresh when online,
// so a new version shows at once; the API is never cached.
// A new name drops what older versions kept, which once included a page kept
// in place of a script, so the app showed nothing.
const CACHE = 'budget-shell-2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);

/**
 * A built file worth keeping. While a new version rolls out, asking for one
 * can be answered with the page instead, which mustn't be kept as the file.
 */
const isBuiltFile = (response) => response.ok && !(response.headers.get('content-type') ?? '').includes('text/html');

/**
 * Keeps the page. When it's a new version, drops the older version's files;
 * the new one's are kept as they load.
 */
async function remember(response) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match('/');
  const [before, now] = await Promise.all([kept ? kept.text() : '', response.clone().text()]);
  await cache.put('/', response);
  if (before === now) return;
  const used = new Set(now.match(/\/assets\/[^"' )]+/g) ?? []);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/assets/') && !used.has(path)) await cache.delete(request);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) event.waitUntil(remember(response.clone()));
          return response;
        })
        .catch(async () => (await caches.match('/')) ?? Response.error()),
    );
    return;
  }
  // Built files have a hash in their name, so a kept copy never goes stale.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (kept) =>
          (kept && isBuiltFile(kept) ? kept : null) ??
          fetch(request)
            // The browser's own cache may hold the page under the file's name: ask the server.
            .then((response) => (isBuiltFile(response) ? response : fetch(request, { cache: 'reload' })))
            .then((response) => {
              if (isBuiltFile(response)) {
                const copy = response.clone();
                event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
              }
              return response;
            }),
      ),
    );
  }
});

// A warning on the home page turned red while the app was closed. Each card has
// its own tag, so a newer message for the same card replaces the older one.
self.addEventListener('push', (event) => {
  const message = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(message.title ?? 'Budget', {
      body: message.body,
      tag: message.card,
      renotify: true,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: message.url ?? '/' },
    }),
  );
});

// Opens the app at the home page, in the window already open if there is one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate(url);
    })(),
  );
});
