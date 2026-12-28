import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  const [monzo] = (await api.linkMonzo()) as [string];
  const app = await signedIn({ browser, api });
  await app.transactions.goto(monzo);
  return { app, api, monzo, ids };
});

test('shows a card payment as soon as Monzo says so, and once only when it settles', async () => {
  const { app, api, monzo } = prepared();
  const { transactions } = app;
  await expect(transactions.pending('Coffee Cart')).toBeVisible();
  const payment = await api.monzoPayment({ amount: '-6.40', name: 'Noodle Bar', options: { pending: true } });
  await app.reload();
  await expect(transactions.pending('Noodle Bar')).toContainText('-£6.40');
  await transactions.categorise('Noodle Bar', 'Fun');
  await expect(transactions.category('Noodle Bar')).toHaveText('Fun');

  await api.monzoSettles(payment);
  await api.monzoSettles(payment);
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Noodle Bar')).toHaveCount(1);
  await expect(transactions.category('Noodle Bar')).toHaveText('Fun');
  await expect(transactions.pending('Noodle Bar')).toHaveCount(0);
});

test('counts a pending payment against its category, whose overspending can be covered at once', async () => {
  const { app, api, ids } = prepared();
  const { categorise, cover, home, page } = app;
  await api.assign({ categoryId: ids['Groceries'] as string, amount: 20 });
  await api.monzoPayment({ amount: '-5.60', name: 'Snack Shack', options: { pending: true } });
  await home.goto();
  await app.reload();
  await expect(home.recentOne('Snack Shack').getByText('Pending')).toBeVisible();
  await home.recentOne('Snack Shack').getByRole('link', { name: 'Choose category for Snack Shack' }).click();
  await categorise.choice('Fun').click();
  await home.goto();
  await home.cover('Fun');
  await cover.takeFrom('Groceries');
  await expect(page.getByText(/^Moved £\d+\.\d\d from Groceries to Fun$/)).toBeVisible();
  await expect(home.recentOne('Snack Shack').getByText('Pending')).toBeVisible();
});

test('turns auto budgeting on', async () => {
  const { app, api, ids } = prepared();
  const { autoBudget, home, shell } = app;
  await api.target({ categoryId: ids['Groceries'] as string, amount: 150 });
  await home.goto();
  await shell.goToSetting('Auto budget');
  await autoBudget.byItselfSwitch.click();
  await expect(autoBudget.byItselfSwitch).toBeChecked();
  await expect.poll(isAutoBudgetOn).toBe(true);
});

test('says so above every page when income arrives, and explains what it did', async () => {
  const { app, api } = prepared();
  const { autoBudget, home, page } = app;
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

  await expect.poll(unseenRuns).toBe(0);
  await home.goto();
  await expect(home.heading).toBeVisible();
  await expect(autoBudget.ranNotice).toHaveCount(0);
  await app.reload();
  await expect(home.heading).toBeVisible();
  await expect(autoBudget.ranNotice).toHaveCount(0);
});

test('pays spending from the account back from its category’s pot, straight away', async () => {
  const { app, api, monzo, ids } = prepared();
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
  await expect(potSettings.moveMoneySwitch).toBeChecked();
  await expect(potSettings.potPlan).toHaveCount(0);
  const before = await holidayBalance();

  await api.monzoPayment({ amount: '-9.00', name: 'Noodle Bar' });
  await expect.poll(holidayBalance).toBe(before - 900);
  await app.reload();
  await expect(potSettings.moveMoneySwitch).toBeChecked();
  await expect(potSettings.potPlan).toHaveCount(0);
});

