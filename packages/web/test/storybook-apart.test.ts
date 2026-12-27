import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { NotificationInstance } from 'antd/es/notification/interface';
import { holdNotification } from '#src/notify/notify.ts';
import { browser } from '#src/lib/sent-to-monzo.ts';
import { chooseReplies } from '#stories/support/chosen-replies.ts';
import { keepApartFromApp } from '#stories/support/keep-apart-from-app.ts';
import { DOWN } from '#stories/support/refusal.ts';
import '#stories/support/stay-in-storybook.ts';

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
    chooseReplies({});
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
    expect([localStorage.length, localStorage.key(0), localStorage.key(5)]).toEqual([
      2,
      TOKEN,
      null,
    ]);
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

  test('lets a story choose its own replies, failures included', async () => {
    chooseReplies({ 'GET /api/rules': [], 'GET /api/payees': DOWN });
    const [chosen, failed] = [
      await fetch(`${location.origin}/api/rules`),
      await fetch(`${location.origin}/api/payees`),
    ];
    expect(await chosen.json()).toEqual([]);
    expect(failed.status).toBe(400);
    expect(realFetch).not.toHaveBeenCalled();
  });

  test('doesn’t leave for another site', () => {
    const info = vi.fn();
    holdNotification({ info } as unknown as NotificationInstance);
    browser.go('https://auth.monzo.com');
    expect(info.mock.calls.flat()).toMatchObject([
      { title: 'In the app, this opens another page. Storybook stays here.' },
    ]);
  });
});
