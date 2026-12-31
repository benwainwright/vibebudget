import { Hono } from 'hono';
import { expect, it, vi } from 'bun:test';
import { declareEtag, requireEtag, declareResponseEtag } from '#src/app/answer-not-modified.ts';

it('rejects an undeclared GET before executing it, preserving 404s and writes', async () => {
  const handler = vi.fn(() => new Response('ok'));
  const app = new Hono()
    .onError((error, context) => context.text(error.message, 500))
    .use(requireEtag('build'))
    .get('/missing', handler)
    .post('/missing', handler);
  const response = await app.request('/missing');
  expect(response.status).toBe(500);
  expect(await response.text()).toContain('/missing');
  expect(handler).not.toHaveBeenCalled();
  expect(await app.request('/unknown')).toHaveProperty('status', 404);
  expect(await app.request('/missing', { method: 'POST' })).toHaveProperty('status', 200);
});

it('skips the handler only for the same representation', async () => {
  const handler = vi.fn(() => new Response('ok'));
  const app = new Hono().use(requireEtag('build')).get(
    '/read',
    declareEtag(() => 'v1'),
    handler,
  );
  const first = await app.request('/read');
  const headers = { 'if-none-match': first.headers.get('etag') as string };
  expect(await app.request('/read', { headers })).toHaveProperty('status', 304);
  expect(handler).toHaveBeenCalledTimes(1);
  expect(await app.request('/read?q=2', { headers })).toHaveProperty('status', 200);
});

it('checks a live response on every request and returns an empty 304 for identical data', async () => {
  const handler = vi.fn(() => new Response('live'));
  const app = new Hono().use(requireEtag()).get('/live', declareResponseEtag, handler);
  const tagResponse = await app.request('/live');
  const tag = tagResponse.headers.get('etag') as string;
  const response = await app.request('/live', { headers: { 'if-none-match': tag } });
  expect(handler).toHaveBeenCalledTimes(2);
  expect(response.status).toBe(304);
  expect(response.headers.get('etag')).toBe(tag);
  expect(await response.text()).toBe('');
});

it('refuses a route that declares two policies', async () => {
  const first = declareEtag(() => 'v1');
  const second = declareEtag(() => 'v2');
  const app = new Hono()
    .onError((error, context) => context.text(error.message, 500))
    .use(requireEtag())
    .get('/twice', first, second, (context) => context.text('ok'));
  const response = await app.request('/twice');
  expect(response.status).toBe(500);
  expect(await response.text()).toContain('Multiple ETag generators for GET /twice');
});
