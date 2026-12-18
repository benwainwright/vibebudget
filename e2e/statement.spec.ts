import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Filling gaps in a Monzo account from the export Monzo's app makes.
let app: App;
let api: Api;
let name: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const [monzo] = (await api.linkBank('monzo')) as [string];
  const accounts = await api.call<{ id: string; name: string }[]>('GET', '/accounts');
  name = (accounts.find((account) => account.id === monzo) as { name: string }).name;
  app = await App.signedIn(browser, api);
  await app.accounts.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('adds what a Monzo export has and the app doesn’t', async () => {
  const csv = [
    'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description',
    'tx_never_settled,24/10/2026,12:00:00,Card payment,Uber,,,-12.20,GBP,-12.20,GBP,,,,',
    'tx_pot_move,25/10/2026,12:00:00,Pot transfer,Savings Pot,,,-5.00,GBP,-5.00,GBP,,,,',
  ].join('\n');
  await app.accounts.menu(name, 'Fill gaps from a Monzo export');
  const dialog = app.page.getByRole('dialog', { name: `Fill gaps in ${name}` });
  await dialog.getByLabel('Monzo export').setInputFiles({ name: 'monzo.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await dialog.getByRole('button', { name: 'Add what’s missing' }).click();
  const result = dialog.getByTestId('statement-result');
  await expect(result).toContainText('Added 1 transaction the app didn’t have, coming to -£12.20.');
  await expect(result).toContainText('Added 1 earlier move to and from pots');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toBeHidden();
});
