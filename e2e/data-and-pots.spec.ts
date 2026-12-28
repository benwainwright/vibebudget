import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { API_URL } from './environment.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds } from './support.ts';

const EXPORTED = 'test-results/budget-exported.json';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 100 });
  const ids = await api.categories({ Everyday: ['Groceries'] });
  const groceries = ids['Groceries'] as string;
  await api.transaction({
    accountId: current,
    payee: 'Bakery',
    amount: -4,
    fields: { categoryId: groceries, note: 'Birthday cake', tags: ['party'] },
  });
  const app = await signedIn({ browser, api });
  await app.data.goto();
  return { app, api, current, groceries };
});

test('makes a read-only access token that another program can use, until revoked', async ({ playwright }) => {
  const { app } = prepared();
  await app.data.gotoTokens();
  const token = await app.data.makeToken('Statement check');
  expect(token).toMatch(/^budget_pat_/);
  const other = await playwright.request.newContext({ extraHTTPHeaders: { authorization: `Bearer ${token}` } });
  const accounts = await other.get(`${API_URL}/accounts`);
  expect(accounts.ok()).toBe(true);
  expect(((await accounts.json()) as { name: string }[]).map((account) => account.name)).toContain('Current');
  const refused = await other.post(`${API_URL}/accounts`, { data: { name: 'Cash', type: 'cash' } });
  expect(refused.status()).toBe(403);
  await app.reload();
  await expect(app.data.token('Statement check')).toContainText('Read only');
  await expect(app.data.token('Statement check')).toContainText('last used');
  await app.data.revokeToken('Statement check');
  await expect(app.data.token('Statement check')).toHaveCount(0);
  const afterRevoking = await other.get(`${API_URL}/accounts`);
  expect(afterRevoking.status()).toBe(401);
  await other.dispose();
});

test('exports everything to a file', async () => {
  const { app } = prepared();
  await app.data.goto();
  const download = await app.data.export();
  expect(download.suggestedFilename()).toMatch(/^budget-\d{4}-\d{2}-\d{2}\.json$/);
  await download.saveAs(EXPORTED);
  await expect(app.data.notice('Exported 2 transactions')).toBeVisible();
  const { format } = JSON.parse(await readFile(EXPORTED, 'utf8')) as { format: string };
  expect(format).toBe('budget-export');
});

test('imports a file, replacing everything that was there', async () => {
  const { app, api, current } = prepared();
  const { data, transactions, shell } = app;
  await api.transaction({ accountId: current, payee: 'After the export', amount: -1 });
  const confirm = await data.import(EXPORTED);
  await expect(confirm).toContainText('replaced by budget-');
  await confirm.getByRole('button', { name: 'Replace everything' }).click();
  await expect(data.notice('Imported 2 transactions in 1 accounts')).toBeVisible();

  await shell.go('Transactions');
  await expect(transactions.transaction('After the export')).toHaveCount(0);
  await expect(transactions.note('Bakery')).toHaveText('Birthday cake');
  await expect(transactions.tag('Bakery', 'party')).toBeVisible();
});

test('searches payees', async () => {
  const { app } = prepared();
  const { payees, shell } = app;
  await shell.goToSetting('Payees');
  await expect(payees.payee('Bakery')).toBeVisible();
  await payees.search('bak');
  await expect(payees.payee('Bakery')).toBeVisible();
  await expect(payees.payee('Starting balance')).toHaveCount(0);
  await payees.search('nothing like it');
  await expect(app.page.getByText('No payees match “nothing like it”.')).toBeVisible();
});

test('tags a payee, and finds its transactions by the tag', async () => {
  const { app } = prepared();
  const { payees, shell, transactions } = app;
  await payees.search('');
  await payees.tag('Bakery', 'treats');
  await expect(payees.payee('Bakery')).toContainText('treats');
  await shell.go('Transactions');
  await transactions.search.fill('payee.tag = treats');
  await expect(transactions.transaction('Bakery').first()).toBeVisible();
  await expect(transactions.transaction('Starting balance')).toHaveCount(0);
});

