import { expect, test, type Page } from '@playwright/test';
import { Api, navigate, pick, signedIn, TODAY } from './support.ts';

// Scheduled transactions: finding them in past payments, adding one with an
// end date, editing, reordering and deleting, and seeing what's coming up
// or overdue on the home page.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;

/** A date some days from today. */
const days = (count: number) => new Date(Date.parse(TODAY) + count * 86_400_000).toISOString().slice(0, 10);
/** The same day some months back, two days ago. */
const monthsAgo = (count: number) => {
  const date = new Date(Date.parse(days(-2)));
  date.setUTCMonth(date.getUTCMonth() - count);
  return date.toISOString().slice(0, 10);
};

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const { id } = await api.account('Current', 500);
  await api.categories({ Bills: ['Subscriptions', 'Loans'] });
  for (const count of [2, 1, 0]) {
    await api.transaction(id, 'Netflix', -10.99, { date: monthsAgo(count) });
    await api.transaction(id, 'Spotify', -11.99, { date: monthsAgo(count) });
  }
  page = await signedIn(browser, api);
  await page.goto('/');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const schedule = (name: string) => page.getByTestId(`recurring-${name}`);
const names = () => page.getByTestId(/^recurring-/).evaluateAll((rows) => rows.map((row) => row.getAttribute('data-testid')?.slice(10)));

test('dismisses a payment the home page suggests scheduling', async () => {
  const spotify = page.getByTestId('suggestion-Spotify');
  await expect(spotify).toContainText('3 payments since');
  await spotify.getByRole('button', { name: 'Dismiss Spotify' }).click();
  await expect(spotify).toHaveCount(0);
});

test('schedules a payment found in past transactions', async () => {
  await navigate(page, 'Scheduled');
  await page.getByRole('button', { name: 'Find possible schedules' }).click();
  const found = page.getByRole('dialog', { name: 'Possible scheduled transactions' });
  await found.getByTestId('suggestion-Netflix').getByRole('button', { name: 'Schedule it' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add scheduled transaction' });
  await expect(dialog.getByLabel('Name')).toHaveValue('Netflix');
  await expect(dialog.getByLabel('Amount', { exact: true })).toHaveValue('10.99');
  await pick(page, dialog, 'Category (optional)', 'Subscriptions');
  await dialog.getByRole('button', { name: 'Save scheduled transaction' }).click();
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(schedule('Netflix')).toContainText('3 matches');
  await expect(schedule('Netflix')).toContainText('Subscriptions');
});

test('adds a schedule that ends, due in a few days', async () => {
  await page.getByRole('button', { name: 'Add scheduled transaction' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add scheduled transaction' });
  await dialog.getByLabel('Name').fill('Car loan');
  await dialog.getByLabel('Date of one payment').fill(days(3));
  await dialog.getByLabel('Last payment').fill(days(3 + 31 * 5));
  await dialog.getByLabel('Amount', { exact: true }).fill('150');
  await dialog.getByTestId('condition-0').getByLabel('Text').fill('car finance');
  await pick(page, dialog, 'Category (optional)', 'Loans');
  await dialog.getByRole('button', { name: 'Save scheduled transaction' }).click();
  await expect(dialog).toBeHidden();
  await expect(schedule('Car loan')).toContainText('Not seen yet');
  await expect(schedule('Car loan')).toContainText('-£150.00');
});

test('edits a schedule, and reorders the list', async () => {
  await page.getByRole('button', { name: 'Edit Car loan' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit scheduled transaction' });
  await dialog.getByLabel('Amount', { exact: true }).fill('175');
  await dialog.getByRole('button', { name: 'Save scheduled transaction' }).click();
  await expect(dialog).toBeHidden();
  await expect(schedule('Car loan')).toContainText('-£175.00');

  await expect.poll(names).toEqual(['Netflix', 'Car loan']);
  await page.getByRole('button', { name: 'Move Car loan up' }).click();
  await expect.poll(names).toEqual(['Car loan', 'Netflix']);
});

test('shows what’s coming up this week, and what’s overdue, on the home page', async () => {
  await api.schedule({
    name: 'Window cleaner',
    amount: -2000,
    anchorDate: days(-3),
    conditions: [{ type: 'text', field: 'payee', operator: 'contains', value: 'window' }],
  });
  await navigate(page, 'Home');
  const upcoming = page.getByTestId('upcoming');
  await expect(upcoming).toContainText('Car loan');
  await expect(upcoming).toContainText('-£175.00');
  await expect(upcoming).toContainText('Window cleaner');
  await expect(upcoming.getByText('Overdue')).toBeVisible();
  // Added behind the app's back, so the list it already has needs loading again.
  await page.goto('/scheduled');
  await expect(schedule('Window cleaner').getByText('Late')).toBeVisible();
});

test('deletes a schedule', async () => {
  await page.getByRole('button', { name: 'Delete Car loan' }).click();
  await page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  await expect(schedule('Car loan')).toHaveCount(0);
});
