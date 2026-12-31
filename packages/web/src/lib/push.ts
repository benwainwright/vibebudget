import { requirePresent } from '@budget/core';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { clearBadge } from './badge.ts';

export function canPush(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in globalThis && 'Notification' in globalThis;
}

export function stopPush(): void {
  clearBadge();
  if (!canPush()) {
    return;
  }
  void navigator.serviceWorker.ready
    .then((registration) => registration.pushManager.getSubscription())
    .then((subscription) => subscription?.unsubscribe())
    .catch(() => undefined);
}

const register = async (subscription: PushSubscription) => {
  try {
    const given = requirePresent(subscription.toJSON().keys);
    const keys = { p256dh: requirePresent(given['p256dh']), auth: requirePresent(given['auth']) };
    await unwrap(client.push.subscriptions.$post({ json: { endpoint: subscription.endpoint, keys } }));
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
};

export async function subscribePush(): Promise<void> {
  const registration = await navigator.serviceWorker.ready;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notifications are blocked for this app. Allow them in your settings, then try again.');
  }
  const { publicKey } = await unwrap(client.push.key.$get());
  await register(await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
}

const findCurrentSubscription = async () => {
  const registration = await navigator.serviceWorker.getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
};

export const isPushOn = async (): Promise<boolean> => (await findCurrentSubscription()) !== null;

export async function unsubscribePush(): Promise<void> {
  const subscription = await findCurrentSubscription();
  if (!subscription) {
    return;
  }
  await unwrap(client.push.subscriptions.$delete({ json: { endpoint: subscription.endpoint } }));
  await subscription.unsubscribe();
  clearBadge();
}
