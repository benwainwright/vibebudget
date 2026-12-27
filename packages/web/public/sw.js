const CACHE = 'budget-shell-3';
const PAGES_APART = ['/guide.html', '/storybook'];
const LONGEST_WAIT_MS = 4000;

async function takeOver() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
  await globalThis.clients.claim();
}

const isPageApart = (pathname) =>
  PAGES_APART.some((page) => pathname === page || pathname.startsWith(`${page}/`));

const isBuiltFile = (response) =>
  response.ok && !(response.headers.get('content-type') ?? '').includes('text/html');

const filesIn = (text) =>
  (text.match(/\bassets\/[\w.-]+\.(?:js|css)\b/g) ?? []).map((file) => `/${file}`);

const findKept = (request) => caches.match(request, { cacheName: CACHE, ignoreVary: true });

async function keepFile(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
}

async function keepFiles(cache, files) {
  const texts = await Promise.all(
    files.map(async (file) => {
      const kept = await findKept(file);
      const response = kept ?? (await fetch(file));
      if (!isBuiltFile(response)) {
        throw new Error(`${file} couldn’t be kept`);
      }
      if (!kept) {
        await cache.put(file, response.clone());
      }
      return response.text();
    }),
  );
  return texts.flatMap((text) => filesIn(text));
}

async function forgetUnused(cache, used) {
  const requests = await cache.keys();
  const unused = requests.filter(({ url }) => {
    const { pathname } = new URL(url);
    return pathname.startsWith('/assets/') && !used.includes(pathname);
  });
  await Promise.all(unused.map((request) => cache.delete(request)));
}

async function rememberOnceComplete(response) {
  const page = await response.clone().text();
  const files = filesIn(page);
  const kept = await findKept('/');
  if (!response.ok || files.length === 0 || (await kept?.text()) === page) {
    return;
  }
  const cache = await caches.open(CACHE);
  const loadedLater = await keepFiles(cache, files);
  await keepFiles(cache, loadedLater);
  await cache.put('/', response);
  await forgetUnused(cache, [...files, ...loadedLater]);
}

async function rememberQuietly(fetching) {
  try {
    const response = await fetching;
    await rememberOnceComplete(response.clone());
  } catch {
    return;
  }
}

async function orNothing(fetching) {
  try {
    return await fetching;
  } catch {
    return;
  }
}

const nothingAfter = (delay) =>
  new Promise((resolve) => {
    setTimeout(resolve, delay);
  });

async function pageFor(fetching) {
  const kept = await findKept('/');
  const page = await (kept
    ? Promise.race([orNothing(fetching), nothingAfter(LONGEST_WAIT_MS)])
    : orNothing(fetching));
  return page ?? kept ?? Response.error();
}

async function builtFileFor(event) {
  const { request } = event;
  const kept = await findKept(request);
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

addEventListener('install', (event) => {
  event.waitUntil(rememberQuietly(fetch('/', { cache: 'no-store' })));
  globalThis.skipWaiting();
});

addEventListener('activate', (event) => event.waitUntil(takeOver()));

addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (
    isPageApart(pathname) ||
    request.method !== 'GET' ||
    origin !== location.origin ||
    pathname.startsWith('/api/')
  ) {
    return;
  }
  if (request.mode === 'navigate') {
    const fetching = fetch(request);
    event.waitUntil(rememberQuietly(fetching));
    event.respondWith(pageFor(fetching));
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
      const windows = await globalThis.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const open = windows.find((client) => new URL(client.url).origin === location.origin);
      if (!open) {
        return globalThis.clients.openWindow(url);
      }
      await open.focus();
      return open.navigate(url);
    })(),
  );
});
