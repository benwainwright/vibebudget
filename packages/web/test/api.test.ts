import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/api-error.ts';
import { SIGNED_OUT_EVENT, tokenStore } from '../src/api/token-store.ts';
import { client } from '../src/api/client.ts';
import { unwrap } from '../src/api/unwrap.ts';
import { mockApi } from './harness.tsx';

describe('api client', () => {
  it('sends the session token', async () => {
    const api = mockApi({ 'GET /api/accounts': [] });
    tokenStore.set('abc');
    await unwrap(client.accounts.$get());
    expect(api.requests[0]?.headers.get('authorization')).toBe('Bearer abc');
  });

  it('signs out when the session has expired', async () => {
    mockApi({ 'GET /api/accounts': { status: 401, body: { error: 'Not signed in' } } });
    tokenStore.set('abc');
    const listener = vi.fn();
    globalThis.addEventListener(SIGNED_OUT_EVENT, listener);
    await expect(unwrap(client.accounts.$get())).rejects.toEqual(new ApiError({ status: 401, message: 'Not signed in' }));
    expect(tokenStore.get()).toBeNull();
    expect(listener).toHaveBeenCalledOnce();
    globalThis.removeEventListener(SIGNED_OUT_EVENT, listener);
  });

  it('stays signed in when what’s refused was asked with an earlier session', async () => {
    mockApi({
      'GET /api/accounts': () => {
        tokenStore.set('newer');
        return { status: 401, body: { error: 'Not signed in' } };
      },
    });
    tokenStore.set('abc');
    const listener = vi.fn();
    globalThis.addEventListener(SIGNED_OUT_EVENT, listener);
    await expect(unwrap(client.accounts.$get())).rejects.toThrow('Not signed in');
    expect(tokenStore.get()).toBe('newer');
    expect(listener).not.toHaveBeenCalled();
    globalThis.removeEventListener(SIGNED_OUT_EVENT, listener);
  });

  it('does not fire a sign-out event when there was no session', async () => {
    mockApi({ 'POST /api/auth/login': { status: 401, body: { error: 'Wrong password' } } });
    const listener = vi.fn();
    globalThis.addEventListener(SIGNED_OUT_EVENT, listener);
    await expect(unwrap(client.auth.login.$post({ json: { password: 'x' } }))).rejects.toThrow('Wrong password');
    expect(listener).not.toHaveBeenCalled();
    globalThis.removeEventListener(SIGNED_OUT_EVENT, listener);
  });

  it('explains validation errors and unreadable responses', async () => {
    mockApi({ 'POST /api/groups': { status: 400, body: { success: false, error: { issues: [] } } } });
    tokenStore.set('abc');
    await expect(unwrap(client.groups.$post({ json: { name: '' } }))).rejects.toThrow(/check what you entered/);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not json', { status: 500 })),
    );
    const error = await unwrap(client.accounts.$get()).catch((error_: ApiError) => error_);
    expect(error).toMatchObject({ status: 500 });
  });
});
