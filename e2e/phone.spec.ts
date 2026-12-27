import { required } from '@budget/core';
import { devices, expect, test } from '@playwright/test';
import { EVERY_PAGE } from './every-page.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.assign({ categoryId: ids['Groceries'] as string, amount: 50 });
  await api.assign({ categoryId: ids['Fun'] as string, amount: 10 });
  await api.target({ categoryId: ids['Groceries'] as string, amount: 80 });
  await api.schedule({
    name: 'Weekly shop delivery pass',
    categoryId: ids['Groceries'],
    amount: -700,
    anchorDate: new Date().toISOString().slice(0, 10),
  });
  await api.transaction({ accountId: current, payee: 'Bakery', amount: -4 });
  await api.transaction({ accountId: current, payee: 'Cinema', amount: -12 });
  await api.transaction({ accountId: current, payee: 'Birthday money', amount: 30 });
  const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
  const app = await signedIn({ browser, api, options: { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } });
  await app.home.goto();
  return { app, api };
});

test('puts a transaction in a category from the home page, saying what each would have left', async () => {
  const { app } = prepared();
  const { home, categorise } = app;
  await home.categorise('Cinema');
  await expect(categorise.panel('Cinema')).toBeVisible();
  await expect(categorise.item).toContainText('-£12.00');
  await expect(categorise.item).toContainText('of 3');
  await expect(categorise.choice('Fun')).toContainText('Would be £2.00 overspent');
  await expect(categorise.choice('Ready to Assign')).toHaveCount(0);
  await categorise.search.fill('fu');
  await expect(categorise.choice('Groceries')).toHaveCount(0);
  await categorise.choice('Fun').click();
  await expect(app.page.getByText('Put Cinema in Fun')).toBeVisible();
});

test('goes on to the next, skipping one, until every transaction has a category', async () => {
  const { app } = prepared();
  const { home, categorise, page } = app;
  const next = categorise.panel(/^Categorise (Bakery|Birthday money)$/);
  await expect(next).toBeVisible();
  await expect(categorise.item).toContainText('of 2');
  await expect(categorise.search).toHaveValue('');
  await categorise.skipPast('Bakery');
  await expect(categorise.panel('Birthday money')).toBeVisible();
  await categorise.choice('Ready to Assign').click();
  await expect(categorise.panel('Bakery')).toBeVisible();
  await expect(categorise.item).toContainText('1 of 1');
  await categorise.choice('Groceries').click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL('/');
  await expect(home.toCategorise).toHaveCount(0);
  await app.reload();
  await expect(home.heading).toBeVisible();
  await expect(home.overspent).toContainText('£2.00 over');
  await expect(home.toCategorise).toHaveCount(0);
});

test('edits a recent transaction from the home page, category and all', async () => {
  const { app } = prepared();
  const { home, page } = app;
  await expect(home.recentOne('Cinema')).toContainText('Fun');
  await home.editRecent('Bakery', { name: 'Corner bakery', category: 'Fun' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(home.recentOne('Corner bakery')).toContainText('Fun');
  await home.editRecent('Corner bakery', { name: 'Bakery', category: 'Groceries' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await app.reload();
  await expect(home.recentOne('Bakery')).toContainText('Groceries');
});

test('keeps a form’s buttons whole at the bottom of its panel, wherever it’s scrolled to', async () => {
  const { home, page } = prepared().app;
  const phone = required(page.viewportSize());
  await page.setViewportSize({ ...phone, height: 600 });
  await home.openRecent('Bakery');
  const panel = home.dialog('Edit Bakery');
  await home.settled();
  const buttons = ['Delete', 'Cancel', 'Save'].map((name) => panel.getByRole('button', { name, exact: true }));
  for (const button of buttons) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  const save = panel.getByRole('button', { name: 'Save' });
  const before = required(await save.boundingBox());
  await page.screenshot({ path: 'test-results/form-buttons-phone.png' });
  await panel.getByLabel('Tags').focus();
  await expect(panel.getByLabel('Tags')).toBeInViewport({ ratio: 1 });
  const tags = required(await panel.getByLabel('Tags').boundingBox());
  const after = required(await save.boundingBox());
  expect(Math.round(after.y)).toBe(Math.round(before.y));
  expect(tags.y + tags.height).toBeLessThanOrEqual(after.y);
  await panel.locator('.ant-drawer-body').evaluate((body) => {
    body.scrollTo(0, body.scrollHeight);
  });
  const atEnd = required(await save.boundingBox());
  expect(Math.round(atEnd.y)).toBe(Math.round(before.y));
  await panel.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.setViewportSize(phone);
});

test('keeps each recent and upcoming payment to one line with its date, however narrow the card', async () => {
  const { app } = prepared();
  const { home, page } = app;
  const phone = page.viewportSize() as { width: number; height: number };
  for (const width of [320, phone.width, 768, 1000, 1200]) {
    await page.setViewportSize({ ...phone, width });
    for (const row of [home.recentOne('Bakery'), home.recentOne('Cinema'), home.upcomingOne('Weekly shop delivery pass')]) {
      await expect.poll(() => home.heightOf(row), `at ${String(width)}px`).toBeLessThan(32);
      await expect(row.getByText(/^\d+ [A-Z][a-z]+/)).toBeVisible();
    }
  }
  await page.setViewportSize(phone);
});

test('counts what was categorised in the budget', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.goto();
  await expect(budget.available('Fun')).toHaveText('-£2.00');
  await expect(budget.available('Groceries')).toContainText('£46.00');
  await expect(budget.readyToAssign).toContainText('£170.00');
});

test('opens a page at its top, and goes back to where the last one was', async () => {
  const { app } = prepared();
  const { home, budget, shell, page } = app;
  const scrolledTo = () => page.evaluate(() => Math.round(document.documentElement.scrollTop));
  await home.goto();
  await expect(home.recentOne('Cinema')).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 150);
  });
  await expect.poll(scrolledTo).toBe(150);
  await shell.tab('Budget');
  await expect(budget.available('Fun')).toBeVisible();
  await expect.poll(scrolledTo).toBe(0);
  await page.goBack();
  await expect(home.recentOne('Cinema')).toBeVisible();
  await expect.poll(scrolledTo).toBe(150);
});

