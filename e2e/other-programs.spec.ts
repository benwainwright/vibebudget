import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const [monzo] = (await api.linkMonzo()) as [string];
  const app = await signedIn({ browser, api });
  return { app, api, monzo };
});

test('leaves out a payment that was declined', async () => {
  const { api, app, monzo } = prepared();
  const payment = await api.monzoPayment({
    amount: '-9.00',
    name: 'Declined shop',
    options: { pending: true },
  });
  await api.monzoTells('transaction.updated', { ...payment, decline_reason: 'INSUFFICIENT_FUNDS' });
  await app.transactions.goto(monzo);
  await expect(app.transactions.transactions.first()).toBeVisible();
  await expect(app.transactions.pending('Declined shop')).toHaveCount(0);
});
