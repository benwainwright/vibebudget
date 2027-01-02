import { type CategoryPace, type Dashboard, getLastDayOf } from '@budget/core';
import { expect, test, type Page } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, TODAY } from './support.ts';

const PURCHASES = 4;

test.describe.configure({ mode: 'serial' });

async function standInOnLastDay(page: Page, categoryId: string) {
  if (TODAY !== getLastDayOf(MONTH)) {
    return;
  }
  const pace: CategoryPace = {
    categoryId,
    name: 'Groceries',
    left: 100,
    isAfterBills: false,
    perDay: 100,
    short: 6000,
    runsOutOn: TODAY,
  };
  await page.route('**/api/dashboard', async (route) => {
    const response = await route.fetch();
    const dashboard = (await response.json()) as Dashboard;
    await route.fulfill({ response, json: { ...dashboard, paces: [pace] } });
  });
}

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 5000 });
  const ids = await api.categories({ Everyday: ['Groceries', 'Eating out'] });
  const groceries = ids['Groceries'] as string;
  await api.assign({ categoryId: groceries, amount: 2001 });
  for (let purchase = 0; purchase < PURCHASES; purchase += 1) {
    await api.transaction({ accountId: current, payee: 'Supermarket', amount: -500, fields: { categoryId: groceries } });
  }
  const app = await signedIn({ browser, api });
  await standInOnLastDay(app.page, groceries);
  await app.home.goto();
  return { app, api };
});

test('warns of a category that’s likely to run out before the month ends', async () => {
  const { app } = prepared();
  const { home } = app;
  await expect(home.runningOut.getByRole('listitem')).toHaveCount(1);
  await expect(home.runningOut).toContainText('Likely to run out around');
  await expect(home.runningOut).toContainText('£1.00 left.');
  await home.chooseSummaryCategories(['Groceries']);
  await home.closeCustomiser();
  await expect(home.summaryOf('Groceries')).toContainText('Likely to run out around');
});

test('goes to what was spent from it this month', async () => {
  const { app } = prepared();
  await app.home.runningOut.getByRole('link', { name: 'Groceries', exact: true }).click();
  await expect(app.transactions.transaction('Supermarket').first()).toBeVisible();
  await app.shell.go('Home');
});

test('covers it with what it’s likely to need', async () => {
  const { app } = prepared();
  const { home, cover } = app;
  await home.runningOut.getByRole('link', { name: 'Cover Groceries' }).click();
  await expect(cover.need).toContainText('Groceries has £1.00, and is likely to need about £');
  await cover.amount.fill('900');
  await cover.takeFrom('Ready to Assign');
  await expect(app.page.getByText('Moved £900.00 from Ready to Assign to Groceries')).toBeVisible();
});
