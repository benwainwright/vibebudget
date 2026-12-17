import { expect, test, type Page } from '@playwright/test';
import { MOCK_BANK_URL } from '../playwright.config.ts';
import { Api, option, signedIn } from './support.ts';

// The transactions list: adding, editing, notes and tags, filtering and
// sorting, rules from a transaction, and pending card payments.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;
let current: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 100)).id;
  await api.account('Savings', 0);
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.transaction(current, 'Bakery', -3, { categoryId: ids.Groceries });
  await api.transaction(current, 'Cinema', -12, { categoryId: ids.Fun });
  page = await signedIn(browser, api);
  await page.goto(`/transactions?accountId=${current}`);
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const row = (payee: string) => page.getByTestId(`transaction-${payee}`);
const payees = () => page.getByTestId(/^transaction-/).evaluateAll((rows) => rows.map((tr) => tr.getAttribute('data-testid')?.slice(12)));

test('adds money coming in on the page for adding one, straight to Ready to Assign', async () => {
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await page.getByText('Paid in', { exact: true }).click();
  await page.getByLabel('Amount', { exact: true }).fill('50');
  await page.getByLabel('Paid to', { exact: true }).fill('Gift');
  await page.getByRole('button', { name: 'Category', exact: true }).click();
  await page.getByRole('option', { name: /^Ready to Assign/ }).click();
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await expect(page.getByText('Added', { exact: true })).toBeVisible();
  await page.goto(`/transactions?accountId=${current}`);
  await expect(row('Gift')).toContainText('£50.00');
  await expect(row('Gift').getByLabel('Category for Gift')).toHaveValue('Ready to Assign');
});

test('shows a running balance for one account', async () => {
  // £100 to start, less £3 and £12, plus £50.
  await expect(page.getByTestId('balance').first()).toHaveText('£135.00');
});

test('edits a transaction, with a note and tags', async () => {
  await row('Bakery').getByRole('button', { name: 'More for Bakery' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const form = page.getByRole('form', { name: 'Edit transaction' });
  await form.getByLabel('Payee').fill('Village Bakery');
  await form.getByLabel('Amount').fill('4.20');
  await form.getByPlaceholder('Anything you want to remember about this').fill('Sourdough for the weekend');
  const tags = form.getByLabel('Tags');
  await tags.pressSequentially('treats');
  await tags.press('Enter');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  const edited = row('Village Bakery');
  await expect(edited).toContainText('-£4.20');
  await expect(edited.getByTestId('note')).toHaveText('Sourdough for the weekend');
  await expect(edited.getByRole('button', { name: 'Show transactions tagged treats' })).toBeVisible();
});

test('shows only the transactions with a tag', async () => {
  await row('Village Bakery').getByRole('button', { name: 'Show transactions tagged treats' }).click();
  await expect.poll(payees).toEqual(['Village Bakery']);
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect.poll(payees).toHaveLength(4);
});

test('sorts by a column, both ways', async () => {
  await page.getByRole('button', { name: 'Sort by amount' }).click();
  await expect.poll(payees).toEqual(['Cinema', 'Village Bakery', 'Gift', 'Starting balance']);
  await page.getByRole('button', { name: 'Sort by amount' }).click();
  await expect.poll(payees).toEqual(['Starting balance', 'Gift', 'Village Bakery', 'Cinema']);
  // No running balance unless in date order.
  await expect(page.getByTestId('balance')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sort by date' }).click();
});

test('shows every account’s transactions, or one account’s', async () => {
  await api.transaction(
    (await api.call<{ id: string; name: string }[]>('GET', '/accounts')).find((a) => a.name === 'Savings')?.id as string,
    'Interest',
    1,
  );
  // The filter, above the add form's account.
  const filter = page.getByLabel('Account', { exact: true }).first();
  await filter.click();
  await option(page, 'All accounts').click();
  await expect(row('Interest')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'All transactions' })).toBeVisible();
  await filter.click();
  await option(page, 'Current').click();
  await expect(row('Interest')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Current' })).toBeVisible();
});

test('moves money to another account by choosing it as the category', async () => {
  await api.transaction(current, 'Cash machine', -20);
  await page.reload();
  await row('Cash machine').getByLabel('Category for Cash machine').click();
  await option(page, 'Transfer: Savings').click();
  await expect(row('Cash machine').getByLabel('Category for Cash machine')).toHaveValue('Transfer: Savings');
  await expect(page.getByRole('link', { name: /^Savings.*£21\.00/ })).toBeVisible();
});

test('makes a rule from a transaction', async () => {
  await row('Cinema').getByRole('button', { name: 'More for Cinema' }).click();
  await page.getByRole('menuitem', { name: 'Create a rule from this' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create a rule' });
  await expect(dialog.getByTestId('condition-0').getByLabel('Text')).toHaveValue('Cinema');
  await dialog.getByRole('button', { name: 'Save rule' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('link', { name: 'Rules' }).click();
  await expect(page.getByTestId(/^rule-/)).toContainText(['Cinema']);
});

test('categorises a pending card payment, which keeps its category once it settles', async ({ request }) => {
  const [monzo] = await api.linkBank('monzo');
  await page.goto(`/transactions?accountId=${monzo}`);
  const pending = page.getByTestId('pending-Coffee Cart');
  await expect(pending).toContainText('Pending');
  await pending.getByLabel('Category for pending Coffee Cart').click();
  await option(page, 'Fun').click();
  await expect(pending.getByLabel('Category for pending Coffee Cart')).toHaveValue('Fun');

  expect((await request.post(`${MOCK_BANK_URL}/monzo/mock/settle`)).ok()).toBe(true);
  await api.sync(monzo as string);
  await page.reload();
  await expect(pending).toHaveCount(0);
  await expect(row('Coffee Cart').getByLabel('Category for Coffee Cart')).toHaveValue('Fun');
});