test('shows a card payment made from a pot in its ledger, and doesn’t put the money back', async () => {
  const { app, api, monzo, ids } = prepared();
  const { page, potSettings, transactions } = app;
  const before = await holidayBalance();
  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-4.00', name: 'Noodle Bar' });
  await api.call({ method: 'POST', path: '/pots/sync' });
  expect(await holidayBalance()).toBe(before - 400);
  await page.goto(`/pots/${monzo}/pot_mock_holiday`);
  await expect(transactions.transaction('Noodle Bar')).toContainText('-£4.00');
  await expect(transactions.category('Noodle Bar')).toHaveText('Fun');

  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-2.50', name: 'Tea Room', pending: true });
  await api.call({ method: 'POST', path: '/pots/sync' });
  await app.reload();
  await expect(transactions.pending('Tea Room')).toContainText('-£2.50');
  await transactions.categorise('Tea Room', 'Fun');
  await expect(transactions.category('Tea Room')).toHaveText('Fun');
  await expect
    .poll(async () => {
      const { items } = await api.call<{ items: { payee: string; categoryId: string }[] }>({ method: 'GET', path: '/transactions' });
      return items.find((payment) => payment.payee === 'Tea Room');
    })
    .toMatchObject({ categoryId: ids['Fun'], pending: true });
  await api.call({ method: 'POST', path: '/pots/sync' });
  await app.reload();
  await app.shell.goToSetting('Monzo pots');
  await expect(potSettings.moveMoneySwitch).toBeChecked();
  await expect(potSettings.potPlan).toHaveCount(0);
});

test('pairs a payment typed in for the current account with the bank’s when it was paid from a pot', async () => {
  const { app, api, monzo, ids } = prepared();
  const splits = [
    { categoryId: ids['Fun'], amount: pounds(-2) },
    { categoryId: ids['Fun'], amount: pounds(-1) },
  ];
  await api.call({
    method: 'POST',
    path: '/transactions/by-hand',
    data: { accountId: monzo, date: TODAY, amount: pounds(-3), payee: 'Corner Kiosk', categoryId: null, splits },
  });
  await app.home.goto();
  await expect(app.home.waitingFor('Corner Kiosk')).toBeVisible();
  await api.payFromPot({ potId: 'pot_mock_holiday', amount: '-3.00', name: 'Corner Kiosk' });
  await api.call({ method: 'POST', path: '/pots/sync' });
  await app.home.goto();
  await expect(app.home.recent).toBeVisible();
  await expect(app.home.waitingFor('Corner Kiosk')).toHaveCount(0);
  await app.page.goto(`/pots/${monzo}/pot_mock_holiday`);
  await expect(app.transactions.transaction('Corner Kiosk')).toHaveCount(1);
  await expect(app.transactions.transaction('Corner Kiosk')).toContainText('-£3.00');
  await expect(app.transactions.category('Corner Kiosk')).toContainText('Split');
});

async function isAutoBudgetOn(): Promise<boolean> {
  const { api } = prepared();
  const { settings } = await api.call<{ settings: { autoBudgetOnIncome: boolean } }>({ method: 'GET', path: '/pots' });
  return settings.autoBudgetOnIncome;
}

async function unseenRuns(): Promise<number> {
  const { api } = prepared();
  const { unseen } = await api.call<{ unseen: number }>({ method: 'GET', path: '/budget/auto/runs' });
  return unseen;
}

async function holidayBalance(): Promise<number> {
  const { api } = prepared();
  const { accounts } = await api.call<{ accounts: { pots: { name: string; balance: number }[] }[] }>({ method: 'GET', path: '/pots/all' });
  return accounts.flatMap((account) => account.pots).find((pot) => pot.name === 'Holiday')!.balance;
}

test('settles a pending payment from the home page, ready to edit, without waiting for the bank', async () => {
  const { app, api, monzo } = prepared();
  const { home, transactions } = app;
  await api.monzoPayment({ amount: '-3.20', name: 'Juice Bar', options: { pending: true } });
  await home.goto();
  await app.reload();
  await expect(home.recentOne('Juice Bar').getByText('Pending')).toBeVisible();
  await home.settleRecent('Juice Bar');
  await expect(home.recentOne('Juice Bar').getByText('Pending')).toHaveCount(0);
  await expect(home.recentOne('Juice Bar').getByRole('button', { name: /^Edit/ })).toBeEnabled();
  await transactions.goto(monzo);
  await expect(transactions.transaction('Juice Bar')).toContainText('-£3.20');
  await expect(transactions.pending('Juice Bar')).toHaveCount(0);
});
