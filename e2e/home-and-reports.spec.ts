import { expect, test, type Page } from '@playwright/test';
import { Api, navigate, signedIn } from './support.ts';

// The home page's forecast, overspending and budget summary, arranging the
// home page, and the spending and forecast reports.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;
let current: string;
let ids: Record<string, string>;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 500)).id;
  ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries'] });
  // More than there is, so only the forecast that spends targets in full runs out.
  await api.target(ids.Rent as string, 2000);
  page = await signedIn(browser, api);
  await page.goto('/');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const sections = () => page.locator('[data-section]').evaluateAll((all) => all.map((section) => section.getAttribute('data-section')));
const forecastSummary = () => page.getByTestId('forecast-summary');

test('says on the home page whether money stays above zero, and links to the forecast', async () => {
  await expect(forecastSummary()).toContainText('Money stays above zero for the next 12 months.');
  await expect(forecastSummary()).toContainText('Targets spend what’s funded for them');
  await forecastSummary().getByRole('link', { name: 'See the forecast' }).click();
  await expect(page).toHaveURL(/tab=forecast&months=12/);
  await expect(page.getByRole('radio', { name: '12 months' })).toBeChecked();
  await expect(page.getByText('There’s enough to pay every bill')).toBeVisible();
});

test('forecasts targets spent in full, which the home page then follows', async () => {
  await page.getByRole('radiogroup', { name: 'Targets spend' }).getByText('In full').click();
  await expect(page.getByText(/^Money runs out on /)).toBeVisible();
  await expect(page.getByRole('table', { name: 'Forecast by month' })).toBeVisible();
  await page.getByRole('radiogroup', { name: 'How far ahead' }).getByText('Next month').click();
  await expect(page).toHaveURL(/months=1/);

  await navigate(page, 'Home');
  await expect(forecastSummary()).toContainText(/Money drops below zero on /);
  await expect(forecastSummary()).toContainText('Targets spend in full');
});

test('warns about overspent categories, and links to the budget to cover them', async () => {
  await api.assign(ids.Groceries as string, 100);
  await api.transaction(current, 'Supermarket', -130, { categoryId: ids.Groceries });
  await page.reload();
  const overspent = page.getByTestId('overspent');
  await expect(overspent).toContainText('Groceries');
  await expect(overspent).toContainText('£30.00 over');
  await overspent.getByRole('link', { name: 'Cover it in the budget' }).click();
  await expect(page.getByTestId('ready-to-assign')).toBeVisible();
  await navigate(page, 'Home');
});

test('shows the categories chosen for the budget summary', async () => {
  await page.getByRole('button', { name: 'Choose categories' }).click();
  const drawer = page.getByRole('dialog', { name: 'Customise the home page' });
  const choose = drawer.getByLabel('Categories in the budget summary');
  await choose.click();
  await page.locator('.ant-select-dropdown:visible').getByText('Groceries', { exact: true }).click();
  await page.locator('.ant-select-dropdown:visible').getByText('Rent', { exact: true }).click();
  await page.keyboard.press('Escape');

  const summary = page.getByTestId('budget-summary');
  await expect(summary.getByTestId('summary-Groceries')).toContainText('-£30.00');
  await expect(summary.getByTestId('summary-Rent')).toContainText('£0.00 of £2,000.00 target');
});

test('arranges the home page, and keeps it that way', async () => {
  const drawer = page.getByRole('dialog', { name: 'Customise the home page' });
  if (!(await drawer.isVisible())) await page.getByRole('button', { name: 'Customise' }).click();
  await drawer.getByLabel('Show Accounts').click();
  await drawer.getByRole('button', { name: 'Move Budget summary up' }).click();
  await drawer.getByRole('button', { name: 'Move Budget summary up' }).click();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  const expected = ['waiting', 'forecast', 'overspent', 'uncategorised', 'upcoming', 'summary', 'schedules', 'bills'];
  await expect.poll(sections).toEqual(expected);
  await page.reload();
  await expect.poll(sections).toEqual(expected);

  // And back.
  await page.getByRole('button', { name: 'Customise' }).click();
  await drawer.getByLabel('Show Accounts').click();
  await page.keyboard.press('Escape');
  await expect.poll(sections).toContain('accounts');
});

test('reports spending by category and month', async () => {
  await navigate(page, 'Reports');
  const table = page.getByRole('table', { name: 'Spending by category and month' });
  await expect(table.getByTestId('row-Groceries')).toContainText('£130.00');
  await expect(table.getByTestId('row-total')).toContainText('£130.00');
  // A column a month, with the category, total and average.
  await expect(table.locator('thead th')).toHaveCount(15);
  await page.getByRole('radiogroup', { name: 'Months shown' }).getByText('6 months').click();
  await expect(table.locator('thead th')).toHaveCount(9);
  await expect(table.getByTestId('row-Groceries')).toContainText('£130.00');
});
