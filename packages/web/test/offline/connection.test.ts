import { CHANGE_KEY_HEADER, CHANGED_ELSEWHERE, STILL_SAVING } from '@budget/core';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '#src/api/token-store.ts';
import { createQueryClient } from '#src/app/query-client.ts';
import { reconnectNow, watchConnection } from '#src/offline/connection.ts';
import { fetchOrKeep } from '#src/offline/fetch-or-keep.ts';
import { keptChanges } from '#src/offline/kept-changes.ts';
import { sending } from '#src/offline/sending.ts';
import { schedulePotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { mockApi } from '#test/support/harness.tsx';
import { goOffline, kept, signInAs } from '#test/support/offline.ts';

vi.mock('#src/pot-sync/schedule-pot-sync.ts');

const HEALTHY = { 'GET /api/health': { ok: true } };
const ASSIGN = '/api/budget/2026-12/categories/food';

const stops: (() => void)[] = [];

const watch = () => {
  const queryClient = new QueryClient();
  stops.push(watchConnection(queryClient));
  return queryClient;
};

const isOnline = () => onlineManager.isOnline();

const later = (milliseconds = 0) => vi.advanceTimersByTimeAsync(milliseconds);

const askForAccounts = async (): Promise<unknown> => {
  const response = await fetchOrKeep(new URL('/api/accounts', location.origin), { method: 'GET' });
  return response.json();
};

beforeEach(() => {
  vi.useFakeTimers();
  signInAs('ben');
});

afterEach(() => {
  for (const stop of stops.splice(0)) {
    stop();
  }
  vi.useRealTimers();
});

describe('the connection', () => {
  it('is tried again a second after it drops, then every 15 seconds', async () => {
    const api = mockApi({});
    watch();
    dispatchEvent(new Event('offline'));
    expect(isOnline()).toBe(false);
    await later(999);
    expect(api.requests).toHaveLength(0);
    await later(1);
    expect(api.sent('GET', '/api/health')).toHaveLength(1);
    await later(15_000);
    expect(api.sent('GET', '/api/health')).toHaveLength(2);
    expect(isOnline()).toBe(false);
  });

  it.each([
    ['the browser says it’s back', () => dispatchEvent(new Event('online'))],
    ['the app is opened again', () => document.dispatchEvent(new Event('visibilitychange'))],
    [
      'you ask',
      () => {
        reconnectNow();
      },
    ],
  ])('is tried straight away when %s', async (_when, tell) => {
    mockApi(HEALTHY);
    watch();
    goOffline();
    tell();
    await later();
    expect(isOnline()).toBe(true);
  });

  it('isn’t back when a sign-in page for the wifi answers instead', async () => {
    watch();
    goOffline();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('<html></html>'))),
    );
    await later(1000);
    expect(isOnline()).toBe(false);
  });

  it('fetches what was lost when it dropped once it’s back', async () => {
    const api = mockApi({ 'GET /api/accounts': [{ id: 'bank' }] });
    api.fetch.mockRejectedValueOnce(new TypeError('Load failed'));
    const queryClient = createQueryClient();
    queryClient.mount();
    const loaded = queryClient.query({ queryKey: ['accounts'], queryFn: askForAccounts });
    await later();
    expect(isOnline()).toBe(false);
    expect(api.sent('GET', '/api/accounts')).toHaveLength(0);
    onlineManager.setOnline(true);
    await expect(loaded).resolves.toEqual([{ id: 'bank' }]);
    queryClient.unmount();
  });

  it('starts offline when the browser says so', async () => {
    mockApi({});
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    watch();
    await later();
    expect(isOnline()).toBe(false);
  });

  it('is left alone once nothing follows it', async () => {
    const api = mockApi({});
    watch();
    dispatchEvent(new Event('offline'));
    dispatchEvent(new Event('online'));
    stops.pop()?.();
    await later(60_000);
    expect(api.requests).toHaveLength(1);
  });
});

