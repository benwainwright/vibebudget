import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchForUpdates } from '../src/updates.ts';

const page = (script: string) => `<html><script type="module" crossorigin src="/assets/${script}"></script></html>`;
const RUNNING = '/assets/index-old.js';

describe('coming back to the app', () => {
  const reload = vi.fn();
  let answer: () => Promise<Response>;
  let stop: () => void;

  const comeBack = async (state: DocumentVisibilityState = 'visible') => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
    // Lets the check fetch and read the page.
    await new Promise((resolve) => setTimeout(resolve));
  };

  beforeEach(() => {
    reload.mockReset();
    answer = async () => new Response(page('index-new.js'));
    vi.stubGlobal(
      'fetch',
      vi.fn(() => answer()),
    );
    stop = watchForUpdates(RUNNING, reload);
  });

  afterEach(() => {
    stop();
    document.body.innerHTML = '';
  });

  it('loads a newer version, asking the server rather than any cache', async () => {
    await comeBack();
    expect(fetch).toHaveBeenCalledWith('/', { cache: 'no-store' });
    expect(reload).toHaveBeenCalledOnce();
  });

  it('stays put when it’s already the newest', async () => {
    answer = async () => new Response(page('index-old.js'));
    await comeBack();
    expect(fetch).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });

  it('stays put when the answer isn’t the app, or there’s none', async () => {
    answer = async () => new Response(page('index-new.js'), { status: 500 });
    await comeBack();
    answer = async () => new Response('<html>Sign in to the Wi-Fi</html>');
    await comeBack();
    answer = () => Promise.reject(new Error('offline'));
    await comeBack();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(reload).not.toHaveBeenCalled();
  });

  it('doesn’t look while it’s going into the background, or once stopped', async () => {
    await comeBack('hidden');
    stop();
    await comeBack();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never interrupts what you’re in the middle of', async () => {
    document.body.innerHTML = '<input />';
    document.querySelector('input')?.focus();
    await comeBack();
    document.body.innerHTML = '<div class="ant-drawer ant-drawer-open"></div>';
    await comeBack();
    document.body.innerHTML = '<div class="ant-modal-wrap"></div>';
    await comeBack();
    expect(fetch).not.toHaveBeenCalled();

    // Opened while it was looking.
    document.body.innerHTML = '';
    answer = async () => {
      document.body.innerHTML = '<div class="ant-modal-wrap"></div>';
      return new Response(page('index-new.js'));
    };
    await comeBack();
    expect(reload).not.toHaveBeenCalled();

    answer = async () => new Response(page('index-new.js'));
    // A dialog that was closed stays in the page, hidden. A focused button isn't a field.
    document.body.innerHTML = '<div class="ant-modal-wrap" style="display: none;"></div><button>Sync</button>';
    document.querySelector('button')?.focus();
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });
});
