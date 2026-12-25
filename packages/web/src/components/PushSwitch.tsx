import { Alert } from 'antd';
import { useEffect, useState } from 'react';
import { client, unwrap } from '../api.ts';
import { notifyError } from '../notify.ts';
import { Muted, SwitchField } from '../ui.tsx';

/** Whether this browser can get push notifications at all. */
export function canPush(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/**
 * Stops push notifications on this device, as when signing out: whoever signs
 * in next mustn't get your warnings. The server forgets a device once a
 * notification can't reach it.
 */
export function stopPush(): void {
  if (!canPush()) return;
  void navigator.serviceWorker.ready
    .then((registration) => registration.pushManager.getSubscription())
    .then((subscription) => subscription?.unsubscribe())
    // Nothing to be done about it, and it mustn't get in the way of signing out.
    .catch(() => undefined);
}

/**
 * Turns on push notifications on this device, for when a warning on the
 * home page turns red while the app is closed.
 */
export function PushSwitch() {
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const supported = canPush();

  useEffect(() => {
    if (!supported) return;
    void navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        setSubscribed(subscription !== null);
      });
  }, [supported]);

  if (!supported) {
    return (
      <Muted small>
        To be told when a warning turns red, add the app to your home screen, open it from there, and switch notifications on here.
      </Muted>
    );
  }

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      if (on) {
        if ((await Notification.requestPermission()) !== 'granted') {
          notifyError(new Error('Notifications are blocked for this app. Allow them in your settings, then try again.'));
          return;
        }
        const { publicKey } = await unwrap(client.push.key.$get());
        const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
        const { endpoint, keys } = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        try {
          await unwrap(client.push.subscriptions.$post({ json: { endpoint, keys } }));
        } catch (error) {
          // The server doesn't know of it, so nothing would ever arrive though this said it was on.
          await subscription.unsubscribe();
          throw error;
        }
        setSubscribed(true);
      } else {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await unwrap(client.push.subscriptions.$delete({ json: { endpoint: subscription.endpoint } }));
          await subscription.unsubscribe();
        }
        setSubscribed(false);
      }
    } catch (error) {
      notifyError(error as Error);
    } finally {
      setBusy(false);
    }
  };

  return subscribed === null ? (
    <Alert type="info" title="Checking notifications…" />
  ) : (
    <SwitchField
      label="Notify me on this device"
      description="When a sync turns a warning red (an overspent category, a bill that might bounce, money running out, or a transaction no rule could categorise), even with the app closed. Tap it to open the home page."
      checked={subscribed}
      disabled={busy}
      onChange={(on) => void change(on)}
    />
  );
}
