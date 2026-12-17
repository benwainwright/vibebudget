import { expect, test, type Page } from '@playwright/test';
import { Api, pick, signedIn } from './support.ts';

// The budget page's tools: moving money, covering overspending, targets of
// each kind, and putting money back in Ready to Assign.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const { id } = await api.account('Current', 1000);
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries', 'Fun'] });
  await api.assign(ids.Rent as string, 500);
  await api.assign(ids.Groceries as string, 200);
  await api.transaction(id, 'Big shop', -250, { categoryId: ids.Groceries });
  page = await signedIn(browser, api);
  await page.goto('/budget');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const row = (name: string) => page.getByTestId(`category-${name}`);
const available = (name: string) => row(name).getByTestId('available');
const readyToAssign = () => page.getByTestId('ready-to-assign');
const popover = () => page.locator('.ant-popover:not(.ant-popover-hidden)');

test('moves money from one category to another', async () => {
  await expect(readyToAssign()).toContainText('£300.00');
  await expect(available('Groceries')).toHaveText('-£50.00');
  await page.getByRole('button', { name: 'Move money for Rent' }).click();
  await popover().getByLabel('Amount to move').fill('100');
  await pick(page, popover(), 'Move it to', /^Fun/);
  await popover().getByRole('button', { name: 'Move', exact: true }).click();
  await expect(available('Rent')).toHaveText('£400.00');
  await expect(available('Fun')).toHaveText('£100.00');
  await expect(popover().getByLabel('Amount to move')).toHaveCount(0);
});

test('covers an overspent category from another', async () => {
  await page.getByRole('button', { name: 'Move money for Groceries' }).click();
  await expect(page.getByText('Cover Groceries’s overspending')).toBeVisible();
  await popover().getByLabel('Amount to move').fill('50');
  await pick(page, popover(), 'Take it from', /^Fun/);
  await popover().getByRole('button', { name: 'Move', exact: true }).click();
  await expect(available('Groceries')).toHaveText('£0.00');
  await expect(available('Fun')).toHaveText('£50.00');
  await expect(readyToAssign()).toContainText('£300.00');
});

test('sets a weekly target, then removes it', async () => {
  await page.getByRole('button', { name: 'Target for Fun' }).click();
  const dialog = page.getByRole('dialog', { name: 'Target for Fun' });
  await dialog.getByText('Weekly', { exact: true }).click();
  await dialog.getByLabel('I need').fill('20');
  await dialog.getByRole('button', { name: 'Save target' }).click();
  await expect(dialog).toBeHidden();
  await expect(row('Fun')).toContainText('Target £20.00 every Saturday');

  await page.getByRole('button', { name: 'Target for Fun' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(dialog).toBeHidden();
  await expect(row('Fun')).not.toContainText('Target £20.00');
});

test('sets a target for a date, saving up for it', async () => {
  await page.getByRole('button', { name: 'Target for Rent' }).click();
  const dialog = page.getByRole('dialog', { name: 'Target for Rent' });
  await dialog.getByText('Custom', { exact: true }).click();
  await dialog.getByLabel('Amount').fill('1200');
  const next = new Date();
  next.setUTCMonth(next.getUTCMonth() + 3);
  await dialog.getByLabel('Due on').fill(next.toISOString().slice(0, 10));
  await dialog.getByRole('button', { name: 'Save target' }).click();
  await expect(dialog).toBeHidden();
  await expect(row('Rent')).toContainText('£1,200.00');
});

test('puts unspent money back in Ready to Assign', async () => {
  await page.getByRole('button', { name: 'Reset available' }).click();
  await page.locator('.ant-popover').filter({ hasText: 'money not yet spent' }).getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(available('Rent')).toHaveText('£0.00');
  await expect(available('Fun')).toHaveText('£0.00');
  // What was spent stays assigned: Groceries keeps the £250 it spent.
  await expect(page.getByLabel('Assigned to Groceries')).toHaveValue('250.00');
  await expect(readyToAssign()).toContainText('£750.00');
});

test('puts everything assigned back in Ready to Assign', async () => {
  await page.getByRole('button', { name: 'Reset assigned' }).click();
  await page.locator('.ant-popover').filter({ hasText: 'everything assigned' }).getByRole('button', { name: 'Reset', exact: true }).click();
  for (const name of ['Rent', 'Groceries', 'Fun']) await expect(page.getByLabel(`Assigned to ${name}`)).toHaveValue('0.00');
  await expect(available('Groceries')).toHaveText('-£250.00');
  await expect(readyToAssign()).toContainText('£1,000.00');
});

test('opens the month’s transactions in a category', async () => {
  await page.getByRole('link', { name: 'Activity in Groceries' }).click();
  await expect(page).toHaveURL(/\/transactions\?categoryId=/);
  await expect(page.getByTestId('transaction-Big shop')).toBeVisible();
});

test('steps between months, and opens one from its address', async () => {
  await page.goto('/budget/2025-01');
  await expect(page.getByRole('heading', { name: 'January 2025' })).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page).toHaveURL(/\/budget\/2025-02$/);
  await expect(page.getByRole('heading', { name: 'February 2025' })).toBeVisible();
});
