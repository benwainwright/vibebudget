import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds } from './support.ts';

test.describe.configure({ mode: 'serial' });

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.account({ name: 'Current', startingBalance: 5000 });
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries'] });
  await api.target({ categoryId: ids['Groceries'] as string, amount: 100 });
  await api.schedule({ name: 'Pay', amount: pounds(1000), anchorDate: `${MONTH}-28`, categoryId: 'income', isSalary: true });
  await api.schedule({ name: 'Landlord', amount: pounds(-600), anchorDate: `${MONTH}-01`, categoryId: ids['Rent'] });
  await api.schedule({ name: 'Deposit', amount: pounds(-50), frequency: 'once', anchorDate: `${MONTH}-01`, categoryId: ids['Rent'] });
  const app = await signedIn({ browser, api });
  await app.scenario.goto();
  await app.scenario.create();
  return { app, api };
});

test('changes an income, puts it back, and removes it', async () => {
  const { scenario } = prepared().app;
  await scenario.press('Edit Pay');
  await scenario.fill({ Amount: '1500' });
  await scenario.saveForm();
  await expect(scenario.income('Pay')).toContainText('£1,500.00');
  await scenario.press('Edit Pay');
  await scenario.press('Cancel');
  await scenario.press('Put Pay back');
  await expect(scenario.income('Pay')).toContainText('£1,000.00');
  await scenario.press('Delete Pay');
  await expect(scenario.income('Pay')).toContainText('Deleted');
  await scenario.press('Put Pay back');
  await expect(scenario.income('Pay')).toContainText('next on');
});

test('adds an income of its own, and removes it again', async () => {
  const { scenario } = prepared().app;
  await scenario.press('Add income');
  await scenario.fill({ Name: 'Side job', Amount: '200' });
  await scenario.saveForm();
  await expect(scenario.income('Side job')).toContainText('£200.00');
  await scenario.press('Delete Side job');
  await expect(scenario.income('Side job')).toHaveCount(0);
});

test('stops a payment from one month on, and puts it back', async () => {
  const { scenario } = prepared().app;
  await expect(scenario.amount('Rent', 0)).toHaveText('£650');
  await scenario.amount('Rent', 2).click();
  await scenario.press('Delete Landlord');
  await expect(scenario.amount('Rent', 1)).toHaveText('£600');
  await expect(scenario.amount('Rent', 2)).toHaveText('–');
  await scenario.press('Put Landlord back');
  await expect(scenario.amount('Rent', 2)).toHaveText('£600');
  await scenario.press('Close');
});

test('adds a payment every month and one paid once', async () => {
  const { scenario } = prepared().app;
  await scenario.amount('Rent', 1).click();
  await scenario.press('Scheduled payment');
  await scenario.fill({ Name: 'Parking', Amount: '30' });
  await scenario.saveForm();
  await scenario.press('One-off payment');
  await scenario.fill({ Name: 'New key', Amount: '5' });
  await scenario.saveForm();
  await expect(scenario.amount('Rent', 1)).toHaveText('£635');
  await expect(scenario.amount('Rent', 2)).toHaveText('£630');
  await scenario.press('Delete Parking');
  await expect(scenario.amount('Rent', 2)).toHaveText('£600');
  await scenario.press('Close');
});

test('pays something on top of a category’s target', async () => {
  const { scenario } = prepared().app;
  await scenario.amount('Groceries', 1).click();
  await scenario.press('One-off payment');
  await scenario.fill({ Name: 'Party food', Amount: '40' });
  await scenario.saveForm();
  await expect(scenario.amount('Groceries', 1)).toHaveText('£140');
  await expect(scenario.amount('Groceries', 2)).toHaveText('£100');
  await scenario.press('Delete Party food');
  await expect(scenario.amount('Groceries', 1)).toHaveText('£100');
});

test('snoozes a target, changes it for one month, and puts it back', async () => {
  const { scenario } = prepared().app;
  await scenario.press('Change target');
  await scenario.press(/^Snooze in/);
  await expect(scenario.amount('Groceries', 1)).toHaveText('£0');
  await scenario.press('Change target');
  await scenario.press(/^Stop snoozing in/);
  await expect(scenario.amount('Groceries', 1)).toHaveText('£100');
  await scenario.press('Change target');
  await scenario.fill({ 'I need': '150' });
  await scenario.justThisMonth();
  await scenario.saveForm();
  await expect(scenario.amount('Groceries', 1)).toHaveText('£150');
  await expect(scenario.amount('Groceries', 2)).toHaveText('£100');
  await scenario.press('Put the target back');
  await expect(scenario.amount('Groceries', 1)).toHaveText('£100');
});

test('keeps a target when its form is closed, and deletes it when told to', async () => {
  const { scenario, page } = prepared().app;
  await scenario.press('Change target');
  await scenario.press('Cancel');
  await scenario.press('Change target');
  await scenario.press('Close');
  await scenario.press('Change target');
  await scenario.saveForm();
  await scenario.press('Change target');
  await scenario.press('Delete target');
  await page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  await expect(scenario.amount('Groceries', 1)).toHaveText('–');
  await scenario.press('Close');
});

test('folds a group away, and shows one month at a time on a phone', async () => {
  const { scenario, page } = prepared().app;
  await scenario.toggleGroup('Bills');
  await expect(scenario.amount('Rent', 0)).toHaveCount(0);
  await scenario.toggleGroup('Bills');
  await page.setViewportSize(PHONE);
  await expect(scenario.amount('Rent', 0)).toHaveText('£650');
  await scenario.press('Month after');
  await expect(scenario.amount('Rent', 0)).toHaveText('£605');
  await scenario.press('Month before');
  await expect(scenario.amount('Rent', 0)).toHaveText('£650');
  await page.setViewportSize(DESKTOP);
});

test('asks before throwing changes away', async () => {
  const { scenario } = prepared().app;
  await scenario.press('Cancel');
  await scenario.press('Cancel');
  await expect(scenario.grid).toBeVisible();
  await scenario.press('Cancel');
  await scenario.press('Leave');
  await expect(scenario.grid).toBeHidden();
});
