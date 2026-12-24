import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// What happens the moment Monzo tells the app of a payment, without a sync:
// it shows straight away, income sets auto budget off, and spending from the
// wrong pot is paid back.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let monzo: string;
let ids: Record<string, string>;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  [monzo] = (await api.linkBank('monzo')) as [string];
  app = await App.signedIn(browser, api);
  await app.transactions.goto(monzo);
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('shows a card payment as soon as Monzo says so, and once only when it settles', async () => {
  const { transactions } = app;
  await expect(transactions.pending('Coffee Cart')).toBeVisible();
  const payment = await api.monzoPayment('-6.40', 'Noodle Bar', { pending: true });
  await app.reload();
  await expect(transactions.pending('Noodle Bar')).toContainText('-£6.40');
  await transactions.categorisePending('Noodle Bar', 'Fun');
  await expect(transactions.pendingCategory('Noodle Bar')).toHaveValue('Fun');

  await api.monzoSettles(payment);
  // Monzo can say the same thing twice, and the next sync lists it again.
  await api.monzoSettles(payment);
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Noodle Bar')).toHaveCount(1);
  await expect(transactions.category('Noodle Bar')).toHaveValue('Fun');
  await expect(transactions.pending('Noodle Bar')).toHaveCount(0);
});

test('auto budgets when income arrives, says so above every page, and explains what it did', async () => {
  const { autoBudget, home, page, potSettings } = app;
  await api.target(ids.Groceries as string, 150);
  await potSettings.goto();
  await potSettings.autoBudgetSwitch.click();
  await expect(potSettings.autoBudgetSwitch).toBeChecked();
  await expect
    .poll(async () => (await api.call<{ settings: { autoBudgetOnIncome: boolean } }>('GET', '/pots')).settings.autoBudgetOnIncome)
    .toBe(true);

  await api.schedule({
    name: 'Bonus',
    amount: 50000,
    anchorDate: new Date().toISOString().slice(0, 10),
    categoryId: 'income',
    query: 'payee = "Acme Bonus"',
  });
  await api.monzoPayment('500.00', 'Acme Bonus');
  await home.goto();
  await expect(autoBudget.ranNotice).toContainText('Acme Bonus paid in £500.00 as it arrived');
  await autoBudget.seeWhatItDid();
  await expect(page).toHaveURL(/\/history\?show=auto&run=/);
  await expect(autoBudget.step(/^Targets for/).first()).toContainText('Groceries');
  await expect(autoBudget.runs.first()).toContainText('Acme Bonus paid in £500.00 as it arrived');

  // Seen now, so the notice has gone for good.
  await expect.poll(async () => (await api.call<{ unseen: number }>('GET', '/budget/auto/runs')).unseen).toBe(0);
  await home.goto();
  await expect(home.heading).toBeVisible();
  await expect(autoBudget.ranNotice).toHaveCount(0);
  await app.reload();
  await expect(home.heading).toBeVisible();
  await expect(autoBudget.ranNotice).toHaveCount(0);
});

test('pays spending from the account back from its category’s pot, straight away', async () => {
  const { categories, potSettings, shell } = app;
  // Auto budget covered what Fun had spent; this is for what comes next.
  await api.assign(ids.Fun as string, 30);
  await shell.goToSetting('Categories');
  await categories.keepInPot('Everyday', 'Holiday');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('Holiday');
  await api.call('PATCH', '/pots/settings', { enabled: true });
  await api.call('POST', '/pots/sync');
  await api.sync(monzo);
  await app.reload();
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
  const before = await potBalance('Holiday');

  // The same payee as before, so it's Fun, which Holiday holds the money for.
  await api.monzoPayment('-9.00', 'Noodle Bar');
  await expect.poll(() => potBalance('Holiday')).toBe(before - 900);
  await app.reload();
  await expect(potSettings.potHistory).toContainText('£9.00 out of Holiday');
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
});

test('shows a card payment made from a pot in its ledger, and doesn’t put the money back', async () => {
  const { page, potSettings, transactions } = app;
  const before = await potBalance('Holiday');
  await api.payFromPot('pot_mock_holiday', '-4.00', 'Noodle Bar');
  await api.call('POST', '/pots/sync');
  expect(await potBalance('Holiday')).toBe(before - 400);
  await page.goto(`/pots/${monzo}/pot_mock_holiday`);
  await expect(transactions.transaction('Noodle Bar')).toContainText('-£4.00');
  await expect(transactions.category('Noodle Bar')).toHaveValue('Fun');

  // One that hasn't settled shows there too, with its category to choose.
  await api.payFromPot('pot_mock_holiday', '-2.50', 'Tea Room', true);
  await api.call('POST', '/pots/sync');
  await app.reload();
  await expect(transactions.pending('Tea Room')).toContainText('-£2.50');
  await transactions.categorisePending('Tea Room', 'Fun');
  await expect(transactions.pendingCategory('Tea Room')).toHaveValue('Fun');
  await expect
    .poll(async () => (await api.call<{ payee: string; categoryId: string }[]>('GET', '/pending')).find((p) => p.payee === 'Tea Room'))
    .toMatchObject({ categoryId: ids.Fun });
  // Now it's Fun's, which the pot holds the money for.
  await api.call('POST', '/pots/sync');
  await app.reload();
  await app.shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
});

/** What the app says is in a Monzo pot. */
async function potBalance(name: string): Promise<number> {
  const { accounts } = await api.call<{ accounts: { pots: { name: string; balance: number }[] }[] }>('GET', '/pots/all');
  return accounts.flatMap((account) => account.pots).find((pot) => pot.name === name)!.balance;
}
