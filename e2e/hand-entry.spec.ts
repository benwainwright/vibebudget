import { devices, expect, test, type Page } from '@playwright/test';
import { MOCK_BANK_URL } from '../playwright.config.ts';
import { Api, signedIn } from './support.ts';

// Adding a transaction by hand on a phone, and pairing it with the bank's
// when that arrives: by itself, by hand, and by changing a split to match.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;
let monzo: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const ids = await api.categories({ Everyday: ['Groceries', 'Eating out', 'Fun money'] });
  [monzo] = (await api.linkBank('monzo')) as [string];
  await api.assign(ids.Groceries as string, 300);
  await api.assign(ids['Eating out'] as string, 80);
  await api.assign(ids['Fun money'] as string, 50);
  const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
  page = await signedIn(browser, api, { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent });
  await page.goto('/');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const waiting = () => page.getByTestId('waiting-for-bank');

async function chooseCategory(button: string, search: string, name: string) {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.getByLabel('Search categories').fill(search);
  await page.getByRole('option', { name: new RegExp(`^${name}`) }).click();
}

async function addByHand(amount: string, payee: string, category: string) {
  await page.getByRole('link', { name: 'Add a transaction' }).click();
  await page.getByLabel('Amount', { exact: true }).fill(amount);
  await page.getByLabel('Paid to', { exact: true }).fill(payee);
  await chooseCategory('Category', category.slice(0, 3), category);
  await page.getByRole('button', { name: 'Add transaction' }).click();
  // The notice from one added just before can still be showing, so look for one, and for the home page it returns to.
  await expect(page.getByText(/^Added/).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
}

test('adds a transaction from the round button, with a category found by searching', async () => {
  await page.getByRole('link', { name: 'Add a transaction' }).click();
  await expect(page.getByRole('heading', { name: 'Add a transaction' })).toBeVisible();
  await page.getByLabel('Amount', { exact: true }).fill('12.50');
  await page.getByLabel('Paid to', { exact: true }).fill('Pret');
  await page.getByRole('button', { name: 'Category', exact: true }).click();
  await page.getByLabel('Search categories').fill('eat');
  // Each category says what it has left.
  const eatingOut = page.getByRole('option', { name: /^Eating out/ });
  await expect(eatingOut).toContainText('£80.00');
  await expect(page.getByRole('option', { name: /^Groceries/ })).toHaveCount(0);
  await eatingOut.click();
  await expect(page.getByRole('button', { name: 'Category', exact: true })).toContainText('Eating out');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await expect(page.getByText('Added. It waits on the home page until the bank’s transaction pairs with it.')).toBeVisible();
  await expect(waiting().getByTestId('waiting-Pret')).toContainText('Eating out');
});

test('pairs by itself with the bank’s transaction when it arrives, taking the bank’s amount', async () => {
  await api.bankSends('monzo', '-12.80', 'Pret A Manger');
  await api.sync(monzo);
  await page.reload();
  await expect(waiting().getByTestId('waiting-Pret')).toHaveCount(0);
  await page.goto(`/transactions?accountId=${monzo}`);
  const pret = page.getByTestId('transaction-Pret');
  await expect(pret).toContainText('-£12.80');
  await expect(pret.getByLabel('Category for Pret')).toHaveValue('Eating out');
  await expect(page.getByTestId('transaction-Pret A Manger')).toHaveCount(0);
  await page.goto('/');
});

test('splits a transaction between categories and payees', async () => {
  await page.getByRole('link', { name: 'Add a transaction' }).click();
  await page.getByLabel('Amount', { exact: true }).fill('30');
  await page.getByLabel('Paid to', { exact: true }).fill('Tesco');
  await chooseCategory('Category', 'gro', 'Groceries');
  await page.getByRole('button', { name: 'Split between categories or payees' }).click();
  await page.getByLabel('Amount for part 1').fill('20');
  await expect(page.getByTestId('split-left')).toContainText('£10.00 still to split');
  await chooseCategory('Category for part 2', 'fun', 'Fun money');
  await page.getByLabel('Amount for part 2').fill('10');
  await page.getByLabel('Paid to, for part 2').fill('Toy shop');
  await expect(page.getByTestId('split-left')).toContainText('The parts add up');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await expect(waiting().getByTestId('waiting-Tesco')).toContainText('Split');
});

test('pairs a split by hand, changing its parts to the bank’s amount first', async () => {
  // Not the same amount, so a split waits to be paired by hand.
  await api.bankSends('monzo', '-32.00', 'Tesco Stores');
  await api.sync(monzo);
  await page.reload();
  await waiting().getByTestId('waiting-Tesco').click();
  await page.getByTestId('option-Tesco Stores').click();

  await expect(page.getByText('The bank says £32.00, not £30.00')).toBeVisible();
  await expect(page.getByLabel('Amount', { exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Pair with the bank’s transaction' }).click();
  await expect(page.getByTestId('split-left')).toContainText('£2.00 still to split');
  await page.getByLabel('Amount for part 1').fill('22');
  await page.getByRole('button', { name: 'Pair with the bank’s transaction' }).click();
  await expect(page.getByText('Paired with the bank’s transaction')).toBeVisible();
  await expect(waiting().getByTestId('waiting-Tesco')).toHaveCount(0);

  await page.goto(`/transactions?accountId=${monzo}`);
  const tesco = page.getByTestId('transaction-Tesco');
  await expect(tesco).toContainText('-£32.00');
  await expect(tesco.getByLabel('Category for Tesco')).toHaveValue('Split: Groceries, Fun money (Toy shop)');
  await page.goto('/');
});

test('keeps one that won’t come from the bank, and deletes one added by mistake', async () => {
  await addByHand('15', 'Window cleaner', 'Fun money');
  await addByHand('9.99', 'Oops', 'Groceries');
  // Until then, they count towards nothing.
  await page.goto(`/transactions?accountId=${monzo}`);
  await expect(page.getByTestId('transaction-Window cleaner')).toHaveCount(0);
  await page.goto('/');

  await waiting().getByTestId('waiting-Window cleaner').click();
  await page.getByRole('button', { name: 'Not from the bank' }).click();
  await expect(waiting().getByTestId('waiting-Window cleaner')).toHaveCount(0);

  await waiting().getByTestId('waiting-Oops').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.locator('.ant-popconfirm').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(waiting()).toHaveCount(0);

  await page.goto(`/transactions?accountId=${monzo}`);
  await expect(page.getByTestId('transaction-Window cleaner')).toContainText('-£15.00');
  await expect(page.getByTestId('transaction-Oops')).toHaveCount(0);
});

test('pairs with a card payment the bank hasn’t settled yet, which it becomes when it settles', async ({ request }) => {
  await page.getByRole('link', { name: 'Add a transaction' }).click();
  await page.getByLabel('Amount', { exact: true }).fill('3.50');
  await page.getByLabel('Paid to', { exact: true }).fill('Flat white');
  await chooseCategory('Category', 'eat', 'Eating out');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  // The mock bank's payment isn't dated today, so it's paired by hand.
  await waiting().getByTestId('waiting-Flat white').click();
  await page.getByTestId('pending-option-Coffee Cart').click();
  await expect(page.getByText('Paired with the pending payment. It counts once the payment settles.')).toBeVisible();
  await expect(waiting()).toHaveCount(0);

  await page.goto(`/transactions?accountId=${monzo}`);
  const pending = page.getByTestId('pending-Flat white');
  await expect(pending).toContainText('Typed in');
  await expect(pending.getByLabel('Category for pending Flat white')).toHaveValue('Eating out');

  expect((await request.post(`${MOCK_BANK_URL}/monzo/mock/settle`)).ok()).toBe(true);
  await api.sync(monzo);
  await page.reload();
  await expect(pending).toHaveCount(0);
  const settled = page.getByTestId('transaction-Flat white');
  await expect(settled).toContainText('-£3.50');
  await expect(settled.getByLabel('Category for Flat white')).toHaveValue('Eating out');
  await expect(page.getByTestId('transaction-Coffee Cart')).toHaveCount(0);
  await page.goto('/');
});

test('moves between pages with the tabs along the bottom', async () => {
  const tabs = page.getByRole('navigation', { name: 'Tabs' });
  await tabs.getByRole('link', { name: 'Budget' }).click();
  await expect(page.getByTestId('ready-to-assign')).toBeVisible();
  await tabs.getByRole('link', { name: 'Accounts' }).click();
  await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible();
  await tabs.getByRole('link', { name: 'Transactions' }).click();
  await expect(page.getByTestId('transaction-Pret')).toBeVisible();
  await tabs.getByRole('button', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Reports' }).click();
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  await tabs.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
});
