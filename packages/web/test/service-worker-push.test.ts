import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const SCRIPT = pathToFileURL(path.resolve(import.meta.dirname, '..', 'public', 'sw.js')).href;

async function serviceWorker(navigator: object) {
  type Listener = (event: unknown) => void;
  const listeners = new Map<string, Listener>();
  const showNotification = vi.fn(() => Promise.resolve());
  vi.stubGlobal('navigator', navigator);
  vi.stubGlobal('registration', { showNotification });
  vi.stubGlobal('addEventListener', (type: string, listener: Listener) =>
    listeners.set(type, listener),
  );
  vi.resetModules();
  await import(SCRIPT);
  const push = async (message: object) => {
    const work: Promise<unknown>[] = [];
    listeners.get('push')?.({
      data: { json: () => message },
      waitUntil: (promise: Promise<unknown>) => {
        work.push(promise);
      },
    });
    await Promise.all(work);
  };
  return { push, showNotification };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a push arriving with the app closed', () => {
  it('shows the notification and sets the number on the app’s icon', async () => {
    const setAppBadge = vi.fn(() => Promise.resolve());
    const { push, showNotification } = await serviceWorker({ setAppBadge });
    await push({ card: 'bills', title: 'A bill might bounce', body: 'Rent', url: '/', badge: 3 });
    expect(setAppBadge).toHaveBeenCalledExactlyOnceWith(3);
    expect(showNotification).toHaveBeenCalledWith(
      'A bill might bounce',
      expect.objectContaining({ body: 'Rent', tag: 'bills' }),
    );
  });

  it('leaves the number alone when the push has none', async () => {
    const setAppBadge = vi.fn(() => Promise.resolve());
    const { push, showNotification } = await serviceWorker({ setAppBadge });
    await push({ title: 'Auto budget ran', badge: null });
    expect(setAppBadge).not.toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledOnce();
  });

  it.each([
    ['has no badges', {}],
    ['refuses one', { setAppBadge: () => Promise.reject(new Error('Not allowed')) }],
  ])('still notifies where the browser %s', async (_why, navigator) => {
    const { push, showNotification } = await serviceWorker(navigator);
    await push({ title: 'A bill might bounce', badge: 1 });
    expect(showNotification).toHaveBeenCalledOnce();
  });
});