test('opens a payee’s transactions in every account from its name', async () => {
  const { app } = prepared();
  const { payees, transactions } = app;
  await payees.goto();
  await payees.openTransactions('Bakery');
  await expect(app.page.getByRole('heading', { name: 'All transactions' })).toBeVisible();
  await expect(transactions.search).toHaveValue('payee = Bakery');
  await expect(transactions.transaction('Bakery')).toBeVisible();
  await expect(transactions.transaction('Starting balance')).toHaveCount(0);
});

test('suggests payees to merge, and merges one in a tap', async () => {
  const { app, api, current } = prepared();
  const { payees, shell } = app;
  await api.transaction({ accountId: current, payee: 'SQ *BAKERY 1234', amount: -2 });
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
  const { app, api, current } = prepared();
  const { payees } = app;
  for (const payee of ['Greenway', 'Greenways', 'Greenway Ltd', 'Harbour', 'Harbours']) {
    await api.transaction({ accountId: current, payee, amount: -1 });
  }
  await payees.goto();
  await payees.checkForDuplicates();
  await payees.notTheSame('Harbour');
  await expect(payees.suggestion('Harbour')).toHaveCount(0);
  await payees.notTheSame('Greenway', 'Greenways');
  await expect(payees.suggestion('Greenway')).not.toContainText('Greenways');
  await expect(payees.suggestion('Greenway')).toContainText('Greenway Ltd');
  await app.reload();
  await payees.checkForDuplicates();
  await expect(payees.suggestion('Greenway')).toContainText('Greenway Ltd');
  await expect(payees.suggestion('Greenway')).not.toContainText('Greenways');
  await expect(payees.suggestion('Harbour')).toHaveCount(0);
});

test('shows Monzo pots in the sidebar, each with its own page', async () => {
  const { app, api } = prepared();
  const { shell, pot } = app;
  await api.linkMonzo();
  await app.reload();
  await expect(shell.pot('Holiday')).toContainText('£100.00');
  await shell.pot('Holiday').click();
  await expect(shell.heading('Holiday')).toBeVisible();
  await expect(pot.balance).toHaveText('£100.00');
  await expect(pot.transaction('Transfer')).toContainText('£100.00');
  await expect(pot.transaction('Transfer').getByLabel('Category for Transfer')).toHaveText('Transfer: Monzo Current Account ••1234');
});

