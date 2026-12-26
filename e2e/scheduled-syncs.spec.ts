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

test('brings in what Monzo never told the app about, once a day', async () => {
  const { app, api, monzo } = prepared();
  const { transactions } = app;
  await transactions.goto(monzo);
  await expect(transactions.pending('Coffee Cart')).toBeVisible();
  await api.bankSends({ amount: '-7.25', name: 'Quiet Bakery' });
  await app.reload();
  await expect(transactions.pending('Coffee Cart')).toBeVisible();
  await expect(transactions.transaction('Quiet Bakery')).toHaveCount(0);

  await api.schedulerCalls('sync');
  await app.reload();
  await expect(transactions.transaction('Quiet Bakery')).toContainText('-£7.25');
});

test('brings in a payment from a pot at the next minute’s check', async () => {
  const { app, api, monzo } = prepared();
  const { page, transactions } = app;
  await api.schedulerCalls('quick-sync');
  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-4.00', name: 'Noodle Bar' });
  await api.schedulerCalls('quick-sync');
  await page.goto(`/pots/${monzo}/pot_mock_holiday`);
  await expect(transactions.transaction('Noodle Bar')).toContainText('-£4.00');
});
