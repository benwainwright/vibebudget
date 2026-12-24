import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api, MONTH, pounds } from './support.ts';

// Forecasting a "what if" laid over the budget, which stays as it is.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  await api.account('Current', 5000);
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries'] });
  await api.target(ids.Groceries as string, 100);
  await api.schedule({ name: 'Pay', amount: pounds(1000), anchorDate: `${MONTH}-28`, categoryId: 'income', isSalary: true });
  await api.schedule({ name: 'Landlord', amount: pounds(-600), anchorDate: `${MONTH}-01`, categoryId: ids.Rent });
  app = await App.signedIn(browser, api);
  await app.home.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('makes a scenario from the budget, and forecasts it', async () => {
  const { page, shell, scenario, reports } = app;
  await shell.go('Forecast');
  await expect(reports.balance).toContainText('The budget balances');
  await scenario.create();
  await expect(scenario.amount('Rent', 2)).toHaveText('£600');
  await scenario.amount('Rent', 2).click();
  await scenario.press('Change Landlord');
  await scenario.fill({ Amount: '5000' });
  await scenario.press('Save payment');
  await scenario.press('Close');
  await expect(scenario.amount('Rent', 1)).toHaveText('£600');
  await expect(scenario.amount('Rent', 2)).toHaveText('£5,000');
  await scenario.amount('Groceries', 1).click();
  await scenario.press('Change target');
  await scenario.fill({ 'I need': '150' });
  await scenario.press('Save target');
  await scenario.press('Close');
  await expect(scenario.amount('Groceries', 0)).toHaveText('£100');
  await expect(scenario.amount('Groceries', 1)).toHaveText('£150');
  await scenario.save('Bigger flat');
  await expect(page).toHaveURL(/scenario=/);
  await expect(reports.balance).toContainText('“Bigger flat” doesn’t balance');
});

test('leaves the budget as it was, and keeps the scenario', async () => {
  const { scenario, reports } = app;
  await scenario.forecast('Your budget');
  await expect(reports.balance).toContainText('The budget balances');
  await app.reload();
  await scenario.forecast('Bigger flat');
  await expect(reports.balance).toContainText('“Bigger flat” doesn’t balance');
  await scenario.edit();
  await expect(scenario.amount('Rent', 2)).toHaveText('£5,000');
  await scenario.press('Delete');
  await scenario.press('Delete');
  await expect(reports.balance).toContainText('The budget balances');
});
