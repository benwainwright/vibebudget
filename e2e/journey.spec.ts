import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api, TODAY } from './support.ts';

// One journey through the app, from an empty budget to a synced, fully
// assigned month. The steps build on each other, so they run in order.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

const ENABLE_BANKING = 'Mock Bank Current Account ••4321';
const GOCARDLESS = 'Mock Bank Current Account ••5678';
const MONZO = 'Monzo Current Account ••1234';

test.beforeAll(async ({ browser, playwright }) => {
  // Starts from an empty app, whichever files ran before.
  api = await Api.fresh(playwright);
  app = await App.open(browser);
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

/** Categorises a transaction in the "only uncategorised" list, which it then leaves. */
async function categorise(payee: string, category: string) {
  await app.transactions.categorise(payee, category);
  await expect(app.transactions.transaction(payee)).toHaveCount(0);
}

test('rejects a wrong password, then signs in', async () => {
  const { signIn, budget } = app;
  await budget.goto();
  await signIn.signIn('wrong');
  await expect(signIn.wrongPassword).toBeVisible();

  await signIn.signIn();
  await expect(budget.readyToAssign).toContainText('£0.00');
  await expect(budget.readyToAssign).toContainText('All money assigned');
});

test('sets up category groups and categories', async () => {
  const { budget, categories, shell } = app;
  await budget.addCategoriesLink.click();
  for (const [group, names] of [
    ['Bills', ['Rent', 'Subscriptions']],
    ['Everyday', ['Groceries']],
  ] as const) {
    await categories.addGroup(group);
    await expect(categories.group(group)).toBeVisible();
    for (const name of names) {
      await categories.addCategory(group, name);
      await expect(categories.name(name)).toHaveValue(name);
    }
  }

  await shell.go('Budget');
  for (const name of ['Rent', 'Subscriptions', 'Groceries']) await expect(budget.category(name)).toBeVisible();
  await budget.setTarget('Groceries', '300');
  await expect(budget.category('Groceries')).toContainText('Target £300.00');
  // A target carries on into later months.
  await budget.nextMonth();
  await expect(budget.category('Groceries')).toContainText('Target £300.00');
  await budget.previousMonth();
});

test('links a bank through Enable Banking and imports its transactions', async () => {
  const { accounts, shell } = app;
  await shell.go('Accounts');
  await accounts.linkBank('Mock Bank', 'Enable Banking');
  // The mock bank approves access straight away and redirects back to the app.
  await expect(app.page).toHaveURL(/\/bank\/callback\?.*code=/);
  await accounts.finishLinking();
  await expect(accounts.account(ENABLE_BANKING)).toContainText('£1,732.81');
  await expect(accounts.account(ENABLE_BANKING)).toContainText('Synced');
});

test('categorises imported transactions', async () => {
  const { budget, transactions } = app;
  await budget.goto();
  await expect(app.page.getByText('4 transactions this month need a category.')).toBeVisible();
  await budget.uncategorisedLink.click();

  await categorise('ACME Payroll', 'Ready to Assign');
  await categorise('Landlord Ltd', 'Rent');
  await categorise('Grocer & Co', 'Groceries');
  await categorise('STREAMING SUBSCRIPTION', 'Subscriptions');

  await expect(transactions.empty).toBeVisible();
  await expect(transactions.search).toHaveValue(/^category = none and month = \d{4}-\d{2}$/);
  await transactions.clearSearch();
  await expect(transactions.transactions).toHaveCount(5);
  await expect(transactions.category('Landlord Ltd')).toHaveValue('Rent');
});

test('assigns income to categories until every pound has a job', async () => {
  const { budget, shell } = app;
  await shell.go('Budget');
  // £500 opening balance plus £2,500 salary.
  await expect(budget.readyToAssign).toContainText('£3,000.00');

  await budget.assign('Rent', '1200');
  await budget.assign('Groceries', '300');
  await budget.assign('Subscriptions', '12.99');

  await expect(budget.readyToAssign).toContainText('£1,487.01');
  await expect(budget.available('Rent')).toHaveText('£0.00');
  await expect(budget.available('Groceries')).toHaveText('£245.80');
  await expect(budget.available('Subscriptions')).toHaveText('£0.00');

  // Assigning more than you have shows up straight away.
  await budget.assign('Rent', '2700');
  await expect(budget.readyToAssign).toContainText('-£12.99');
  await expect(budget.readyToAssign).toContainText('You have assigned more than you have');
  await budget.assign('Rent', '1200');
  await expect(budget.readyToAssign).toContainText('£1,487.01');
});

test('rolls leftover money into next month', async () => {
  const { budget } = app;
  await budget.nextMonth();
  await expect(budget.available('Groceries')).toHaveText('£245.80');
  await expect(budget.readyToAssign).toContainText('£1,487.01');
  await budget.previousMonth();
});

test('syncs new transactions from the bank', async () => {
  const { accounts, budget, shell } = app;
  await api.bankSends('enablebanking', '-20.00', 'Grocer & Co', null);
  await shell.go('Accounts');
  await accounts.sync();
  await expect(app.page.getByText('Imported 1 new transaction')).toBeVisible();
  await expect(accounts.account(ENABLE_BANKING)).toContainText('£1,712.81');

  // The new payment is categorised automatically from the last one to the same payee.
  await shell.go('Budget');
  await expect(budget.available('Groceries')).toHaveText('£225.80');
});

test('keeps cash on hand, adding and deleting transactions by hand', async () => {
  const { accounts, addTransaction, transactions, shell } = app;
  await shell.go('Accounts');
  const dialog = await accounts.addCash();
  await expect(dialog).toBeHidden();
  await expect(accounts.account('Cash')).toBeVisible();

  // Added from the account's transactions, on the page for adding one, which starts in that account.
  await shell.account('Cash').click();
  await transactions.add();
  await addTransaction.fill({ amount: '4.50', payee: 'Corner shop', category: 'Groceries' });
  await addTransaction.submit();
  // The bank never sends cash, so it counts at once.
  await expect(app.page.getByText('Added', { exact: true })).toBeVisible();
  await expect(shell.account('Cash')).toContainText('-£4.50');

  await shell.account('Cash').click();
  await expect(transactions.transaction('Corner shop')).toContainText('-£4.50');
  await transactions.delete('Corner shop');
  await expect(transactions.transaction('Corner shop')).toHaveCount(0);
});

test('also links a bank through GoCardless', async () => {
  const { accounts, shell } = app;
  await shell.go('Accounts');
  await accounts.linkBank('Mock Bank', 'GoCardless');
  await expect(app.page).toHaveURL(/\/bank\/callback\?ref=/);
  await accounts.finishLinking();
  await expect(accounts.account(GOCARDLESS)).toContainText('£1,732.81');
  await expect(accounts.account(ENABLE_BANKING)).toContainText('£1,712.81');
});

test('links Monzo, which asks for approval in the Monzo app', async () => {
  const { accounts } = app;
  // Monzo is the default provider when it's set up.
  await accounts.openLinkBank();
  await expect(accounts.through('Monzo')).toBeVisible();
  await accounts.chooseBank('Monzo');

  await expect(app.page).toHaveURL(/\/bank\/callback\?.*code=/);
  await accounts.continueInMonzo();
  await accounts.finishLinking();
  await expect(accounts.account(MONZO)).toContainText('£1,207.90');
  await expect(accounts.account(MONZO)).toContainText('Reconnect by');
});

test('reconnects Monzo after its 90-day approval runs out', async () => {
  const { accounts } = app;
  await api.expireAccess('monzo');
  await accounts.sync(MONZO);
  await expect(app.page.getByText(/re-approve access every 90 days/)).toBeVisible();
  await expect(accounts.account(MONZO)).toContainText('Reconnect needed');
  await expect(app.page.getByText(/Monzo stopped sharing data, so it isn’t syncing/)).toBeVisible();

  await accounts.reconnect(MONZO);
  await accounts.continueInMonzo();
  await accounts.finishLinking();
  await expect(accounts.account(MONZO)).toContainText('Reconnect by');
  await expect(accounts.account(MONZO)).toContainText('£1,207.90');
});

test('categorises new bank transactions with rules and recurring transactions', async () => {
  const { rules, scheduled, accounts, transactions, shell } = app;
  // A rule: anything roughly like "coffee shop" under £10 is Groceries.
  await shell.goToSetting('Rules');
  const rule = await rules.add();
  await rule.name.fill('Coffee');
  await rule.statement.fill('set category = Groceries where payee ~~ "cofee shop" and direction = out and amount <= 10');
  await rule.save();
  await expect(rules.rule('Coffee')).toContainText('payee ~~ "cofee shop" and direction = out and amount <= 10');

  // A recurring transaction: the gym, between £20 and £50 a month.
  await shell.goToSetting('Scheduled');
  const schedule = await scheduled.add();
  await schedule.name.fill('Gym');
  await schedule.date.fill(TODAY);
  await schedule.query.fill('payee ~~ gym and amount >= 20 and amount <= 50');
  await schedule.setCategory('Subscriptions');
  await schedule.save();
  await expect(scheduled.schedule('Gym')).toContainText('Not seen yet');

  await api.bankSends('enablebanking', '-4.20', 'Coffee Shop', null);
  await api.bankSends('enablebanking', '-35.00', 'PureGym Ltd', null);
  await shell.go('Accounts');
  await accounts.sync(ENABLE_BANKING);
  await expect(app.page.getByText('Imported 2 new transactions')).toBeVisible();

  await shell.goToSetting('Scheduled');
  await expect(scheduled.schedule('Gym')).toContainText('-£35.00');
  await scheduled.matches('Gym', '1 match');
  await expect(transactions.search).toHaveValue('schedule = Gym');
  await expect(transactions.category('PureGym Ltd')).toHaveValue('Subscriptions');
  await expect(transactions.transaction('PureGym Ltd')).toContainText('Gym');
  await transactions.clearSearch();
  await expect(transactions.category('Coffee Shop')).toHaveValue('Groceries');
});

test('splits a transaction and schedules another from the transaction list', async () => {
  const { transactions, scheduled, shell } = app;
  await transactions.split('Coffee Shop', [{ amount: '3.00' }, { amount: '1.20', category: 'Subscriptions' }]);
  await expect(transactions.category('Coffee Shop')).toHaveValue('Split: Groceries, Subscriptions');

  const form = await transactions.schedule('PureGym Ltd', 'PureGym');
  await expect(form.getByLabel('Amount', { exact: true })).toHaveValue('35.00');
  await form.getByRole('button', { name: 'Save scheduled transaction' }).click();
  await expect(form).toBeHidden();
  await shell.goToSetting('Scheduled');
  await expect(scheduled.schedule('PureGym')).toContainText('£35.00');
});

test('keeps a Monzo pot in step with a category group, once moving money is switched on', async () => {
  const { categories, potSettings, shell } = app;
  await shell.goToSetting('Categories');
  await categories.keepInPot('Everyday', 'Bills');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.pots).toContainText('Preview only');
  await expect(potSettings.potPlan).toContainText('Transfers the app would make');
  await expect(potSettings.potPlan).toContainText(/£[\d.,]+ into Bills/);

  // A switch only changes once its setting is saved in the cache, a moment after the click.
  await potSettings.moveMoneySwitch.click();
  await expect(potSettings.moveMoneySwitch).toBeChecked();
  await expect(potSettings.pots).toContainText('Moving money');
  // The switch counts as a change, so the pots are brought into line a moment later,
  // after the moves have been shown with a chance to stop them.
  await expect(app.page.getByText(/Moving money between pots in \d+ seconds/)).toBeVisible({ timeout: 20_000 });
  await expect(app.page.getByText('Moved money between 1 pot')).toBeVisible({ timeout: 25_000 });
  await expect(potSettings.potPlan).toContainText('Your pots match your budget.');
  await expect(potSettings.potHistory).toContainText('Done');
});

test('auto budget covers overspending first, which here takes Rent past its target', async () => {
  const { budget, shell } = app;
  await shell.go('Budget');
  await budget.setTarget('Rent', '1500');
  await expect(budget.category('Rent')).toContainText('Target £1,500.00');
  await budget.autoBudget();
  // £3,350 went on Rent this month against £1,200 assigned: covering the £2,150 over
  // takes it past its target, and £49.19 covers the rest of the month's overspending.
  // The PureGym payment scheduled earlier gets its £35 too when it falls before the
  // next pay day, which depends on today's date.
  await expect(app.page.getByText(/^Auto budget assigned £2,(199|234)\.19$/)).toBeVisible();
  await expect(budget.assigned('Rent')).toHaveValue('3350.00');
});

test('shows a summary on the home page', async () => {
  const { home, shell } = app;
  await shell.go('Home');
  await expect(home.heading).toBeVisible();
  await expect(home.accounts).toContainText('Mock Bank Current Account');
  await expect(home.forecast).toBeVisible();
  // Auto budget has just covered all the overspending, so there's no card for it.
  await expect(home.overspent).toBeHidden();
});

test('merges payees, with a rule that renames them from then on', async () => {
  const { payees, rules, shell } = app;
  await shell.goToSetting('Payees');
  await payees.merge(['Grocer & Co', 'Landlord Ltd'], 'Everything');
  await expect(app.page.getByText(/^Renamed \d+ transactions? to Everything and added a rule$/)).toBeVisible();
  await expect(payees.payee('Everything')).toContainText('A rule renames to this');
  await shell.goToSetting('Rules');
  await expect(rules.rule('Rename to Everything')).toContainText('set payee = Everything where payee in ["Grocer & Co", "Landlord Ltd"]');
});

test('signs out', async () => {
  await app.shell.signOut();
  await expect(app.signIn.signInButton).toBeVisible();
});

test('asks for the password again once a session has ended, then carries on from the same page', async () => {
  const { signIn, budget, page } = app;
  await budget.goto('2025-01');
  await signIn.signIn();
  await expect(app.shell.heading('January 2025')).toBeVisible();
  // As when it runs out: the token's still in the browser, but the app no longer takes it.
  await page.evaluate("localStorage.setItem('budget.token', 'run-out')");
  await app.reload();
  await expect(signIn.signInButton).toBeVisible();
  await signIn.signIn();
  await expect(app.shell.heading('January 2025')).toBeVisible();
  await expect(page).toHaveURL(/\/budget\/2025-01$/);
});
