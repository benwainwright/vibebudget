import { describe, expect, it, vi } from 'vitest';
import { ApiError, SIGNED_OUT_EVENT, client, tokenStore, unwrap } from '../src/api.ts';
import { mockApi } from './harness.tsx';

describe('api client', () => {
  it('sends the session token', async () => {
    const api = mockApi({ 'GET /api/accounts': [] });
    tokenStore.set('abc');
    await unwrap(client.accounts.$get());
    expect(api.requests[0]?.headers.get('authorization')).toBe('Bearer abc');
  });

  it('asks afresh for the home page’s data after a change, even one that failed, or in a new build, and for nothing else', async () => {
    const api = mockApi({ 'GET /api/dashboard': {}, 'GET /api/transactions': { items: [], nextCursor: null }, 'POST /api/groups': {} });
    localStorage.removeItem('budget.cacheVersion');
    await unwrap(client.dashboard.$get());
    await unwrap(client.transactions.$get({ query: {} }));
    expect(api.requests.map((request) => request.cacheVersion)).toEqual([`${__BUILD_ID__}.0`, null]);
    await unwrap(client.groups.$post({ json: { name: 'Bills' } }));
    await unwrap(client.dashboard.$get());
    expect(api.requests.at(-1)?.cacheVersion).toBe(`${__BUILD_ID__}.1`);
    mockApi({ 'POST /api/groups': { status: 400, body: { error: 'No' } } });
    await expect(unwrap(client.groups.$post({ json: { name: 'Bills' } }))).rejects.toThrow('No');
    expect(localStorage.getItem('budget.cacheVersion')).toBe('2');
  });

  it('signs out when the session has expired', async () => {
    mockApi({ 'GET /api/accounts': { status: 401, body: { error: 'Not signed in' } } });
    tokenStore.set('abc');
    const listener = vi.fn();
    window.addEventListener(SIGNED_OUT_EVENT, listener);
    await expect(unwrap(client.accounts.$get())).rejects.toEqual(new ApiError(401, 'Not signed in'));
    expect(tokenStore.get()).toBeNull();
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(SIGNED_OUT_EVENT, listener);
  });

  it('does not fire a sign-out event when there was no session', async () => {
    mockApi({ 'POST /api/auth/login': { status: 401, body: { error: 'Wrong password' } } });
    const listener = vi.fn();
    window.addEventListener(SIGNED_OUT_EVENT, listener);
    await expect(unwrap(client.auth.login.$post({ json: { password: 'x' } }))).rejects.toThrow('Wrong password');
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener(SIGNED_OUT_EVENT, listener);
  });

  it('explains validation errors and unreadable responses', async () => {
    mockApi({ 'POST /api/groups': { status: 400, body: { success: false, error: { issues: [] } } } });
    tokenStore.set('abc');
    await expect(unwrap(client.groups.$post({ json: { name: '' } }))).rejects.toThrow(/check what you entered/);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not json', { status: 500 })),
    );
    const error = await unwrap(client.accounts.$get()).catch((caught: ApiError) => caught);
    expect(error).toMatchObject({ status: 500 });
  });
});
