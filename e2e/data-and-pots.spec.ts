import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Exporting everything and importing it again, Monzo pots in the sidebar,
// and searching payees.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let current: string;
let exported: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 100)).id;
  const ids = await api.categories({ Everyday: ['Groceries'] });
  await api.transaction(current, 'Bakery', -4, { categoryId: ids.Groceries, note: 'Birthday cake', tags: ['party'] });
  app = await App.signedIn(browser, api);
  await app.data.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('exports everything to a file', async () => {
  const download = await app.data.export();
  expect(download.suggestedFilename()).toMatch(/^budget-\d{4}-\d{2}-\d{2}\.json$/);
  exported = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(exported);
  await expect(app.data.notice('Exported 2 transactions')).toBeVisible();
  const data = JSON.parse(await readFile(exported, 'utf8'));
  expect(data.format).toBe('budget-export');
});

test('imports a file, replacing everything that was there', async () => {
  const { data, transactions, shell } = app;
  await api.transaction(current, 'After the export', -1);
  const confirm = await data.import(exported);
  await expect(confirm).toContainText('replaced by budget-');
  await confirm.getByRole('button', { name: 'Replace everything' }).click();
  await expect(data.notice('Imported 2 transactions in 1 accounts')).toBeVisible();

  await shell.go('Transactions');
  await expect(transactions.transaction('After the export')).toHaveCount(0);
  await expect(transactions.note('Bakery')).toHaveText('Birthday cake');
  await expect(transactions.tag('Bakery', 'party')).toBeVisible();
});

test('searches payees', async () => {
  const { payees, shell } = app;
  await shell.go('Payees');
  await expect(payees.payee('Bakery')).toBeVisible();
  await payees.search('bak');
  await expect(payees.payee('Bakery')).toBeVisible();
  await expect(payees.payee('Starting balance')).toHaveCount(0);
  await payees.search('nothing like it');
  await expect(app.page.getByText('No payees match.')).toBeVisible();
});

test('shows Monzo pots in the sidebar, each with its own page', async () => {
  const { shell, pot } = app;
  await api.linkBank('monzo');
  await app.reload();
  await expect(shell.pot('Holiday')).toContainText('£100.00');
  await shell.pot('Holiday').click();
  await expect(shell.heading('Holiday')).toBeVisible();
  await expect(pot.balance).toHaveText('£100.00');
  await expect(app.page.getByText('No part of the budget is kept in this pot.')).toBeVisible();
  await expect(pot.moves).toContainText('£100.00');
});

test('hides a pot from the sidebar', async () => {
  const { shell } = app;
  await shell.togglePot('Later');
  await expect(shell.pot('Later')).toHaveCount(0);
  await expect(shell.pot('Bills')).toBeVisible();
  await app.reload();
  await expect(shell.pot('Holiday')).toBeVisible();
  await expect(shell.pot('Later')).toHaveCount(0);
});