test('searches one account at a time, unless the search names another or all of them', async () => {
  const { app } = prepared();
  const { shell, pot, transactions, page } = app;
  await shell.account('Current').first().click();
  await expect(shell.heading('Current')).toBeVisible();
  await transactions.search.fill('account = all');
  await expect(shell.heading('All transactions')).toBeVisible();
  await expect(shell.sidebar.getByRole('navigation', { name: 'Accounts and pots' }).locator('[aria-current="page"]')).toHaveCount(0);
  await expect(transactions.transaction('Bakery').first()).toBeVisible();
  await expect(transactions.collapsedTransfers.or(transactions.transaction('Transfer')).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/search-all-accounts.png' });
  await transactions.search.fill('account = Holiday');
  await expect(shell.heading('Holiday')).toBeVisible();
  await expect(shell.pot('Holiday')).toHaveAttribute('aria-current', 'page');
  await expect(pot.balance).toHaveText('£100.00');
  await expect(transactions.transaction('Bakery')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/search-names-pot.png' });
  await transactions.search.fill('payee = Bakery');
  await expect(shell.heading('Current')).toBeVisible();
  await expect(transactions.transaction('Bakery').first()).toBeVisible();
});

test('adds a transaction to a pot from its page', async () => {
  const { app } = prepared();
  const { shell, transactions } = app;
  await shell.pot('Holiday').click();
  await expect(shell.heading('Holiday')).toBeVisible();
  await transactions.add();
  await expect(app.page.getByRole('dialog', { name: 'Add transaction' }).getByText('Holiday', { exact: true })).toBeVisible();
  await app.page.screenshot({ path: 'test-results/pot-add.png' });
  await app.page.getByRole('button', { name: 'Cancel' }).click();
  await app.newTransaction.closed();
  await expect(shell.heading('Holiday')).toBeVisible();
});

test('shows a day’s moves in and out of a pot as one entry, unless that’s turned off', async () => {
  const { app, api } = prepared();
  const { pot } = app;
  const accounts = await api.call<{ id: string; name: string; pot: { accountId: string } | null }[]>({ method: 'GET', path: '/accounts' });
  const holiday = accounts.find((account) => Boolean(account.pot) && account.name === 'Holiday');
  const parent = holiday?.pot?.accountId as string;
  const moves = await Array.fromAsync([-8, 8], (amount) =>
    api.transaction({ accountId: parent, payee: '', amount, fields: { categoryId: 'transfer', transferAccountId: holiday?.id } }),
  );
  await app.reload();
  await expect(app.transactions.collapsedTransfers).toContainText('transfers');
  await app.transactions.openOptions();
  await app.transactions.collapseTransfers.click();
  await expect(app.transactions.collapsedTransfers).toHaveCount(0);
  await expect(pot.transaction('Transfer').first()).toBeVisible();
  await app.transactions.collapseTransfers.click();
  await expect(app.transactions.collapsedTransfers).toHaveCount(1);
  for (const { id } of moves) {
    await api.call({ method: 'PATCH', path: `/transactions/${id}`, data: { categoryId: null } });
  }
  await app.reload();
  await expect(app.transactions.collapsedTransfers).toHaveCount(0);
});

test('counts money put in a pot as spent, once you choose what on', async () => {
  const { app, api } = prepared();
  const { shell, pot, page } = app;
  const { Investments: invest } = await api.categories({ Saving: ['Investments'] });
  await page.reload();
  await shell.pot('Holiday').click();
  await app.transactions.openOptions();
  await page.getByLabel('Money put in here is spent').click();
  await page.getByLabel('Spent on').click();
  await page.getByTitle('Investments', { exact: true }).last().click();
  await expect(pot.transaction('Transfer')).toContainText('£100.00');
  const spent = async () => {
    const { groups } = await api.call<{ groups: { categories: { id: string; activity: number }[] }[] }>({
      method: 'GET',
      path: `/budget/${MONTH}`,
    });
    return groups.flatMap((group) => group.categories).find((category) => category.id === invest)?.activity;
  };
  await expect.poll(spent).toBe(pounds(-100));
  await page.getByLabel('Money put in here is spent').click();
  await expect.poll(spent).toBe(0);
});

test('hides a pot from the sidebar', async () => {
  const { app } = prepared();
  const { shell } = app;
  await shell.togglePot('Later');
  await expect(shell.pot('Later')).toHaveCount(0);
  await expect(shell.pot('Bills')).toBeVisible();
  await app.reload();
  await expect(shell.pot('Holiday')).toBeVisible();
  await expect(shell.pot('Later')).toHaveCount(0);
});

test('leaves a pot’s minimum in it, keeping the rest of what would come out', async () => {
  const { app, api, groceries } = prepared();
  const { budget, potSettings, shell } = app;
  await api.assign({ categoryId: groceries, amount: 50 });
  await shell.go('Budget');
  await budget.keepInPot('Everyday', 'Holiday');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('£54.00 out of Holiday');

  await potSettings.setPotMinimum('Holiday', '80');
  await expect(potSettings.potPlan).toContainText('£34.00 stays in Holiday, to keep its £80.00 minimum.');
  await expect(potSettings.potPlan).toContainText('£20.00 out of Holiday');
  await app.reload();
  await expect(potSettings.pots.getByLabel('Minimum in Holiday')).toHaveValue('80.00');
  await shell.go('Budget');
  await expect(await budget.edit('Everyday')).toContainText('£34.00 more stays there, to keep the pot’s minimum.');
});
