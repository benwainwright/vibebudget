import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const [monzo] = (await api.linkMonzo()) as [string];
  const accounts = await api.call<{ id: string; name: string }[]>({ method: 'GET', path: '/accounts' });
  const name = (accounts.find((account) => account.id === monzo) as { name: string }).name;
  const app = await signedIn({ browser, api });
  await app.accounts.goto();
  return { app, api, name };
});

test('adds what a Monzo export has and the app doesn’t', async () => {
  const { app, name } = prepared();
  const csv = [
    'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description',
    'tx_never_settled,24/10/2026,12:00:00,Card payment,Uber,,,-12.20,GBP,-12.20,GBP,,,,',
    'tx_pot_move,25/10/2026,12:00:00,Pot transfer,Savings Pot,,,-5.00,GBP,-5.00,GBP,,,,',
  ].join('\n');
  await app.accounts.menu(name, 'Fill gaps from a Monzo export');
  const dialog = app.page.getByRole('dialog', { name: 'Fill gaps from a Monzo export' });
  await dialog
    .getByLabel('Monzo export', { exact: true })
    .setInputFiles({ name: 'monzo.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await dialog.getByRole('button', { name: 'Add' }).click();
  const result = dialog.getByTestId('statement-result');
  await expect(result).toContainText('Added 1 transaction the app didn’t have, coming to -£12.20.');
  await expect(result).toContainText('Added 1 earlier move to and from pots');
  await dialog.getByRole('button', { name: 'OK' }).click();
  await expect(dialog).toBeHidden();
});
