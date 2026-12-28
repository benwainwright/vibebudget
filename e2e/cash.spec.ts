import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 1000 });
  const { id: cash } = await api.account({ name: 'Wallet', fields: { type: 'cash' } });
  const ids = await api.categories({ Everyday: ['Groceries'] });
  await api.assign({ categoryId: ids['Groceries'] as string, amount: 200 });
  await api.transaction({ accountId: current, payee: 'Cash machine', amount: -50, fields: { transferAccountId: cash } });
  const app = await signedIn({ browser, api });
  await app.budget.goto();
  return { app, api };
});

test('sets aside money taken out in cash, so it can’t be assigned', async () => {
  const { app } = prepared();
  await expect(app.budget.readyToAssign).toContainText('£750.00');
  await app.page.getByRole('button', { name: '£50.00 in cash, not in any category' }).click();
  await expect(app.page.getByText(/cash can’t pay for anything by card/)).toBeVisible();
  await app.page.keyboard.press('Escape');
});

test('pays in cash from what’s set aside, not from the category', async () => {
  const { app } = prepared();
  const { budget, newTransaction, page, shell, transactions } = app;
  await shell.account('Wallet').click();
  await transactions.add();
  await newTransaction.fill({ amount: '12', payee: 'Market', category: 'Groceries' });
  await newTransaction.submit();
  await expect(page.getByText('Added', { exact: true })).toBeVisible();
  await budget.goto();
  await expect(page.getByTestId('budget-warnings')).toContainText('£38.00 in cash, not in any category');
  await expect(budget.available('Groceries')).toHaveText('£200.00');
  await expect(budget.readyToAssign).toContainText('£750.00');
  const activity = await budget.openActivity('Groceries');
  await expect(activity).toContainText('Market');
  await expect(activity).toContainText('£12.00 of this was in cash.');
});

test('takes withdrawals from a category, to be covered when it’s short', async () => {
  const { app, api } = prepared();
  const { budget, page } = app;
  const ids = await api.categories({ Wallet: ['Cash spending'] });
  await api.assign({ categoryId: ids['Cash spending'] as string, amount: 20 });
  await app.accounts.goto();
  await app.accounts.menu('Wallet', 'Edit');
  const dialog = app.accounts.dialog('Edit Wallet');
  await app.accounts.pick({ within: dialog, label: 'Take withdrawals from', name: 'Cash spending' });
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await budget.goto();
  await expect(budget.available('Cash spending')).toHaveText('-£30.00');
  await expect(page.getByTestId('category-Cash spending')).toContainText('£38.00 still in cash');
  await expect(budget.readyToAssign).toContainText('£780.00');
  await expect(page.getByTestId('budget-warnings')).toContainText('£30.00 overspent');
});
