import { definedOnly } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, NOW } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;

beforeEach(async () => {
  testApp = await createTestApp();
});
afterEach(async () => {
  await testApp.close();
});

const withToken = async ({ token, method, path, body }: { token: string; method: string; path: string; body?: unknown }) => {
  const response = await testApp.app.request(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
    ...definedOnly({ body: body === undefined ? undefined : JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as any };
};

describe('access tokens', () => {
  it('makes a token, shown once, that reads the API but changes nothing', async () => {
    const made = await testApp.call('POST', '/access-tokens', { name: 'Statement check' });
    expect(made.status).toBe(201);
    expect(made.body).toEqual({
      id: expect.any(String),
      name: 'Statement check',
      canChange: false,
      createdAt: NOW.toISOString(),
      lastUsedAt: null,
      token: expect.stringMatching(/^budget_pat_[\w-]{43}\.owner$/),
    });
    const { token } = made.body;
    expect((await withToken({ token, method: 'GET', path: '/accounts' })).status).toBe(200);
    expect(await withToken({ token, method: 'POST', path: '/accounts', body: { name: 'Cash', type: 'cash' } })).toEqual({
      status: 403,
      body: { error: 'This access token can only read' },
    });
    testApp.setNow(new Date('2026-12-15T09:00:00Z'));
    await withToken({ token, method: 'GET', path: '/accounts' });
    expect((await testApp.call('GET', '/access-tokens')).body).toEqual([
      { id: made.body.id, name: 'Statement check', canChange: false, createdAt: NOW.toISOString(), lastUsedAt: '2026-12-15T09:00:00.000Z' },
    ]);
  });

  it('lets a token that can change things change them, but never manage tokens', async () => {
    const { token } = (await testApp.call('POST', '/access-tokens', { name: 'Script', canChange: true })).body;
    expect((await withToken({ token, method: 'POST', path: '/accounts', body: { name: 'Cash', type: 'cash' } })).status).toBe(201);
    expect(await withToken({ token, method: 'GET', path: '/access-tokens' })).toEqual({
      status: 403,
      body: { error: 'Accounts and access tokens are managed from the app' },
    });
    expect((await withToken({ token, method: 'POST', path: '/access-tokens', body: { name: 'More' } })).status).toBe(403);
  });

  it('stops working once revoked, and refuses tokens it never made', async () => {
    const made = (await testApp.call('POST', '/access-tokens', { name: 'Old' })).body;
    expect(await testApp.call('DELETE', `/access-tokens/${String(made.id)}`)).toEqual({ status: 200, body: { ok: true } });
    expect(await withToken({ token: made.token, method: 'GET', path: '/accounts' })).toEqual({
      status: 401,
      body: { error: 'Not signed in' },
    });
    expect((await withToken({ token: 'budget_pat_made-up', method: 'GET', path: '/accounts' })).status).toBe(401);
    expect((await testApp.call('DELETE', `/access-tokens/${String(made.id)}`)).status).toBe(404);
    expect((await testApp.call('GET', '/access-tokens')).body).toEqual([]);
    expect((await testApp.call('POST', '/access-tokens', { name: ' ' })).status).toBe(400);
  });
});
