import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Accounts kept by hand and linked to a bank: adding, editing, hiding,
// matching the bank's balance, unlinking, combining and deleting.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  app = await App.signedIn(browser, api);
  await app.accounts.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

const ENABLE_BANKING = 'Mock Bank Current Account ••4321';
const GOCARDLESS = 'Mock Bank Current Account ••5678';

test('adds an account kept by hand, on the budget', async () => {
  const { accounts, budget, shell } = app;
  await accounts.add({ name: 'Joint', balance: '250' });
  await expect(accounts.account('Joint')).toContainText('£250.00');
  await shell.go('Budget');
  await expect(budget.readyToAssign).toContainText('£250.00');
  await shell.go('Accounts');
});

test('adds a tracking account, which stays off the budget', async () => {
  const { accounts, budget, shell } = app;
  await accounts.add({ name: 'Pension', type: 'Savings', balance: '10000', onBudget: false });
  await expect(accounts.account('Pension')).toContainText('£10,000.00');
  await shell.go('Budget');
  await expect(budget.readyToAssign).toContainText('£250.00');
  await shell.go('Accounts');
});

test('renames an account', async () => {
  await app.accounts.edit('Joint', { name: 'Household' });
  await expect(app.accounts.account('Household')).toBeVisible();
  await expect(app.shell.account('Household')).toBeVisible();
});

test('hides an account from the sidebar, and shows it again', async () => {
  const { accounts, shell } = app;
  await accounts.menu('Pension', 'Hide from sidebar');
  await expect(shell.account('Pension')).toHaveCount(0);
  await accounts.menu('Pension', 'Show in sidebar');
  await expect(shell.account('Pension')).toBeVisible();
});

test('closes an account', async () => {
  await app.accounts.edit('Pension', { closed: true });
  await expect(app.accounts.account('Pension')).toContainText('Closed');
});

test('matches the bank’s balance when the app’s differs', async () => {
  const { accounts, transactions } = app;
  const [linked] = await api.linkBank('enablebanking');
  await app.reload();
  await expect(accounts.account(ENABLE_BANKING)).toContainText('£1,732.81');
  // Deleting one of the bank's transactions leaves the app short of what the bank says.
  await transactions.goto(linked);
  await transactions.delete('Grocer & Co');
  await expect(transactions.transaction('Grocer & Co')).toHaveCount(0);

  await accounts.goto();
  await expect(accounts.balanceCheck(ENABLE_BANKING)).toContainText('Bank says £1,732.81');
  await accounts.matchBank(ENABLE_BANKING);
  await expect(accounts.balanceCheck(ENABLE_BANKING)).toHaveCount(0);
  await expect(accounts.account(ENABLE_BANKING)).toContainText('£1,732.81');
});

test('unlinks a bank account, keeping it and its transactions', async () => {
  const { accounts } = app;
  await api.linkBank('gocardless');
  await app.reload();
  await accounts.unlink(GOCARDLESS, 'Mock Bank');
  await expect(accounts.account(GOCARDLESS)).toContainText('Not linked');
  await expect(accounts.account(GOCARDLESS)).toContainText('£1,732.81');
});

test('linking the same bank account again picks it back up', async () => {
  const { accounts } = app;
  await api.linkBank('gocardless');
  await app.reload();
  await expect(accounts.account(GOCARDLESS)).toHaveCount(1);
  await expect(accounts.account(GOCARDLESS)).toContainText('Synced');
  await expect(accounts.account(GOCARDLESS)).toContainText('£1,732.81');
});

test('says so when access is refused at the bank, linking nothing', async () => {
  const { accounts, page } = app;
  await accounts.goto();
  await accounts.refuseAtMonzo();
  await accounts.linkBank('Monzo');
  await expect(page.getByText('Linking failed')).toBeVisible();
  await expect(page.getByText('You declined access in Monzo')).toBeVisible();
  await page.getByRole('link', { name: 'Go to accounts' }).click();
  await expect(accounts.account('Household')).toBeVisible();
  await expect(accounts.account(/Monzo/)).toHaveCount(0);
});

test('deletes an account and its transactions', async () => {
  await app.accounts.delete('Household');
  await expect(app.accounts.account('Household')).toHaveCount(0);
  await expect(app.shell.account('Household')).toHaveCount(0);
});
