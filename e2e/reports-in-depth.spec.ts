import { expect, test } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { boxOf } from './pages/box.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH } from './support.ts';

const BILLS = ['Rent', 'Gas', 'Water', 'Phone', 'Council', 'Broadband', 'Insurance'];

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 900 });
  const ids = await api.categories({ Everyday: ['Food', 'Fun'], Bills: BILLS });
  await api.assign({ categoryId: ids['Food'] as string, amount: 60 });
  await api.assign({ categoryId: ids['Fun'] as string, amount: 60 });
  for (const [index, payee] of ['Bakery', 'Deli', 'Cinema', 'Zoo', 'Grocer', 'Butcher', 'Florist', 'Kiosk'].entries()) {
    await api.transaction({ accountId: current, payee, amount: -(index + 1), fields: { categoryId: ids['Food'], date: daysFromToday(0) } });
  }
  await api.payeeTags('Bakery', ['shops']);
  await api.payeeTags('Zoo', ['days out']);
  await Promise.all(
    Object.entries(ids)
      .filter(([name]) => BILLS.includes(name))
      .map(([name, categoryId]) =>
        api.schedule({ name, amount: -70_000, anchorDate: `${MONTH}-28`, categoryId, query: `payee = ${name}` }),
      ),
  );
  const app = await signedIn({ browser, api });
  return { app, api, current, ids };
});

test('lists everything that falls short in the forecast, once asked', async () => {
  const { reports, page } = prepared().app;
  await page.goto('/forecast');
  const short = reports.balance.getByRole('listitem');
  await expect(reports.balance).toContainText('The budget doesn’t balance');
  await expect(short).toHaveCount(0);
  await reports.balance.getByRole('button', { name: 'Show which' }).click();
  await expect(short.filter({ hasText: 'Rent' })).toBeVisible();
  await reports.balance.getByRole('button', { name: 'Hide' }).click();
  await expect(short).toHaveCount(0);
});

for (const width of [1440, 1100, 800, 390]) {
  test(`keeps the dates in one place as “How this works” opens, ${String(width)}px wide`, async () => {
    const { page } = prepared().app;
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/forecast', '/reports', '/reports?tab=payees']) {
      await page.goto(path);
      const dates = page.locator('.ant-picker-range');
      await expect(dates).toBeVisible();
      const before = await boxOf(dates);
      await page.getByText('How this works').click();
      await expect(page.locator('details[open]')).toBeVisible();
      expect(await boxOf(dates), path).toEqual(before);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
  });
}

test('says what the age of money and lowest on hand are where pointed at', async () => {
  const { reports, page } = prepared().app;
  await page.goto('/forecast');
  const lowest = reports.chart('Lowest on hand each month');
  await lowest.locator('svg').first().hover();
  await expect(lowest).toContainText(/20\d\d/);
  const age = reports.chart('Age of money');
  await age.locator('svg').first().hover();
  await expect(age).toContainText(/ old/);
});

test('steps a report later, and takes dates chosen from the calendar', async () => {
  const { reports, page } = prepared().app;
  await page.goto('/reports');
  await expect(reports.spending).toBeVisible();
  await reports.earlier();
  await expect(page).toHaveURL(/from=/);
  const before = page.url();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).not.toHaveURL(before);
  const [from, to] = [page.getByLabel('From', { exact: true }), page.getByLabel('To', { exact: true })];
  await from.click();
  await from.fill('1 Mar 2026');
  await from.press('Enter');
  await to.fill('30 Apr 2026');
  await to.press('Enter');
  await expect(page).toHaveURL(/from=2026-03-01&to=2026-04-30/);
});

