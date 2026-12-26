import { expect, test } from '@playwright/test';
import { API_URL } from './environment.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const PUBLIC = { 'x-forwarded-proto': 'https', host: 'budget.example.com' };

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const [monzo] = (await api.linkMonzo()) as [string];
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api, monzo };
});

const fromAnywhere = async (path: string) => {
  const { api } = prepared();
  const response = await api.request.post(`${API_URL}${path}`, { headers: { ...PUBLIC, authorization: `Bearer ${api.token}` } });
  expect(response.ok()).toBe(true);
  return response.json() as Promise<unknown>;
};

test('asks Monzo for live updates once the app has a public address, replacing an old one', async () => {
  const { app, monzo } = prepared();
  const statuses = await fromAnywhere('/bank/webhooks/check');
  expect(statuses).toMatchObject([{ accountId: monzo, error: null }]);
  await app.accounts.goto();
  await expect(app.accounts.liveUpdates(monzo)).toContainText('Live updates to budget.example.com');
  await app.accounts.liveUpdates(monzo).getByRole('button', { name: 'Check live updates' }).click();
  await expect(app.accounts.liveUpdates(monzo)).toContainText('Live updates to budget.example.com');
});

test('leaves out a payment that was declined', async () => {
  const { api, app, monzo } = prepared();
  const payment = await api.monzoPayment({ amount: '-9.00', name: 'Declined shop', options: { pending: true } });
  await api.monzoTells('transaction.updated', { ...payment, decline_reason: 'INSUFFICIENT_FUNDS' });
  await app.transactions.goto(monzo);
  await expect(app.transactions.transactions.first()).toBeVisible();
  await expect(app.transactions.pending('Declined shop')).toHaveCount(0);
});
