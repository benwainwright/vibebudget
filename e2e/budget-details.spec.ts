import { expect, test } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, TODAY } from './support.ts';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 500 });
  const ids = await api.categories({ Bills: ['Rent', 'Gas'], Everyday: ['Food', 'Fun'] });
  await api.assign({ categoryId: ids['Food'] as string, amount: 50 });
  await api.schedule({
    name: 'Boiler cover',
    amount: -1800,
    anchorDate: TODAY,
    categoryId: ids['Gas'],
    query: 'payee = boiler',
  });
  await api.schedule({
    name: 'Meter',
    amount: null,
    anchorDate: `${MONTH}-28`,
    categoryId: ids['Gas'],
    query: 'payee = meter',
  });
  const app = await signedIn({ browser, api, options: { viewport: { width: 1700, height: 900 } } });
  await app.budget.goto();
  return { app, api, current, ids };
});

test('adds the whole budget up beside it on a wide screen', async () => {
  const { page } = prepared().app;
  const whole = page.getByRole('region', { name: 'Whole budget' });
  await expect(whole).toContainText('Income');
  await expect(whole).toContainText('£50.00');
});

test('lists what’s scheduled for a category this month', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  await page.getByRole('button', { name: 'Scheduled payments for Gas' }).click();
  const payments = budget.openPopover();
  await expect(payments.getByTestId('scheduled-payment')).toHaveCount(2);
  await expect(payments).toContainText('Boiler cover');
  await expect(payments).toContainText('Any amount');
});

test('moves categories within and between groups with the arrow keys', async () => {
  const { budget } = prepared().app;
  await budget.goto();
  await budget.handle('Gas').press('ArrowUp');
  await expect.poll(() => budget.categories('Bills')).toEqual(['Gas', 'Rent']);
  await budget.handle('Rent').press('ArrowDown');
  await expect.poll(() => budget.categories('Everyday')).toEqual(['Rent', 'Food', 'Fun']);
  await budget.handle('Fun').press('ArrowDown');
  await budget.handle('Everyday').press('ArrowUp');
  await expect.poll(() => budget.groups()).toEqual(['Everyday', 'Bills']);
});

test('puts a category back when its drag is cancelled', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  await expect(budget.handle('Fun')).toBeVisible();
  const before = await budget.categories('Everyday');
  const handle = await budget.handle('Fun').boundingBox();
  await page.mouse.move(Number(handle?.x) + 5, Number(handle?.y) + 5);
  await page.mouse.down();
  await page.mouse.move(Number(handle?.x) + 5, Number(handle?.y) - 60, { steps: 8 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect.poll(() => budget.categories('Everyday')).toEqual(before);
});

test('chooses which day a weekly or monthly target is due by', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  const weekly = await budget.openTarget('Fun');
  await weekly.getByText('Weekly', { exact: true }).click();
  await weekly.getByLabel('I need').fill('5');
  await budget.pick({ within: weekly, label: 'Every', name: 'Friday' });
  await weekly.getByRole('button', { name: /^(Save|Add)$/ }).click();
  await expect(weekly).toBeHidden();
  const monthly = await budget.openTarget('Food');
  await monthly.getByLabel('I need').fill('80');
  await budget.pick({ within: monthly, label: 'By', name: 'The 27th' });
  await monthly.getByRole('button', { name: /^(Save|Add)$/ }).click();
  await expect(monthly).toBeHidden();
  await expect(budget.targetTip('Food', '27th')).toBeVisible();
  await budget.autoBudget();
  await page.goto('/history?show=auto');
  await expect(page.getByText(/by the 1st of each month, due (on|\d)/).first()).toBeVisible();
});

test('puts the budget back when a change can’t be saved, though others were', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  const before = await budget.assigned('Rent').inputValue();
  await page.route('**/api/budget/*/categories/*', async (route) => {
    await (route.request().postData()?.includes('4200') === true
      ? route.fulfill({ status: 500, json: { error: 'The server is having a rest' } })
      : route.continue());
  });
  await budget.assign('Rent', '42');
  await budget.assign('Fun', '7');
  await expect(budget.notice('The server is having a rest')).toBeVisible();
  await expect(budget.assigned('Rent')).toHaveValue(before);
  await expect(budget.assigned('Fun')).toHaveValue('7.00');
  await page.unroute('**/api/budget/*/categories/*');
});

test('finds the transaction that settles an overdue payment by searching', async () => {
  const { app, api, current } = prepared();
  const { home, page } = app;
  await api.schedule({
    name: 'Magazine',
    amount: -600,
    anchorDate: daysFromToday(-3),
    query: 'payee = magazine',
  });
  await api.transaction({
    accountId: current,
    payee: 'Press Ltd',
    amount: -6.5,
    fields: { date: daysFromToday(-2) },
  });
  await home.goto();
  await home.openOverdue('Magazine');
  await home.closePanel('Settle Magazine');
  await home.openOverdue('Magazine');
  await page.getByLabel('Search transactions').last().fill('nothing like it');
  await expect(page.getByText('No transactions match “nothing like it”.')).toBeVisible();
  await page.getByLabel('Search transactions').last().fill('press');
  await home.matchOverdue('Magazine', 'Press Ltd');
  await expect(home.upcoming.getByText('Magazine')).toHaveCount(0);
});

test('takes a part off a payment’s split again', async () => {
  const { home, page } = prepared().app;
  await home.goto();
  await home.upcoming.getByRole('button', { name: 'Change Boiler cover' }).click();
  const sheet = home.dialog('Change Boiler cover');
  await sheet.getByRole('button', { name: 'Split it' }).click();
  await sheet.getByRole('button', { name: 'Add part' }).click();
  const parts = sheet.getByLabel(/^Amount \d$/);
  const count = await parts.count();
  await sheet.getByRole('button', { name: 'Delete part 1' }).click();
  await expect(parts).toHaveCount(count - 1);
  await page.keyboard.press('Escape');
});
