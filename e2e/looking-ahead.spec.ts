import { required, valueIfKnown } from '@budget/core';
import { expect, test } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds, TODAY } from './support.ts';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };

const monthsFromNow = (count: number): string => {
  const [year, month] = MONTH.split('-').map(Number);
  return new Date(Date.UTC(required(year), required(month) - 1 + count, 1))
    .toISOString()
    .slice(0, 7);
};

const NEXT_MONTH = monthsFromNow(1);

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 6000 });
  const ids = await api.categories({
    Everyday: ['Food', 'Gym', 'Gifts', 'Holiday', 'Fun', 'Rent'],
  });
  await api.schedule({
    name: 'Wages',
    amount: pounds(2000),
    anchorDate: daysFromToday(10),
    categoryId: 'income',
    isSalary: true,
  });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  await app.home.heading.waitFor();
  const idOf = (name: string) => required(valueIfKnown(ids, name));
  return { app, api, current, idOf };
});

test('auto budgets for weekly spending, and for later months taken below nothing', async () => {
  const { app, api, idOf } = prepared();
  const { budget, page } = app;
  await api.target({
    categoryId: idOf('Food'),
    amount: 30,
    extra: { kind: 'weekly', mode: 'add', unit: 'week', dueDate: TODAY },
  });
  await api.target({ categoryId: idOf('Gym'), amount: 40 });
  await api.target({
    categoryId: idOf('Holiday'),
    amount: 600,
    extra: { kind: 'yearly', unit: 'year', dueDate: `${monthsFromNow(6)}-15` },
  });
  for (const name of ['Gym', 'Gifts', 'Holiday']) {
    await api.assign({ categoryId: idOf(name), amount: -25, month: NEXT_MONTH });
  }
  await budget.goto(NEXT_MONTH);
  await expect(budget.assigned('Gifts')).toHaveValue('-25.00');
  await budget.goto();
  await budget.autoBudget();
  await expect(page.getByText(/^Auto budget assigned £/)).toBeVisible();
  await budget.goto(NEXT_MONTH);
  await expect(budget.assigned('Gifts')).toHaveValue('0.00');
  await expect(budget.assigned('Gym')).not.toHaveValue(/^-/);
  await expect(budget.assigned('Food')).toHaveValue(/^1[25]0\.00$/);
});

test('forecasts schedules only between the dates in their own searches', async () => {
  const { app, api, idOf } = prepared();
  const { page, comingUp } = app;
  const bounded = {
    Later: `payee = later and date > ${daysFromToday(10)}`,
    Sooner: `payee = sooner and date < ${daysFromToday(15)}`,
    Once: `payee = once and date = ${daysFromToday(20)}`,
    Always: `payee = always and date != ${daysFromToday(20)}`,
  };
  for (const [name, query] of Object.entries(bounded)) {
    await api.schedule({
      name,
      amount: pounds(-1),
      frequency: 'every 10 days',
      anchorDate: TODAY,
      query,
      categoryId: idOf('Fun'),
    });
  }
  await page.goto('/scheduled/coming-up');
  await expect(comingUp.heading).toBeVisible();
  const list = page.getByTestId('coming-up');
  await expect(list.getByTestId('upcoming-Always')).not.toHaveCount(0);
  await expect(list.getByTestId('upcoming-Once')).toHaveCount(1);
  await expect(list.getByTestId('upcoming-Sooner')).toHaveCount(2);
});

test('forecasts a scenario that wakes a snoozed target and replaces a payment already seen', async () => {
  const { app, api, current, idOf } = prepared();
  const { scenario, page, reports } = app;
  await api.target({ categoryId: idOf('Gifts'), amount: 100 });
  await api.call({
    method: 'PUT',
    path: `/budget/${MONTH}/categories/${idOf('Gifts')}/target/snooze`,
    data: { snoozed: true },
  });
  await api.transaction({
    accountId: current,
    payee: 'Landlord',
    amount: -50,
    fields: { categoryId: idOf('Rent'), date: daysFromToday(-1) },
  });
  await api.schedule({
    name: 'Landlord',
    amount: pounds(-50),
    anchorDate: daysFromToday(-1),
    categoryId: idOf('Rent'),
    query: 'payee = Landlord',
  });
  await scenario.goto();
  await scenario.create();
  await scenario.amount('Gifts', 0).click();
  await scenario.press('Change target');
  await scenario.press(/^Stop snoozing in/);
  await expect(scenario.amount('Gifts', 0)).toHaveText('£100');
  await scenario.press('Change target');
  await scenario.press(/^Snooze in/);
  await scenario.press('Change target');
  await scenario.press(/^Stop snoozing in/);
  await scenario.press('Close');
  await scenario.amount('Rent', 1).click();
  await scenario.press('Edit Landlord');
  await scenario.fill({ Amount: '80' });
  await scenario.saveForm();
  await scenario.press('Close');
  await expect(scenario.amount('Rent', 1)).toHaveText('£80');
  await scenario.save('Dearer rent');
  await expect(reports.balance).toContainText('“Dearer rent”');
  await expect(page.locator(`[data-testid^="event-Landlord-${NEXT_MONTH}"]`).first()).toContainText(
    '£80.00',
  );
});

test('says on a phone what is set aside, and makes up what a long target missed', async () => {
  const { app, api, idOf } = prepared();
  const { page } = app;
  const lastMonth = monthsFromNow(-1);
  const extra = { kind: 'yearly', unit: 'year', dueDate: `${monthsFromNow(8)}-02` };
  await api.target({ categoryId: idOf('Fun'), amount: 900, month: lastMonth, extra });
  await api.assign({ categoryId: idOf('Fun'), amount: 40 });
  await page.setViewportSize(PHONE);
  await page.goto('/forecast');
  await expect(page.getByRole('table', { name: 'Ledger' })).toContainText(/£[\d,.]+ aside/);
  await page.setViewportSize(DESKTOP);
});
