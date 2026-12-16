// Budget's service worker. It keeps the app's own files so the app opens fast
// and works as an installed app. Pages are always fetched fresh when online,
// so a new version shows at once; the API is never cached.
const CACHE = 'budget-shell';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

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
          kept ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
            }
            return response;
          }),
      ),
    );
  }
});