for (const path of EVERY_PAGE) {
  test(`fits ${path} across the screen`, async () => {
    expect(await prepared().app.sidewaysOverflow(path)).toBeLessThanOrEqual(0);
  });
}

test('keeps the search box’s cursor right after the last suggestion taken', async () => {
  const { app } = prepared();
  const { transactions, page } = app;
  await transactions.goto();
  await transactions.search.tap();
  await transactions.pickSuggestion('payee');
  await transactions.pickSuggestion('=');
  await transactions.pickSuggestion('Bakery');
  await transactions.pickSuggestion('or');
  await expect(transactions.search).toHaveValue('payee = Bakery or');
  await expect(transactions.search).toHaveJSProperty('selectionStart', 'payee = Bakery or'.length);
  const drawn = page.getByTestId('query-highlight');
  await expect(drawn).toHaveText('payee = Bakery or');
  const size = await transactions.search.evaluate((box) => getComputedStyle(box).fontSize);
  await expect(drawn).toHaveCSS('font-size', size);
  await page.screenshot({ path: 'test-results/search-phone.png' });
});

test('keeps the search suggestions as wide as the search box', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.goto();
  await transactions.search.tap();
  await expect(transactions.suggestions.first()).toBeVisible();
  const box = await transactions.search.boundingBox();
  const lists = await transactions.suggestions.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().right));
  expect(Math.max(...lists)).toBeLessThanOrEqual(required(box).x + required(box).width);
  await app.page.screenshot({ path: 'test-results/suggestions-phone.png' });
});

test('changes a transaction’s category from the list that slides up', async () => {
  const { app } = prepared();
  const { transactions, page } = app;
  await transactions.goto();
  await expect(transactions.category('Bakery')).toHaveText('Groceries');
  await transactions.category('Bakery').tap();
  const list = app.shell.dialog('Category for Bakery');
  await expect(list.getByRole('option', { name: 'Split across categories…' })).toBeAttached();
  await transactions.settled();
  await page.screenshot({ path: 'test-results/category-list-phone.png' });
  await list.getByRole('option', { name: 'Uncategorised' }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(transactions.category('Bakery')).toHaveText('Choose category');
  await page.screenshot({ path: 'test-results/categories-phone.png' });
  await transactions.category('Bakery').tap();
  await list.getByRole('option', { name: /^Groceries/ }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await app.reload();
  await expect(transactions.category('Bakery')).toHaveText('Groceries');
});

test('leaves nothing under the add button at the end of a page, and hides it while rows are ticked', async () => {
  const { app } = prepared();
  const { transactions, budget, page } = app;
  const add = page.getByRole('link', { name: 'Add transaction' });
  await transactions.goto();
  await expect(transactions.transaction('Bakery')).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const more = await page
    .getByRole('button', { name: /^More for / })
    .last()
    .boundingBox();
  const button = await add.boundingBox();
  expect(required(more).y + required(more).height).toBeLessThanOrEqual(required(button).y);
  await transactions.choose('Bakery');
  await expect(add).toBeHidden();
  await budget.goto();
  await expect(add).toBeVisible();
  await budget.tick('Fun');
  await expect(add).toBeHidden();
  await app.accounts.goto();
  await expect(app.shell.heading('Accounts')).toBeVisible();
  await expect(add).toHaveCount(0);
});

test('keeps Ready to Assign and the column headings in view down the budget', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  const phone = page.viewportSize() as { width: number; height: number };
  await page.setViewportSize({ ...phone, height: 400 });
  await budget.goto();
  await expect(budget.available('Fun')).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 250);
  });
  await expect(budget.readyToAssign).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('columnheader', { name: 'Available' })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(phone);
});

test('shows the tools that move and edit categories only when asked', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  await budget.goto();
  await expect(budget.category('Fun')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Fun' })).toBeHidden();
  await page.getByRole('button', { name: 'Move and edit categories' }).tap();
  await expect(page.getByRole('button', { name: 'Move Fun' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Fun' })).toBeVisible();
  await budget.rename('Fun', 'Treats');
  await budget.rename('Treats', 'Fun');
  await page.getByRole('button', { name: 'Move and edit categories' }).tap();
  await expect(page.getByRole('button', { name: 'Edit Fun' })).toBeHidden();
});

test('fits the budget’s month and arrows on the narrowest phones', async () => {
  const { app } = prepared();
  const { page } = app;
  const phone = page.viewportSize() as { width: number; height: number };
  await page.setViewportSize({ ...phone, width: 320 });
  await page.goto('/budget/2026-09');
  await expect(page.getByRole('button', { name: 'Next month' })).toBeInViewport({ ratio: 1 });
  expect(await app.sidewaysOverflow('/budget/2026-09')).toBeLessThanOrEqual(0);
  await page.setViewportSize(phone);
});

test('opens a report at its newest month', async () => {
  const { app } = prepared();
  const { page } = app;
  await page.goto('/reports');
  await expect(page.locator('th[data-newest="true"]')).toBeInViewport({ ratio: 1 });
});

test('signs out from the menu', async () => {
  const { shell, page } = prepared().app;
  await shell.tabs.getByRole('button', { name: 'More' }).click();
  await shell.signOut();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
