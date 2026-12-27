import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { tokenStore } from '#src/api/token-store.ts';
import { PushSwitch } from '#src/components/features/settings/PushSwitch/PushSwitch.tsx';
import { isPushOn, stopPush } from '#src/lib/push.ts';
import { mockApi } from './support/harness.tsx';
import {
  badgedBrowser,
  browserWithoutWorker,
  forgetBrowser,
  pushBrowser,
  SUBSCRIBED_AS,
} from './support/push-browser.ts';

function show() {
  tokenStore.set('test-token');
  render(
    <Providers env="test">
      <PushSwitch />
    </Providers>,
  );
  return userEvent.setup();
}

afterEach(forgetBrowser);

describe('push notifications on this device', () => {
  it('says to install the app where the browser can’t take them', () => {
    show();
    expect(screen.getByText(/add the app to your home screen/)).toBeInTheDocument();
  });

  it('is off, rather than waiting for ever, where the app’s worker isn’t running', async () => {
    browserWithoutWorker();
    expect(await isPushOn()).toBe(false);
  });

  it('subscribes with the app’s key, then unsubscribes', async () => {
    const { pushManager, subscription } = pushBrowser();
    const api = mockApi({
      'GET /api/push/key': { publicKey: 'public-key' },
      'POST /api/push/subscriptions': { status: 201, body: { ok: true } },
      'DELETE /api/push/subscriptions': { ok: true },
    });
    const user = show();
    const toggle = await screen.findByRole('switch', { name: /Notify me on this device/ });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    await waitFor(() => {
      expect(toggle).toBeChecked();
    });
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: 'public-key',
    });
    expect(api.sent('POST', '/api/push/subscriptions')[0]?.body).toEqual(SUBSCRIBED_AS);
    await user.click(toggle);
    await waitFor(() => {
      expect(toggle).not.toBeChecked();
    });
    expect(api.sent('DELETE', '/api/push/subscriptions')[0]?.body).toEqual({
      endpoint: SUBSCRIBED_AS.endpoint,
    });
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  it('shows as on when already subscribed, and switches off even if the browser dropped it', async () => {
    const { forget } = pushBrowser({ subscribed: true });
    const api = mockApi({});
    const user = show();
    const toggle = await screen.findByRole('switch', { name: /Notify me on this device/ });
    await waitFor(() => {
      expect(toggle).toBeChecked();
    });
    forget();
    await user.click(toggle);
    await waitFor(() => {
      expect(toggle).not.toBeChecked();
    });
    expect(api.sent('DELETE', '/api/push/subscriptions')).toEqual([]);
  });

  it('says when notifications are blocked, or subscribing fails', async () => {
    pushBrowser({ permission: 'denied' });
    mockApi({});
    const user = show();
    await user.click(await screen.findByRole('switch', { name: /Notify me on this device/ }));
    expect(
      await screen.findByText(
        'Notifications are blocked for this app. Allow them in your settings, then try again.',
      ),
    ).toBeInTheDocument();
  });

  it('says when the push service refuses', async () => {
    pushBrowser({ subscribe: () => Promise.reject(new Error('Push service unavailable')) });
    mockApi({ 'GET /api/push/key': { publicKey: 'public-key' } });
    const user = show();
    const toggle = await screen.findByRole('switch', { name: /Notify me on this device/ });
    await user.click(toggle);
    expect(await screen.findByText('Push service unavailable')).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
  });

  it('stays off, in the browser too, when the server doesn’t hear of it', async () => {
    const { subscription } = pushBrowser();
    mockApi({
      'GET /api/push/key': { publicKey: 'public-key' },
      'POST /api/push/subscriptions': { status: 500, body: { error: 'Down' } },
    });
    const user = show();
    const toggle = await screen.findByRole('switch', { name: /Notify me on this device/ });
    await user.click(toggle);
    expect(await screen.findByText('Down')).toBeInTheDocument();
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(toggle).not.toBeChecked();
  });

  it('takes the number off the app’s icon when switched off or signing out', async () => {
    pushBrowser({ subscribed: true });
    const setAppBadge = badgedBrowser();
    mockApi({ 'DELETE /api/push/subscriptions': { ok: true } });
    const user = show();
    await user.click(
      await screen.findByRole('switch', { name: /Notify me on this device/, checked: true }),
    );
    await waitFor(() => {
      expect(setAppBadge.mock.calls).toEqual([[0]]);
    });
    stopPush();
    expect(setAppBadge.mock.calls).toEqual([[0], [0]]);
  });

  it('stops when signing out, if it was on, whatever the browser says', async () => {
    const on = pushBrowser({ subscribed: true });
    stopPush();
    await waitFor(() => {
      expect(on.subscription.unsubscribe).toHaveBeenCalled();
    });

    const off = pushBrowser();
    stopPush();
    await waitFor(() => {
      expect(off.pushManager.getSubscription).toHaveBeenCalled();
    });
    expect(off.subscription.unsubscribe).not.toHaveBeenCalled();

    const broken = pushBrowser({ subscribed: true });
    broken.pushManager.getSubscription.mockRejectedValue(new Error('Gone'));
    stopPush();
    await waitFor(() => {
      expect(broken.pushManager.getSubscription).toHaveBeenCalled();
    });
  });
});
