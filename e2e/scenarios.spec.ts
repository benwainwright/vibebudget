import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.account({ name: 'Current', startingBalance: 5000 });
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries'] });
  await api.target({ categoryId: ids['Groceries'] as string, amount: 100 });
  await api.schedule({
    name: 'Pay',
    amount: pounds(1000),
    anchorDate: `${MONTH}-28`,
    categoryId: 'income',
    isSalary: true,
  });
  await api.schedule({
    name: 'Landlord',
    amount: pounds(-600),
    anchorDate: `${MONTH}-01`,
    categoryId: ids['Rent'],
  });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api };
});

test('makes a scenario from the budget, and forecasts it', async () => {
  const { app } = prepared();
  const { shell, scenario, reports } = app;
  await shell.go('Forecast');
  await expect(reports.balance).toContainText('The budget balances');
  await scenario.create();
  await expect(scenario.amount('Rent', 2)).toHaveText('£600');
  await scenario.amount('Rent', 2).click();
  await scenario.press('Edit Landlord');
  await scenario.fill({ Amount: '5000' });
  await scenario.saveForm();
  await scenario.press('Close');
  await expect(scenario.amount('Rent', 1)).toHaveText('£600');
  await expect(scenario.amount('Rent', 2)).toHaveText('£5,000');
  await scenario.amount('Groceries', 1).click();
  await scenario.press('Change target');
  await scenario.fill({ 'I need': '150' });
  await scenario.saveForm();
  await scenario.press('Close');
  await expect(scenario.amount('Groceries', 0)).toHaveText('£100');
  await expect(scenario.amount('Groceries', 1)).toHaveText('£150');
});

test('saves the scenario, and says it doesn’t balance', async () => {
  const { app } = prepared();
  const { page, scenario, reports } = app;
  await scenario.save('Bigger flat');
  await expect(page).toHaveURL(/scenario=/);
  await expect(reports.balance).toContainText('“Bigger flat” doesn’t balance');
});

test('leaves the budget as it was, and keeps the scenario', async () => {
  const { app } = prepared();
  const { scenario, reports } = app;
  await scenario.forecast('Your budget');
  await expect(reports.balance).toContainText('The budget balances');
  await app.reload();
  await scenario.forecast('Bigger flat');
  await expect(reports.balance).toContainText('“Bigger flat” doesn’t balance');
  await scenario.edit();
  await expect(scenario.amount('Rent', 2)).toHaveText('£5,000');
  await scenario.press('Cancel');
});

test('changes a saved scenario, which then balances', async () => {
  const { app } = prepared();
  const { scenario, reports } = app;
  await scenario.edit();
  await scenario.amount('Rent', 2).click();
  await scenario.press('Edit Landlord');
  await scenario.fill({ Amount: '700' });
  await scenario.saveForm();
  await scenario.press('Close');
  await scenario.save('Slightly bigger flat');
  await expect(reports.balance).toContainText('“Slightly bigger flat” balances');
  await app.reload();
  await expect(reports.balance).toContainText('“Slightly bigger flat” balances');
});

test('deletes a scenario, going back to the budget', async () => {
  const { app } = prepared();
  const { scenario, reports } = app;
  await scenario.edit();
  await expect(scenario.amount('Rent', 2)).toHaveText('£700');
  await scenario.press('Delete');
  await scenario.press('Delete');
  await expect(reports.balance).toContainText('The budget balances');
});
