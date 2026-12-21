import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api, MONTH } from './support.ts';

// The home page's forecast, overspending and budget summary, arranging the
// home page, and the spending and forecast reports.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let current: string;
let ids: Record<string, string>;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 500)).id;
  ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries'] });
  // More than there is, so only the forecast that spends targets in full runs out.
  await api.target(ids.Rent as string, 2000);
  app = await App.signedIn(browser, api);
  await app.home.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('says on the home page whether money stays above zero, and links to the forecast', async () => {
  const { home, reports } = app;
  await expect(home.forecast).toContainText('Money stays above zero for the next 12 months.');
  await expect(home.forecast).toContainText('Targets spend what’s funded for them');
  await home.forecast.getByRole('link', { name: 'See the forecast' }).click();
  await expect(app.page).toHaveURL(/tab=forecast&months=12/);
  await expect(reports.ahead('12 months')).toBeChecked();
  await expect(app.page.getByText('There’s enough to pay every bill')).toBeVisible();
  // Rent's target takes everything there is, so no buffer builds.
  await expect(reports.bufferIn(MONTH)).toContainText('buffer up £0.00');
});

test('forecasts targets spent in full, which the home page then follows', async () => {
  const { home, reports, shell } = app;
  await reports.targetsSpend('In full');
  await expect(app.page.getByText(/^Money runs out on /)).toBeVisible();
  await expect(reports.forecastTable).toBeVisible();
  await reports.forecastAhead('Next month');
  await expect(app.page).toHaveURL(/months=1/);

  await shell.go('Home');
  await expect(home.forecast).toContainText(/Money drops below zero on /);
  await expect(home.forecast).toContainText('Targets spend in full');
});

test('warns about overspent categories', async () => {
  const { home } = app;
  await api.assign(ids.Groceries as string, 100);
  await api.transaction(current, 'Supermarket', -130, { categoryId: ids.Groceries });
  await app.reload();
  await expect(home.overspent).toContainText('Groceries');
  await expect(home.overspent).toContainText('£30.00 over');
  await expect(home.overspent.getByRole('link', { name: 'Cover Groceries' })).toBeVisible();
});

test('shows the categories chosen for the budget summary', async () => {
  const { home } = app;
  await home.chooseSummaryCategories(['Groceries', 'Rent']);
  await expect(home.summaryOf('Groceries')).toContainText('-£30.00');
  await expect(home.summaryOf('Rent')).toContainText('£0.00 of £2,000.00 target');
});

test('arranges the home page, and keeps it that way', async () => {
  const { home } = app;
  if (!(await home.customiser.isVisible())) await home.customise();
  await home.toggleSection('Accounts');
  await home.moveSectionUp('Budget summary');
  await home.moveSectionUp('Budget summary');
  await home.closeCustomiser();
  await expect(home.customiser).toBeHidden();

  const expected = ['waiting', 'forecast', 'overspent', 'uncategorised', 'upcoming', 'summary', 'schedules', 'bills'];
  await expect.poll(() => home.sections()).toEqual(expected);
  await app.reload();
  await expect.poll(() => home.sections()).toEqual(expected);

  // And back.
  await home.customise();
  await home.toggleSection('Accounts');
  await home.closeCustomiser();
  await expect.poll(() => home.sections()).toContain('accounts');
});

test('covers an overspent category from its own page, in one tap', async () => {
  const { home, cover } = app;
  await home.cover('Groceries');
  await expect(cover.need).toHaveText('Groceries has spent £30.00 more than it had.');
  await expect(cover.amount).toHaveValue('30.00');
  await cover.takeFrom('Ready to Assign');
  await expect(app.page.getByText('Moved £30.00 from Ready to Assign to Groceries')).toBeVisible();
  // Covered, so back home, where the warning has gone.
  await expect(home.heading).toBeVisible();
  await expect(app.page.getByText('No category has spent more than it had this month.')).toBeVisible();
});

test('reports spending by category and month', async () => {
  const { reports, shell } = app;
  await shell.go('Reports');
  await expect(reports.spendingOn('Groceries')).toContainText('£130.00');
  await expect(reports.spendingOn('total')).toContainText('£130.00');
  // A column a month, with the category, total and average.
  await expect(reports.columns).toHaveCount(15);
  await reports.showDates('Last 6 months');
  await expect(reports.columns).toHaveCount(9);
  await expect(reports.spendingOn('Groceries')).toContainText('£130.00');
  await reports.openAmount('Groceries, total');
  await expect(reports.activity.filter({ hasText: 'Supermarket' }).first()).toBeVisible();
  await app.page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  // The six months before had nothing.
  await reports.earlier();
  await expect(app.page.getByText('No spending or income between these dates.')).toBeVisible();
});

test('reports spending by payee, over the same dates', async () => {
  const { reports } = app;
  await reports.tab('Spending by payee');
  await expect(app.page.getByText('No spending between these dates.')).toBeVisible();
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
