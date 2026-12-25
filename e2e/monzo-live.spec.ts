import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let monzo: string;
let ids: Record<string, string>;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  [monzo] = (await api.linkMonzo()) as [string];
  app = await App.signedIn({ browser, api });
  await app.transactions.goto(monzo);
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('shows a card payment as soon as Monzo says so, and once only when it settles', async () => {
  const { transactions } = app;
  await expect(transactions.pending('Coffee Cart')).toBeVisible();
  const payment = await api.monzoPayment({ amount: '-6.40', name: 'Noodle Bar', options: { pending: true } });
  await app.reload();
  await expect(transactions.pending('Noodle Bar')).toContainText('-£6.40');
  await transactions.categorisePending('Noodle Bar', 'Fun');
  await expect(transactions.pendingCategory('Noodle Bar')).toHaveValue('Fun');

  await api.monzoSettles(payment);
  await api.monzoSettles(payment);
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Noodle Bar')).toHaveCount(1);
  await expect(transactions.category('Noodle Bar')).toHaveValue('Fun');
  await expect(transactions.pending('Noodle Bar')).toHaveCount(0);
});

test('auto budgets when income arrives, says so above every page, and explains what it did', async () => {
  const { autoBudget, home, page, potSettings } = app;
  await api.target({ categoryId: ids['Groceries'] as string, amount: 150 });
  await potSettings.goto();
  await potSettings.autoBudgetSwitch.click();
  await expect(potSettings.autoBudgetSwitch).toBeChecked();
  await expect
    .poll(
      async () =>
        (await api.call<{ settings: { autoBudgetOnIncome: boolean } }>({ method: 'GET', path: '/pots' })).settings.autoBudgetOnIncome,
    )
    .toBe(true);

  await api.schedule({
    name: 'Bonus',
    amount: 50_000,
    anchorDate: new Date().toISOString().slice(0, 10),
    categoryId: 'income',
    query: 'payee = "Acme Bonus"',
  });
  await api.monzoPayment({ amount: '500.00', name: 'Acme Bonus' });
  await home.goto();
  await expect(autoBudget.ranNotice).toContainText('Acme Bonus paid in £500.00 as it arrived');
  await autoBudget.seeWhatItDid();
  await expect(page).toHaveURL(/\/history\?show=auto&run=/);
  await expect(autoBudget.step(/^Targets for/).first()).toContainText('Groceries');
  await expect(autoBudget.runs.first()).toContainText('Acme Bonus paid in £500.00 as it arrived');

  await expect.poll(async () => (await api.call<{ unseen: number }>({ method: 'GET', path: '/budget/auto/runs' })).unseen).toBe(0);
  await home.goto();
  await expect(home.heading).toBeVisible();
  await expect(autoBudget.ranNotice).toHaveCount(0);
  await app.reload();
  await expect(home.heading).toBeVisible();
  await expect(autoBudget.ranNotice).toHaveCount(0);
});

test('pays spending from the account back from its category’s pot, straight away', async () => {
  const { budget, potSettings, shell } = app;
  await api.assign({ categoryId: ids['Fun'] as string, amount: 30 });
  await shell.go('Budget');
  await budget.keepInPot('Everyday', 'Holiday');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('Holiday');
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { enabled: true } });
  await api.call({ method: 'POST', path: '/pots/sync' });
  await api.sync(monzo);
  await app.reload();
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
  const before = await potBalance('Holiday');

  await api.monzoPayment({ amount: '-9.00', name: 'Noodle Bar' });
  await expect.poll(() => potBalance('Holiday')).toBe(before - 900);
  await app.reload();
  await expect(potSettings.potHistory).toContainText('£9.00 out of Holiday');
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
});

test('shows a card payment made from a pot in its ledger, and doesn’t put the money back', async () => {
  const { page, potSettings, transactions } = app;
  const before = await potBalance('Holiday');
  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-4.00', name: 'Noodle Bar' });
  await api.call({ method: 'POST', path: '/pots/sync' });
  expect(await potBalance('Holiday')).toBe(before - 400);
  await page.goto(`/pots/${monzo}/pot_mock_holiday`);
  await expect(transactions.transaction('Noodle Bar')).toContainText('-£4.00');
  await expect(transactions.category('Noodle Bar')).toHaveValue('Fun');

  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-2.50', name: 'Tea Room', pending: true });
  await api.call({ method: 'POST', path: '/pots/sync' });
  await app.reload();
  await expect(transactions.pending('Tea Room')).toContainText('-£2.50');
  await transactions.categorisePending('Tea Room', 'Fun');
  await expect(transactions.pendingCategory('Tea Room')).toHaveValue('Fun');
  await expect
    .poll(async () =>
      (await api.call<{ payee: string; categoryId: string }[]>({ method: 'GET', path: '/pending' })).find(
        (payment) => payment.payee === 'Tea Room',
      ),
    )
    .toMatchObject({ categoryId: ids['Fun'] });
  await api.call({ method: 'POST', path: '/pots/sync' });
  await app.reload();
  await app.shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
});

async function potBalance(name: string): Promise<number> {
  const { accounts } = await api.call<{ accounts: { pots: { name: string; balance: number }[] }[] }>({ method: 'GET', path: '/pots/all' });
  return accounts.flatMap((account) => account.pots).find((pot) => pot.name === name)!.balance;
}
