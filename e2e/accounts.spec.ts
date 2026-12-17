import { expect, test, type Page } from '@playwright/test';
import { Api, pick, signedIn } from './support.ts';

// Accounts kept by hand and linked to a bank: adding, editing, hiding,
// matching the bank's balance, unlinking, combining and deleting.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  page = await signedIn(browser, api);
  await page.goto('/accounts');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const account = (name: string) => page.getByTestId(`account-${name}`);
const sidebar = () => page.getByRole('complementary');

async function menu(name: string, item: string | RegExp) {
  await account(name)
    .getByRole('button', { name: `More for ${name}` })
    .click();
  await page.getByRole('menuitem', { name: item }).click();
}

test('adds an account kept by hand, on the budget', async () => {
  await page.getByRole('button', { name: 'Add account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add account' });
  await dialog.getByLabel('Account name').fill('Joint');
  await dialog.getByLabel('Current balance').fill('250');
  await dialog.getByRole('button', { name: 'Add account' }).click();
  await expect(dialog).toBeHidden();
  await expect(account('Joint')).toContainText('£250.00');
  await page.getByRole('link', { name: 'Budget' }).first().click();
  await expect(page.getByTestId('ready-to-assign')).toContainText('£250.00');
  await page.getByRole('link', { name: 'Accounts', exact: true }).first().click();
});

test('adds a tracking account, which stays off the budget', async () => {
  await page.getByRole('button', { name: 'Add account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add account' });
  await dialog.getByLabel('Account name').fill('Pension');
  await pick(page, dialog, 'Type', 'Savings');
  await dialog.getByLabel('Current balance').fill('10000');
  await dialog.getByLabel('Include in budget').click();
  await dialog.getByRole('button', { name: 'Add account' }).click();
  await expect(account('Pension')).toContainText('£10,000.00');
  await page.getByRole('link', { name: 'Budget' }).first().click();
  await expect(page.getByTestId('ready-to-assign')).toContainText('£250.00');
  await page.getByRole('link', { name: 'Accounts', exact: true }).first().click();
});

test('renames an account', async () => {
  await menu('Joint', 'Edit account');
  const dialog = page.getByRole('dialog', { name: 'Edit Joint' });
  await dialog.getByLabel('Account name').fill('Household');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(account('Household')).toBeVisible();
  await expect(sidebar().getByRole('link', { name: /^Household/ })).toBeVisible();
});

test('hides an account from the sidebar, and shows it again', async () => {
  await menu('Pension', 'Hide from sidebar');
  await expect(sidebar().getByRole('link', { name: /^Pension/ })).toHaveCount(0);
  await menu('Pension', 'Show in sidebar');
  await expect(sidebar().getByRole('link', { name: /^Pension/ })).toBeVisible();
});

test('closes an account', async () => {
  await menu('Pension', 'Edit account');
  const dialog = page.getByRole('dialog', { name: 'Edit Pension' });
  await dialog.getByLabel('Closed').click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(account('Pension')).toContainText('Closed');
});

test('matches the bank’s balance when the app’s differs', async () => {
  const [linked] = await api.linkBank('enablebanking');
  await page.reload();
  const name = 'Mock Bank Current Account ••4321';
  await expect(account(name)).toContainText('£1,732.81');
  // Deleting one of the bank's transactions leaves the app short of what the bank says.
  await page.goto(`/transactions?accountId=${linked}`);
  const row = page.getByTestId('transaction-Grocer & Co');
  await row.getByRole('button', { name: 'Delete Grocer & Co' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(row).toHaveCount(0);

  await page.goto('/accounts');
  const check = account(name).getByTestId('balance-check');
  await expect(check).toContainText('Bank says £1,732.81');
  await check.getByRole('button', { name: 'Match bank' }).click();
  await expect(check).toHaveCount(0);
  await expect(account(name)).toContainText('£1,732.81');
});

test('unlinks a bank account, keeping it and its transactions', async () => {
  await api.linkBank('gocardless');
  await page.reload();
  const name = 'Mock Bank Current Account ••5678';
  await menu(name, 'Unlink from Mock Bank');
  await page
    .getByRole('dialog', { name: `Unlink ${name}?` })
    .getByRole('button', { name: 'Unlink' })
    .click();
  await expect(account(name)).toContainText('Not linked');
  await expect(account(name)).toContainText('£1,732.81');
});

test('linking the same bank account again picks it back up', async () => {
  await api.linkBank('gocardless');
  await page.reload();
  const name = 'Mock Bank Current Account ••5678';
  await expect(account(name)).toHaveCount(1);
  await expect(account(name)).toContainText('Synced');
  await expect(account(name)).toContainText('£1,732.81');
});

test('deletes an account and its transactions', async () => {
  await menu('Household', 'Delete account');
  await page.getByRole('dialog', { name: 'Delete Household?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(account('Household')).toHaveCount(0);
  await expect(sidebar().getByRole('link', { name: /^Household/ })).toHaveCount(0);
});
