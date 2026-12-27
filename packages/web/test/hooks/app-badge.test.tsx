import { useMutation } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATION_SETTINGS, NOTIFICATION_KINDS, recordOf } from '@budget/core';
import { useAppBadge } from '#src/components/features/frame/AppBadge/useAppBadge.ts';
import { badgedBrowser, forgetBrowser, pushBrowser } from '#test/support/push-browser.ts';
import { runHook } from '#test/support/run-hook.tsx';

const COUNTS = { overspent: 2, bills: 1, forecast: 1, uncategorised: 0, autoBudget: 0 };

const badgeOff = { notify: true, badge: false };

function useBadgeAndChange() {
  useAppBadge();
  return useMutation({ mutationFn: (work: () => Promise<unknown>) => work(), retry: false });
}

function run({ settings = DEFAULT_NOTIFICATION_SETTINGS, counts = () => COUNTS } = {}) {
  return runHook(useBadgeAndChange, {
    routes: {
      'GET /api/settings/notifications': settings,
      'GET /api/notifications/counts': counts,
    },
  });
}

afterEach(forgetBrowser);

describe('useAppBadge', () => {
  it('shows how many things need a look, for the kinds switched on', async () => {
    pushBrowser({ subscribed: true });
    const setAppBadge = badgedBrowser();
    run({ settings: { ...DEFAULT_NOTIFICATION_SETTINGS, overspent: badgeOff } });
    await waitFor(() => {
      expect(setAppBadge.mock.calls).toEqual([[2]]);
    });
  });

  it('counts again after a change is saved, but not after one that fails', async () => {
    pushBrowser({ subscribed: true });
    const setAppBadge = badgedBrowser();
    let overspent = 2;
    const hook = run({ counts: () => ({ ...COUNTS, overspent }) });
    await waitFor(() => {
      expect(setAppBadge.mock.calls).toEqual([[4]]);
    });
    overspent = 0;
    await hook.act(({ mutate }) => {
      mutate(() => Promise.reject(new Error('No')));
    });
    expect(hook.api.sent('GET', '/api/notifications/counts')).toHaveLength(1);
    await hook.act(({ mutateAsync }) => mutateAsync(() => Promise.resolve()));
    await waitFor(() => {
      expect(setAppBadge.mock.calls).toEqual([[4], [2]]);
    });
  });

  it('clears the badge without counting once no kind uses it', async () => {
    pushBrowser({ subscribed: true });
    const setAppBadge = badgedBrowser();
    const hook = run({ settings: recordOf(NOTIFICATION_KINDS, () => badgeOff) });
    await waitFor(() => {
      expect(setAppBadge.mock.calls).toEqual([[0]]);
    });
    expect(hook.api.sent('GET', '/api/notifications/counts')).toEqual([]);
  });

  it('copes with a browser that refuses', async () => {
    pushBrowser({ subscribed: true });
    const setAppBadge = badgedBrowser();
    setAppBadge.mockRejectedValue(new Error('Not allowed'));
    run();
    await waitFor(() => {
      expect(setAppBadge).toHaveBeenCalledWith(4);
    });
  });

  it('asks for nothing on a device with notifications off, or without badges', async () => {
    const { pushManager } = pushBrowser();
    const setAppBadge = badgedBrowser();
    const off = run();
    await waitFor(() => {
      expect(pushManager.getSubscription).toHaveBeenCalled();
    });
    await off.act(() => undefined);
    expect(off.api.requests).toEqual([]);
    expect(setAppBadge).not.toHaveBeenCalled();
    off.unmount();

    forgetBrowser();
    pushBrowser({ subscribed: true });
    const without = run();
    await without.act(() => undefined);
    expect(without.api.requests).toEqual([]);
  });
});