test('finds a payee in the report, and adds up by tag', async () => {
  const { reports, page } = prepared().app;
  await page.goto('/reports?tab=payees');
  await expect(reports.spendingWith('Bakery')).toBeVisible();
  await page.getByLabel('Search payees').fill('zoo');
  await expect(reports.spendingWith('Bakery')).toHaveCount(0);
  await expect(reports.spendingWith('Zoo')).toBeVisible();
  await page.getByLabel('Search payees').fill('');
  await reports.addUpBy('Payee tag');
  await expect(reports.spendingTagged('shops')).toContainText('£1');
  await expect(reports.spendingTagged('No tag')).toBeVisible();
});

test('shows what came in and went out, and net worth across every account, over time', async () => {
  const { app, api } = prepared();
  const { reports, page } = app;
  await api.account({ name: 'Pension', startingBalance: 5000, fields: { type: 'savings', onBudget: false } });
  await page.goto('/reports?range=3');
  await reports.tab('Trends');
  await expect(reports.balancesOf('Current')).toContainText('£864.00');
  await expect(reports.balancesOf('Pension')).toContainText('£5,000.00');
  await expect(reports.balancesOf('total')).toContainText('£5,864.00');
  const [flows, worth] = [reports.chart('Money in and out'), reports.chart('Net worth')];
  await flows.locator('svg').first().hover();
  await expect(flows).toContainText('Left over');
  await worth.locator('svg').first().hover();
  await expect(worth).toContainText(/Net worth-?£/);
});

test('shows what went up since the dates before, and what it’s made of', async () => {
  const { app, api, ids } = prepared();
  const { reports, page } = app;
  const { id: joint } = await api.account({ name: 'Joint', startingBalance: 100 });
  const yesterday = { categoryId: ids['Food'], date: daysFromToday(-1) };
  await api.transaction({ accountId: joint, payee: 'Market', amount: -10, fields: yesterday });
  await page.goto(`/reports?from=${daysFromToday(0)}&to=${daysFromToday(0)}`);
  await reports.tab('Changes');
  await expect(reports.changeIn('Food')).toContainText('+£26.00');
  await reports.changeIn('Food').getByRole('button', { name: 'Food, before: £10.00' }).click();
  await expect(reports.activity).toHaveCount(1);
  await expect(reports.activity).toContainText('Market');
});

test('adds up what regular payments cost a month and a year', async () => {
  const { app, api } = prepared();
  const { reports, page } = app;
  await api.schedule({ name: 'Magazine', amount: -5200, frequency: 'yearly', anchorDate: daysFromToday(40), query: 'payee = Magazine' });
  await page.goto('/reports');
  await reports.tab('Regular payments');
  await expect(reports.costOf('Rent')).toContainText('£8,400.00');
  await expect(reports.costOf('Magazine')).toContainText('£4.33');
  await expect(reports.costOf('group-Going out')).toContainText('£58,852.00');
});

test('shows the budget’s history by kind, with what a reset put back, and earlier entries', async () => {
  const { app, api, ids } = prepared();
  const { budget, page } = app;
  const amounts = Array.from({ length: 60 }, (_item, index) => 61 + index);
  for (const amount of amounts) {
    await api.assign({ categoryId: ids['Fun'] as string, amount });
  }
  await budget.goto();
  await budget.reset('assigned');
  await page.goto('/history');
  const reset = page.getByRole('button', { name: /^Reset what’s assigned/ });
  await reset.click();
  await expect(page.getByRole('table', { name: 'Put back in Ready to Assign' })).toContainText('Fun');
  await reset.click();
  await expect(page.getByRole('table', { name: 'Put back in Ready to Assign' })).toHaveCount(0);
  const entries = page.getByRole('main').getByRole('listitem');
  const shown = await entries.count();
  await entries.last().scrollIntoViewIfNeeded();
  await expect.poll(() => entries.count()).toBeGreaterThan(shown);
  await page.getByRole('radiogroup', { name: 'Show' }).getByText('Budget', { exact: true }).click();
  await expect(page).toHaveURL(/show=budget/);
  await page.getByRole('radiogroup', { name: 'Show' }).getByText('All', { exact: true }).click();
  await expect(page).toHaveURL(/\/history$/);
});