describe('being back online', () => {
  it('sends what was kept in order, with its key and what was seen, then fetches afresh', async () => {
    const seen: unknown[] = [];
    const api = mockApi({
      ...HEALTHY,
      [`PUT ${ASSIGN}`]: () => {
        seen.push([isOnline(), sending.isSending()]);
        return { ok: true };
      },
      'DELETE /api/rules/r1': { ok: true },
    });
    keptChanges.add([
      kept({ was: 4000 }),
      kept({ id: 'k2', method: 'DELETE', path: '/api/rules/r1', body: undefined }),
    ]);
    const queryClient = watch();
    queryClient.setQueryData(['accounts'], []);
    expect(isOnline()).toBe(false);
    await later();
    expect(isOnline()).toBe(true);
    expect(seen).toEqual([[false, true]]);
    expect(api.requests.map(({ method }) => method)).toEqual(['GET', 'PUT', 'DELETE']);
    expect(api.requests[1]).toMatchObject({ body: { amount: 5000, was: 4000 } });
    expect(api.requests[1]?.headers.get(CHANGE_KEY_HEADER)).toBe('k1');
    expect(keptChanges.all()).toEqual([]);
    expect(queryClient.getQueryState(['accounts'])?.isInvalidated).toBe(true);
    expect(schedulePotSync).toHaveBeenCalledExactlyOnceWith(queryClient);
  });

  it('takes turns with other tabs where the browser can', async () => {
    const request = vi.fn((_name: string, work: () => Promise<unknown>) => work());
    vi.stubGlobal('navigator', { onLine: true, locks: { request } });
    mockApi({ ...HEALTHY, [`PUT ${ASSIGN}`]: { ok: true } });
    keptChanges.add([kept()]);
    watch();
    await later();
    expect(request).toHaveBeenCalledOnce();
    expect(isOnline()).toBe(true);
  });

  it('gives what was added its real id in the changes after it', async () => {
    const api = mockApi({
      ...HEALTHY,
      'POST /api/transactions/by-hand': { id: 't9' },
      'DELETE /api/transactions/t9': { ok: true },
    });
    keptChanges.add([
      kept({ method: 'POST', path: '/api/transactions/by-hand', makes: 'optimistic-1' }),
      kept({ id: 'k2', method: 'DELETE', path: '/api/transactions/optimistic-1', body: undefined }),
    ]);
    watch();
    await later();
    expect(api.sent('DELETE', '/api/transactions/t9')).toHaveLength(1);
  });

  it('counts deleting something already gone as done', async () => {
    mockApi(HEALTHY);
    keptChanges.add([kept({ method: 'DELETE', path: '/api/rules/r1', body: undefined })]);
    watch();
    await later();
    expect(keptChanges.all()).toEqual([]);
  });
});

describe('a change that can’t be saved', () => {
  it('waits for you when it was changed elsewhere, taking your later edits of the same thing with it', async () => {
    const reply = {
      status: 409,
      body: { error: 'It was changed to £45.00 in the meantime', code: CHANGED_ELSEWHERE },
    };
    const api = mockApi({
      ...HEALTHY,
      [`PUT ${ASSIGN}`]: reply,
      'DELETE /api/rules/r1': { ok: true },
    });
    keptChanges.add([
      kept({ was: 4000 }),
      kept({ id: 'k2', method: 'DELETE', path: '/api/rules/r1', body: undefined }),
      kept({ id: 'k3', was: 5000, body: { amount: 6000 }, label: 'Assign £60.00 to Groceries' }),
    ]);
    watch();
    await later();
    expect(isOnline()).toBe(true);
    expect(api.sent('PUT', ASSIGN)).toHaveLength(1);
    expect(keptChanges.all()).toEqual([
      expect.objectContaining({
        id: 'k1',
        body: { amount: 6000 },
        label: 'Assign £60.00 to Groceries',
        trouble: { message: 'It was changed to £45.00 in the meantime', isClash: true },
      }),
    ]);
    expect(schedulePotSync).not.toHaveBeenCalled();
  });

  it('says why when it’s refused', async () => {
    mockApi({
      ...HEALTHY,
      'POST /api/recurring/s1': { status: 400, body: { error: 'Choose a date' } },
    });
    keptChanges.add([kept({ method: 'POST', path: '/api/recurring/s1', body: undefined })]);
    watch();
    await later();
    expect(keptChanges.all()).toMatchObject([
      { trouble: { message: 'Choose a date', isClash: false } },
    ]);
  });

  it('is given up on after the server fails it three times', async () => {
    const statuses = [500, 429, 503];
    const api = mockApi({
      ...HEALTHY,
      [`PUT ${ASSIGN}`]: () => ({ status: statuses.shift(), body: {} }),
    });
    keptChanges.add([kept()]);
    watch();
    await later(16_000);
    expect(isOnline()).toBe(false);
    expect(keptChanges.waiting()).toMatchObject([{ tries: 2 }]);
    await later(15_000);
    expect(isOnline()).toBe(true);
    expect(api.sent('PUT', ASSIGN)).toHaveLength(3);
    expect(keptChanges.all()).toMatchObject([
      { trouble: { message: 'Budget couldn’t save this. Try it again in a while.' } },
    ]);
  });

  it('is tried again later while the server is still saving it, or the connection drops again', async () => {
    const replies = [
      () => ({ status: 409, body: { error: 'Still saving', code: STILL_SAVING } }),
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => ({ ok: true }),
    ];
    mockApi({ ...HEALTHY, [`PUT ${ASSIGN}`]: () => replies.shift()?.() });
    keptChanges.add([kept()]);
    watch();
    await later(16_000);
    expect(keptChanges.waiting()).toMatchObject([{ tries: 0 }]);
    await later(15_000);
    expect(keptChanges.all()).toEqual([]);
  });

  it('is kept when the session has ended, until you sign in again', async () => {
    mockApi({ ...HEALTHY, [`PUT ${ASSIGN}`]: { status: 401, body: { error: 'Not signed in' } } });
    keptChanges.add([kept()]);
    watch();
    await later();
    expect(tokenStore.get()).toBeNull();
    signInAs('ben');
    expect(keptChanges.waiting()).toHaveLength(1);
  });
});
