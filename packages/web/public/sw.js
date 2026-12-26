const CACHE = 'budget-shell-2';
const GUIDE = '/guide.html';

async function takeOver() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
  await globalThis.clients.claim();
}

const isBuiltFile = (response) => response.ok && !(response.headers.get('content-type') ?? '').includes('text/html');

async function remember(response) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match('/');
  const [before, now] = await Promise.all([kept ? kept.text() : '', response.clone().text()]);
  await cache.put('/', response);
  if (before !== now) {
    await forgetUnused(cache, now);
  }
}

async function forgetUnused(cache, page) {
  const used = new Set(page.match(/\/assets\/[^"' )]+/g));
  const requests = await cache.keys();
  const unused = requests.filter(({ url }) => {
    const { pathname } = new URL(url);
    return pathname.startsWith('/assets/') && !used.has(pathname);
  });
  await Promise.all(unused.map((request) => cache.delete(request)));
}

async function keepFile(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
}

async function pageFor(event) {
  try {
    const response = await fetch(event.request);
    if (response.ok) {
      event.waitUntil(remember(response.clone()));
    }
    return response;
  } catch {
    const kept = await caches.match('/');
    return kept ?? Response.error();
  }
}

async function builtFileFor(event) {
  const { request } = event;
  const kept = await caches.match(request);
  if (kept && isBuiltFile(kept)) {
    return kept;
  }
  const first = await fetch(request);
  const response = isBuiltFile(first) ? first : await fetch(request, { cache: 'reload' });
  if (isBuiltFile(response)) {
    event.waitUntil(keepFile(request, response.clone()));
  }
  return response;
}

addEventListener('install', () => globalThis.skipWaiting());

addEventListener('activate', (event) => event.waitUntil(takeOver()));

addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (pathname === GUIDE || request.method !== 'GET' || origin !== location.origin || pathname.startsWith('/api/')) {
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(pageFor(event));
  } else if (pathname.startsWith('/assets/')) {
    event.respondWith(builtFileFor(event));
  }
});

async function showBadge(count) {
  if (typeof count !== 'number' || !('setAppBadge' in navigator)) {
    return;
  }
  try {
    await navigator.setAppBadge(count);
  } catch {
    return;
  }
}

addEventListener('push', (event) => {
  const message = event.data ? event.data.json() : {};
  event.waitUntil(showBadge(message.badge));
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

addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/', location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await globalThis.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === location.origin);
      if (!open) {
        return globalThis.clients.openWindow(url);
      }
      await open.focus();
      return open.navigate(url);
    })(),
  );
});
