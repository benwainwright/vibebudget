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

test('syncs nothing for a caller without the scheduler’s secret', async () => {
  const { api } = prepared();
  for (const job of ['sync', 'quick-sync', 'midnight'] as const) {
    const refused = await api.schedulerCalls(job, 'a guess');
    expect(refused.status(), job).toBe(403);
  }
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

  const synced = await api.schedulerCalls('sync');
  expect(synced.ok()).toBe(true);
  await app.reload();
  await expect(transactions.transaction('Quiet Bakery')).toContainText('-£7.25');
});

test('checks every minute, and syncs only once money has moved', async () => {
  const { app, api, monzo } = prepared();
  const { page, transactions } = app;
  await api.schedulerCalls('quick-sync');
  const unchanged = await api.schedulerCalls('quick-sync');
  expect(await unchanged.json()).toEqual({ results: [] });

  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-4.00', name: 'Noodle Bar' });
  const changed = await api.schedulerCalls('quick-sync');
  expect(await changed.json()).not.toEqual({ results: [] });
  await page.goto(`/pots/${monzo}/pot_mock_holiday`);
  await expect(transactions.transaction('Noodle Bar')).toContainText('-£4.00');
});

test('leaves the bank alone at midnight unless a new month’s money is due to move', async () => {
  const { api } = prepared();
  const midnight = await api.schedulerCalls('midnight');
  expect(await midnight.json()).toMatchObject({ people: [{ results: [] }] });
});
