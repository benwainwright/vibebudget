import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { API_URL } from '../playwright.config.ts';
import { Api, MONTH, pounds } from './support.ts';

// Exporting everything and importing it again, Monzo pots in the sidebar,
// and searching payees.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let current: string;
let groceries: string;
let exported: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 100)).id;
  const ids = await api.categories({ Everyday: ['Groceries'] });
  groceries = ids.Groceries as string;
  await api.transaction(current, 'Bakery', -4, { categoryId: groceries, note: 'Birthday cake', tags: ['party'] });
  app = await App.signedIn(browser, api);
  await app.data.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('makes a read-only access token that another program can use, until revoked', async ({ playwright }) => {
  await app.data.gotoTokens();
  const token = await app.data.makeToken('Statement check');
  expect(token).toMatch(/^budget_pat_/);
  const other = await playwright.request.newContext({ extraHTTPHeaders: { authorization: `Bearer ${token}` } });
  const accounts = await other.get(`${API_URL}/accounts`);
  expect(accounts.ok()).toBe(true);
  expect(((await accounts.json()) as { name: string }[]).map((account) => account.name)).toContain('Current');
  expect((await other.post(`${API_URL}/accounts`, { data: { name: 'Cash', type: 'cash' } })).status()).toBe(403);
  await app.reload();
  await expect(app.data.token('Statement check')).toContainText('Read only');
  await expect(app.data.token('Statement check')).toContainText('last used');
  await app.data.revokeToken('Statement check');
  await expect(app.data.token('Statement check')).toHaveCount(0);
  expect((await other.get(`${API_URL}/accounts`)).status()).toBe(401);
  await other.dispose();
});

test('exports everything to a file', async () => {
  await app.data.goto();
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
  await shell.goToSetting('Payees');
  await expect(payees.payee('Bakery')).toBeVisible();
  await payees.search('bak');
  await expect(payees.payee('Bakery')).toBeVisible();
  await expect(payees.payee('Starting balance')).toHaveCount(0);
  await payees.search('nothing like it');
  await expect(app.page.getByText('No payees match.')).toBeVisible();
});

test('tags a payee, and finds its transactions by the tag', async () => {
  const { payees, shell, transactions } = app;
  await payees.search('');
  await payees.tag('Bakery', 'treats');
  await expect(payees.payee('Bakery')).toContainText('treats');
  await shell.go('Transactions');
  await transactions.search.fill('payee.tag = treats');
  await expect(transactions.transaction('Bakery')).toBeVisible();
  await expect(transactions.transaction('Starting balance')).toHaveCount(0);
});

test('suggests payees to merge, and merges one in a tap', async () => {
  const { payees, shell } = app;
  await api.transaction(current, 'SQ *BAKERY 1234', -2);
  await shell.goToSetting('Payees');
  await payees.checkForDuplicates();
  await expect(payees.suggestion('Bakery')).toContainText('SQ *BAKERY 1234');
  await payees.mergeSuggestion('Bakery');
  await expect(payees.suggestion('Bakery')).toHaveCount(0);
  await expect(payees.payee('SQ *BAKERY 1234')).toHaveCount(0);
  await expect(payees.payee('Bakery')).toBeVisible();
  await shell.goToSetting('Rules');
  await expect(app.rules.rules).toContainText(['Rename to Bakery']);
});

