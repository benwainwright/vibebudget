import { beforeEach, describe, expect, test, vi } from 'vitest';
import { keepApartFromApp } from '#stories/support/keep-apart-from-app.ts';

const TOKEN = 'budget.token';

describe('Storybook, which shares the live app’s address', () => {
  const realStorage = localStorage;
  const realFetch = vi.fn<typeof fetch>();
  const openDatabase = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('localStorage', realStorage);
    vi.stubGlobal('indexedDB', { open: openDatabase });
    vi.stubGlobal('fetch', realFetch);
    realStorage.setItem(TOKEN, 'signed-in');
    realFetch.mockReset().mockResolvedValue(new Response('from outside'));
    keepApartFromApp();
  });

  test('answers API requests with made-up data', async () => {
    const reply = await fetch(`${location.origin}/api/rules`);
    expect(await reply.json()).toEqual([expect.objectContaining({ name: 'Corner Shop' })]);
    expect(realFetch).not.toHaveBeenCalled();
  });

  test.each(['POST', 'PUT', 'PATCH', 'DELETE'])('never passes on a %s request', async (method) => {
    const reply = await fetch(new Request(`${location.origin}/api/pots/sync`, { method }));
    expect(reply.ok).toBe(true);
    expect(realFetch).not.toHaveBeenCalled();
  });

  test('refuses an API request it has no answer for, rather than passing it on', async () => {
    const reply = await fetch(`${location.origin}/api/unheard-of`);
    expect(reply.status).toBe(404);
    expect(realFetch).not.toHaveBeenCalled();
  });

  test('still loads its own files', async () => {
    await fetch(`${location.origin}/storybook/index.json`);
    expect(realFetch).toHaveBeenCalledOnce();
  });

  test('can’t see or change what the app has stored', () => {
    expect(localStorage.getItem(TOKEN)).toBeNull();
    localStorage.setItem(TOKEN, 'made-up');
    localStorage.setItem('other', 'kept');
    expect([localStorage.length, localStorage.key(0), localStorage.key(5)]).toEqual([2, TOKEN, null]);
    localStorage.removeItem(TOKEN);
    expect(localStorage.getItem(TOKEN)).toBeNull();
    localStorage.clear();
    expect(realStorage.getItem(TOKEN)).toBe('signed-in');
  });

  test('keeps its own database', () => {
    indexedDB.open('budget-pages', 1);
    expect(openDatabase).toHaveBeenCalledWith('storybook.budget-pages', 1);
  });

  test('leaves the app’s notifications alone', async () => {
    expect(await navigator.serviceWorker.getRegistration()).toBeUndefined();
    await expect(navigator.serviceWorker.ready).rejects.toThrow('from Storybook');
  });
});
