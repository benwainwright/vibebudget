const CACHE = 'budget-shell-2';

globalThis.addEventListener('install', () => globalThis.skipWaiting());
globalThis.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await globalThis.clients.claim();
    })(),
  ),
);

const isBuiltFile = (response) => response.ok && !(response.headers.get('content-type') ?? '').includes('text/html');

async function remember(response) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match('/');
  const [before, now] = await Promise.all([kept ? kept.text() : '', response.clone().text()]);
  await cache.put('/', response);
  if (before === now) return;
  const used = new Set(now.match(/\/assets\/[^"' )]+/g));
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/assets/') && !used.has(path)) await cache.delete(request);
  }
}

globalThis.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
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
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (kept) =>
          (kept && isBuiltFile(kept) ? kept : null) ??
          fetch(request)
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

globalThis.addEventListener('push', (event) => {
  const message = event.data ? event.data.json() : {};
  event.waitUntil(
    globalThis.registration.showNotification(message.title ?? 'Budget', {
      body: message.body,
      tag: message.card,
      renotify: true,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: message.url ?? '/' },
    }),
  );
});

globalThis.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/', location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await globalThis.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === location.origin);
      if (!open) return globalThis.clients.openWindow(url);
      await open.focus();
      return open.navigate(url);
    })(),
  );
});
