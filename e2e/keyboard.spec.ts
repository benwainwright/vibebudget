import { devices, expect, test, type Locator, type Page } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
  await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.transaction({ accountId: current, payee: 'Bakery', amount: -4 });
  await api.transaction({ accountId: current, payee: 'Cinema', amount: -12 });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api };
});

const pressUntil = async ({
  page,
  key,
  reached,
}: {
  page: Page;
  key: string;
  reached: Locator;
}) => {
  await expect(async () => {
    await page.keyboard.press(key);
    await expect(reached).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
};

test('skips the menu, and goes to each page’s title as it’s opened', async () => {
  const { shell, page } = prepared().app;
  await expect(shell.heading('Home')).toBeVisible();
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await skip.focus();
  await expect(skip).toHaveCSS('clip-path', 'inset(50%)');
  await skip.blur();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('clip-path', 'none');
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await pressUntil({
    page,
    key: 'Shift+Tab',
    reached: shell.mainMenu.getByRole('link', { name: 'Transactions' }),
  });
  await page.keyboard.press('Enter');
  await expect(shell.heading('Current')).toBeFocused();
  await expect(shell.mainMenu.getByRole('link', { name: 'Transactions' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('goes through the transactions, past the search box and each category', async () => {
  const { transactions, page } = prepared().app;
  await pressUntil({ page, key: 'Tab', reached: transactions.search });
  await expect(transactions.suggestions).toHaveCount(0);
  await pressUntil({ page, key: 'Tab', reached: transactions.category('Cinema') });
  await expect(transactions.search).toHaveValue('');
  await pressUntil({ page, key: 'Tab', reached: transactions.category('Bakery') });
});

test('chooses a category without a mouse, and goes on from there', async () => {
  const { transactions, page } = prepared().app;
  await page.keyboard.press('Enter');
  await expect(transactions.option('Groceries')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(transactions.option('Groceries')).toBeHidden();
  await expect(transactions.category('Bakery')).toHaveText('Choose category');
  await transactions.category('Cinema').focus();
  await page.keyboard.type('Fun');
  await expect(transactions.option('Groceries')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(transactions.category('Cinema')).toHaveText('Fun');
  await expect(transactions.category('Cinema')).toBeFocused();
  await pressUntil({ page, key: 'Tab', reached: transactions.category('Bakery') });
});

test('opens a pop-up, goes into it and comes back out', async () => {
  const { page } = prepared().app;
  const button = page.getByRole('button', { name: 'List options' });
  const options = page.getByRole('dialog', { name: 'List options' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(options).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(options).toBeHidden();
  await expect(button).toBeFocused();
});

test('explains a control as the keyboard reaches it, and widens a column', async () => {
  const { page } = prepared().app;
  const date = page.getByRole('slider', { name: 'Resize date' });
  const tip = page.locator('[data-bubble]');
  await pressUntil({ page, key: 'Shift+Tab', reached: date });
  await expect(tip).toContainText('use the left and right arrow keys');
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  const width = Number(await date.getAttribute('aria-valuenow'));
  await page.keyboard.press('ArrowRight');
  await expect(date).toHaveAttribute('aria-valuenow', String(width + 10));
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('slider', { name: 'Resize payee' })).toBeFocused();
});

test('says what’s wrong with a form, and goes to the first problem', async () => {
  const { page } = prepared().app;
  await page.goto('/settings/scheduled');
  await page.getByRole('button', { name: 'Add scheduled payment' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add scheduled payment' });
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  const name = form.getByLabel('Name');
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription(/\w/);
  await expect(form.getByLabel('How often')).toHaveAccessibleDescription('Monthly');
});

test('keeps the closed menu on a phone out of the way, and closes it on Escape', async ({
  browser,
}) => {
  const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
  const phone = await signedIn({
    browser,
    api: prepared().api,
    options: { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent },
  });
  const { shell, page } = phone;
  await phone.home.goto();
  await expect(shell.sidebar).toHaveJSProperty('inert', true);
  const more = shell.tabs.getByRole('button', { name: 'More' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(shell.sidebar).toBeFocused();
  await expect(page.getByRole('main')).toHaveJSProperty('inert', true);
  await page.keyboard.press('Escape');
  await expect(shell.sidebar).toHaveJSProperty('inert', true);
  await expect(more).toBeFocused();
  await phone.close();
});

test('says when an amount isn’t one, and where a category moved to', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  await budget.assigned('Groceries').fill('lots');
  await budget.assigned('Groceries').press('Enter');
  await expect(
    budget.notice('“lots” isn’t an amount, so “Assigned to Groceries” is still £0.00'),
  ).toBeVisible();
  const handle = budget.handle('Groceries');
  await handle.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('announcer')).toHaveText('Groceries is now 2 of 2 in Everyday');
  await expect(handle).toBeFocused();
});
