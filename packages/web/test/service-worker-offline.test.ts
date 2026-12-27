import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const SCRIPT = pathToFileURL(path.resolve(import.meta.dirname, '..', 'public', 'sw.js')).href;
const HTML = { headers: { 'content-type': 'text/html' } };
const JS = { headers: { 'content-type': 'text/javascript' } };

const pathOf = (request: string | { url: string }) =>
  new URL(typeof request === 'string' ? request : request.url, location.origin).pathname;
const pageWith = (build: string) => `<script src="/assets/${build}.js"></script>`;

function fakeCache() {
  const files = new Map<string, Response>();
  return {
    files,
    match: (request: string | { url: string }) =>
      Promise.resolve(files.get(pathOf(request))?.clone()),
    put: (request: string | { url: string }, response: Response) => {
      files.set(pathOf(request), response);
      return Promise.resolve();
    },
    keys: () =>
      Promise.resolve(
        Array.from(files.keys(), (pathname) => ({ url: `${location.origin}${pathname}` })),
      ),
    delete: ({ url }: { url: string }) => Promise.resolve(files.delete(pathOf(url))),
  };
}

type Answer = (pathname: string) => Response | Promise<Response>;

async function serviceWorker(online: Answer) {
  type Listener = (event: unknown) => void;
  const listeners = new Map<string, Listener>();
  const cache = fakeCache();
  const didDelete = vi.fn(() => Promise.resolve(true));
  let answer = online;
  vi.stubGlobal('caches', {
    open: () => Promise.resolve(cache),
    match: (request: string, { cacheName }: { cacheName: string }) =>
      cacheName === 'budget-shell-3' ? cache.match(request) : Promise.resolve(undefined),
    keys: () => Promise.resolve(['budget-shell-3', 'budget-shell-2']),
    delete: didDelete,
  });
  vi.stubGlobal('clients', { claim: () => Promise.resolve() });
  vi.stubGlobal('skipWaiting', vi.fn());
  const fetch = vi.fn(async (request: string | { url: string }) => await answer(pathOf(request)));
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('addEventListener', (type: string, listener: Listener) =>
    listeners.set(type, listener),
  );
  vi.resetModules();
  await import(SCRIPT);
  const send = (type: string, request: object = {}) => {
    const work: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    listeners.get(type)?.({
      request,
      waitUntil: (promise: Promise<unknown>) => {
        work.push(promise);
      },
      respondWith: (promise: Promise<Response>) => {
        response = promise;
      },
    });
    return { response, settled: Promise.allSettled(work) };
  };
  const get = (pathname: string, mode = 'no-cors') =>
    send('fetch', { url: `${location.origin}${pathname}`, method: 'GET', mode });
  return {
    cache,
    didDelete,
    fetch,
    send,
    get,
    open: () => get('/budget', 'navigate'),
    answerWith: (next: Answer) => {
      answer = next;
    },
  };
}

const build = (name: string): Answer =>
  function answer(pathname) {
    return pathname.startsWith('/assets/')
      ? new Response(name, JS)
      : new Response(pageWith(name), HTML);
  };

const offline: Answer = () => Promise.reject(new TypeError('Failed to fetch'));

const textOf = async (response: Promise<Response> | undefined) => {
  const answer = await response;
  return answer?.text();
};

const installed = async () => {
  const worker = await serviceWorker(build('one'));
  await worker.send('install').settled;
  return worker;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('opening the app without a connection', () => {
  it('works from the first visit on, files included', async () => {
    const { answerWith, open, get } = await installed();
    answerWith(offline);
    expect(await textOf(open().response)).toBe(pageWith('one'));
    expect(await textOf(get('/assets/one.js').response)).toBe('one');
  });

  it('gives up when nothing has been kept', async () => {
    const { open } = await serviceWorker(offline);
    const answer = await open().response;
    expect(answer?.type).toBe('error');
  });

  it('doesn’t wait long on a connection that hangs', async () => {
    const { answerWith, open } = await installed();
    vi.useFakeTimers();
    answerWith(() => new Promise(() => undefined));
    const page = textOf(open().response);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await page).toBe(pageWith('one'));
  });
});

describe('a newer build', () => {
  it('replaces the kept one, and the files only that one used', async () => {
    const { answerWith, open, cache } = await installed();
    answerWith(build('two'));
    const { response, settled } = open();
    expect(await textOf(response)).toBe(pageWith('two'));
    await settled;
    expect(new Set(cache.files.keys())).toEqual(new Set(['/', '/assets/two.js']));
  });

  it('is kept with the files it only asks for later', async () => {
    const { cache, open, answerWith } = await installed();
    answerWith((pathname) =>
      pathname === '/assets/two.js'
        ? new Response('import("assets/charts.js")', JS)
        : build('two')(pathname),
    );
    await open().settled;
    expect(new Set(cache.files.keys())).toEqual(
      new Set(['/', '/assets/two.js', '/assets/charts.js']),
    );
  });

  it.each<[string, Answer]>([
    ['one of its files is missing', () => new Response(pageWith('two'), HTML)],
    [
      'the server answers with an error',
      () => new Response(pageWith('two'), { ...HTML, status: 500 }),
    ],
    ['the page isn’t the app', () => new Response('Sign in to this Wi-Fi', HTML)],
  ])('leaves the kept one alone when %s', async (_why, answer) => {
    const { answerWith, open } = await installed();
    answerWith(answer);
    await open().settled;
    answerWith(offline);
    expect(await textOf(open().response)).toBe(pageWith('one'));
  });

  it('clears what older service workers kept', async () => {
    const { send, didDelete } = await installed();
    await send('activate').settled;
    expect(didDelete).toHaveBeenCalledExactlyOnceWith('budget-shell-2');
  });
});

describe('the app’s files', () => {
  it('are asked for again when a page comes back instead, and kept once right', async () => {
    const { answerWith, get, fetch, cache } = await serviceWorker(
      () => new Response('a page', HTML),
    );
    fetch
      .mockResolvedValueOnce(new Response('a page', HTML))
      .mockResolvedValueOnce(new Response('late', JS));
    const { response, settled } = get('/assets/late.js');
    expect(await textOf(response)).toBe('late');
    await settled;
    expect(cache.files.has('/assets/late.js')).toBe(true);
    answerWith(offline);
    expect(await textOf(get('/assets/late.js').response)).toBe('late');
  });

  it('aren’t kept while they’re wrong', async () => {
    const { get, cache } = await serviceWorker(() => new Response('a page', HTML));
    const { response, settled } = get('/assets/gone.js');
    expect(await textOf(response)).toBe('a page');
    await settled;
    expect(cache.files.size).toBe(0);
  });

  it('are the only requests it answers', async () => {
    const { get, send } = await installed();
    for (const pathname of [
      '/api/accounts',
      '/guide.html',
      '/storybook',
      '/storybook/index.html',
      '/icons/icon-192.png',
    ]) {
      expect(get(pathname).response).toBeUndefined();
    }
    expect(
      send('fetch', {
        url: `${location.origin}/storybook/iframe.html`,
        method: 'GET',
        mode: 'navigate',
      }).response,
    ).toBeUndefined();
    expect(
      send('fetch', { url: `${location.origin}/budget`, method: 'POST', mode: 'navigate' })
        .response,
    ).toBeUndefined();
    expect(
      send('fetch', { url: 'https://elsewhere.test/assets/a.js', method: 'GET', mode: 'cors' })
        .response,
    ).toBeUndefined();
  });
});
