import { expect, test, type Route } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 500 });
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries'] });
  await api.target({ categoryId: ids['Rent'] as string, amount: 2000 });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api, current, ids };
});

test('says on the home page whether the budget balances, and links to the forecast', async () => {
  const { app } = prepared();
  const { home, reports } = app;
  await expect(home.forecast).toContainText('The budget doesn’t balance');
  await expect(home.forecast).toContainText('The first is Rent, £1,500.00 short');
  await home.forecast.getByRole('link', { name: 'Go to Forecast' }).click();
  await expect(app.page).toHaveURL(/forecast\?months=12/);
  await expect(reports.dates('Next 12 months')).toBeVisible();
  await expect(reports.balance).toContainText('The budget doesn’t balance');
  await reports.balance.getByRole('button', { name: 'Show which' }).click();
  await expect(reports.balance.getByRole('listitem')).toContainText(/^Rent: £1,500.00 short on .*, and 12 more times$/);
  for (const title of ['Money on hand and set aside', 'Lowest on hand each month', 'Age of money']) {
    await expect(reports.chart(title).locator('svg')).toBeVisible();
  }
  await expect(app.page.getByText('Trend, flat')).toBeVisible();
});

test('forecasts other dates, and says what’s on hand on the day pointed at', async () => {
  const { app } = prepared();
  const { reports, shell } = app;
  await expect(reports.forecastTable).toBeVisible();
  await reports.showDates('To the end of next month');
  await expect(app.page).toHaveURL(/months=1/);
  await reports.chart('Money on hand and set aside').hover();
  await expect(reports.chart('Money on hand and set aside')).toContainText(/On hand-?£[\d,.]+Set aside£/);
  await shell.go('Home');
});

test('says it’s working on a slow forecast, keeping the last one on screen', async () => {
  const { app } = prepared();
  const { reports, shell } = app;
  const held: Route[] = [];
  await app.page.route(/reports\/forecast\?.*months=3/, (route) => {
    held.push(route);
  });
  await shell.go('Forecast');
  await expect(reports.forecastTable).toBeVisible();
  await reports.showDates('Next 3 months');
  await expect(app.page.getByText('Working out the forecast…')).toBeVisible();
  await expect(reports.forecastTable).toBeVisible();
  await Promise.all(held.map((route) => route.continue()));
  await expect(app.page.getByText('Working out the forecast…')).toBeHidden();
  await shell.go('Home');
});

test('warns about overspent categories', async () => {
  const { app, api, current, ids } = prepared();
  const { home } = app;
  await api.assign({ categoryId: ids['Groceries'] as string, amount: 100 });
  await api.transaction({ accountId: current, payee: 'Supermarket', amount: -130, fields: { categoryId: ids['Groceries'] } });
  await app.reload();
  await expect(home.overspent).toContainText('Groceries');
  await expect(home.overspent).toContainText('£30.00 over');
  await expect(home.overspent.getByRole('link', { name: 'Cover Groceries' })).toBeVisible();
});

test('shows the categories chosen for the budget summary', async () => {
  const { app } = prepared();
  const { home } = app;
  await home.chooseSummaryCategories(['Groceries', 'Rent']);
  await expect(home.summaryOf('Groceries')).toContainText('-£30.00');
  await expect(home.summaryOf('Rent')).toContainText('£0.00 of £2,000.00 target');
  await home.closeCustomiser();
  await expect(home.customiser).toBeHidden();
  await home.summaryLink.click();
  await expect(app.budget.category('Groceries')).toBeVisible();
  await app.shell.go('Home');
});

test('arranges the home page, and keeps it that way', async () => {
  const { app } = prepared();
  const { home } = app;
  await home.customise();
  await home.toggleSection('Accounts');
  await home.moveSectionUp('Budget summary');
  await home.moveSectionUp('Budget summary');
  await home.closeCustomiser();
  await expect(home.customiser).toBeHidden();

  const expected = [
    'uncategorised',
    'upcoming',
    'waiting',
    'forecast',
    'overspent',
    'pace',
    'schedules',
    'prices',
    'summary',
    'review',
    'bills',
  ];
  await expect.poll(() => home.sections()).toEqual(expected);
  await app.reload();
  await expect.poll(() => home.sections()).toEqual(expected);

  await home.customise();
  await home.toggleSection('Accounts');
  await home.closeCustomiser();
  await expect.poll(() => home.sections()).toContain('accounts');
});

test('covers an overspent category from its own page, in one tap', async () => {
  const { app } = prepared();
  const { home, cover } = app;
  await home.cover('Groceries');
  await expect(cover.need).toHaveText('Groceries has spent £30.00 more than it had.');
  await expect(cover.amount).toHaveValue('30.00');
  await cover.takeFrom('Ready to Assign');
  await expect(app.page.getByText('Moved £30.00 from Ready to Assign to Groceries')).toBeVisible();
  await expect(home.heading).toBeVisible();
  await expect(home.overspent).toBeHidden();
});

test('reports spending by category and month', async () => {
  const { app } = prepared();
  const { reports, shell } = app;
  await shell.go('Reports');
  await expect(reports.spendingOn('Groceries')).toContainText('£130.00');
  await expect(reports.spendingOn('total')).toContainText('£130.00');
  await expect(reports.columns).toHaveCount(15);
  await reports.showDates('Last 6 months');
  await expect(reports.columns).toHaveCount(9);
  await expect(reports.spendingOn('Groceries')).toContainText('£130.00');
  await reports.openAmount('Groceries, total');
  await expect(reports.activity.filter({ hasText: 'Supermarket' }).first()).toBeVisible();
  await app.page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await reports.earlier();
  await expect(app.page.getByText(/^Nothing was spent or paid in between these dates/)).toBeVisible();
});

test('reports spending by payee, over the same dates', async () => {
  const { app, api } = prepared();
  const { reports } = app;
  await reports.tab('Spending by payee');
  await expect(app.page.getByText(/^Nothing was spent or paid in between these dates/)).toBeVisible();
  await reports.showDates('This month');
  await expect(reports.spendingWith('Supermarket')).toContainText('£130.00');
  await api.payeeTags('Supermarket', ['food']);
  await app.reload();
  await reports.addUpBy('Payee tag');
  await expect(reports.spendingTagged('food')).toContainText('£130.00');
  await reports.addUpBy('Payee');
  await reports.spendingWith('Supermarket').getByRole('link', { name: 'Supermarket' }).click();
  await expect(app.transactions.transaction('Supermarket')).toBeVisible();
});
