import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

const ENDPOINT = 'https://localhost:9/this-device';

function standInForPushService(endpoint: string): void {
  const KEPT = 'e2e.push';
  const subscription = {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'public-key', auth: 'auth-key' } }),
    unsubscribe: () => {
      localStorage.removeItem(KEPT);
      return Promise.resolve(true);
    },
  };
  const pushManager = {
    getSubscription: () => Promise.resolve(localStorage.getItem(KEPT) === null ? null : subscription),
    subscribe: ({ applicationServerKey }: { applicationServerKey: string }) => {
      localStorage.setItem(KEPT, applicationServerKey);
      return Promise.resolve(subscription);
    },
  };
  Object.defineProperty(navigator.serviceWorker, 'ready', { value: Promise.resolve({ pushManager }) });
  Notification.requestPermission = () => Promise.resolve('granted');
}

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const app = await signedIn({ browser, api });
  await app.page.addInitScript(standInForPushService, ENDPOINT);
  return { api, app };
});

test('turns notifications on for this device, remembers it, and turns them off', async () => {
  const { app } = prepared();
  const { page, notifications } = app;
  const answered = (method: string) =>
    page.waitForResponse((response) => response.url().endsWith('/api/push/subscriptions') && response.request().method() === method);
  await notifications.goto();
  await expect(notifications.deviceSwitch).not.toBeChecked();

  const saving = answered('POST');
  await notifications.deviceSwitch.click();
  const saved = await saving;
  expect(saved.status()).toBe(201);
  expect(saved.request().postDataJSON()).toMatchObject({ endpoint: ENDPOINT });
  await expect(notifications.deviceSwitch).toBeChecked();
  await app.reload();
  await expect(notifications.deviceSwitch).toBeChecked();

  const removing = answered('DELETE');
  await notifications.deviceSwitch.click();
  const removed = await removing;
  expect(removed.ok()).toBe(true);
  await expect(notifications.deviceSwitch).not.toBeChecked();
});