test('stops suggesting payees said not to be the same, or only the one left out', async () => {
  const { payees } = app;
  for (const payee of ['Greenway', 'Greenways', 'Greenway Ltd', 'Harbour', 'Harbours']) await api.transaction(current, payee, -1);
  await payees.goto();
  await payees.checkForDuplicates();
  await payees.notTheSame('Harbour');
  await expect(payees.suggestion('Harbour')).toHaveCount(0);
  await payees.notTheSame('Greenway', 'Greenways');
  await expect(payees.suggestion('Greenway')).not.toContainText('Greenways');
  await expect(payees.suggestion('Greenway')).toContainText('Greenway Ltd');
  // Remembered, not only taken off the page.
  await app.reload();
  await payees.checkForDuplicates();
  await expect(payees.suggestion('Greenway')).toContainText('Greenway Ltd');
  await expect(payees.suggestion('Greenway')).not.toContainText('Greenways');
  await expect(payees.suggestion('Harbour')).toHaveCount(0);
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
  // The move into it from the account, a transfer in both.
  await expect(pot.transaction('Transfer')).toContainText('£100.00');
  await expect(pot.transaction('Transfer').getByLabel('Category for Transfer')).toHaveValue('Transfer: Monzo Current Account ••1234');
});

test('shows a day’s moves in and out of a pot as one entry, unless that’s turned off', async () => {
  const { pot } = app;
  const accounts = await api.call<{ id: string; name: string; pot: { accountId: string } | null }[]>('GET', '/accounts');
  const holiday = accounts.find((account) => account.pot && account.name === 'Holiday');
  const parent = holiday?.pot?.accountId as string;
  const moves = [];
  for (const amount of [-8, 3]) {
    moves.push(await api.transaction(parent, '', amount, { categoryId: 'transfer', transferAccountId: holiday?.id }));
  }
  await app.reload();
  await expect(app.transactions.collapsedTransfers).toContainText('transfers');
  await app.transactions.collapseTransfers.click();
  await expect(app.transactions.collapsedTransfers).toHaveCount(0);
  await expect(pot.transaction('Transfer').first()).toBeVisible();
  await app.transactions.collapseTransfers.click();
  await expect(app.transactions.collapsedTransfers).toHaveCount(1);
  // Taken back, for the tests after this one.
  for (const { id } of moves) await api.call('DELETE', `/transactions/${id}`);
  await app.reload();
  await expect(app.transactions.collapsedTransfers).toHaveCount(0);
});

test('counts money put in a pot as spent, once you choose what on', async () => {
  const { shell, pot, page } = app;
  const { Investments: invest } = await api.categories({ Saving: ['Investments'] });
  // The page has the categories from before.
  await page.reload();
  await shell.pot('Holiday').click();
  await page.getByLabel('Money put in here is spent').click();
  await page.getByLabel('Spent on').click();
  await page.getByTitle('Investments', { exact: true }).last().click();
  await expect(page.getByText('This pot is outside the budget')).toBeVisible();
  // What was in the pot already is spent, and the pot's own ledger is unchanged.
  await expect(pot.transaction('Transfer')).toContainText('£100.00');
  const spent = async () =>
    (await api.call<{ activity: number; groups: { categories: { id: string; activity: number }[] }[] }>('GET', `/budget/${MONTH}`)).groups
      .flatMap((group) => group.categories)
      .find((category) => category.id === invest)?.activity;
  await expect.poll(spent).toBe(pounds(-100));
  // Put back, for the tests after this one.
  await page.getByLabel('Money put in here is spent').click();
  await expect(page.getByText('No part of the budget is kept in this pot.')).toBeVisible();
  await expect.poll(spent).toBe(0);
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

test('leaves a pot’s minimum in it, keeping the rest of what would come out', async () => {
  const { categories, potSettings, shell } = app;
  // Groceries has £46 left, so Holiday's £100 would come down to £46.
  await api.assign(groceries, 50);
  await shell.goToSetting('Categories');
  await categories.keepInPot('Everyday', 'Holiday');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('£54.00 out of Holiday');

  await potSettings.setPotMinimum('Holiday', '80');
  await expect(potSettings.potPlan).toContainText('£34.00 stays in Holiday, to keep its £80.00 minimum.');
  await expect(potSettings.potPlan).toContainText('£20.00 out of Holiday');
  await app.reload();
  await expect(potSettings.pots.getByLabel('Minimum in Holiday')).toHaveValue('80.00');
  await shell.goToSetting('Categories');
  await expect(categories.group('Everyday')).toContainText('£34.00 held by minimum');
});
