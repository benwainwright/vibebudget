import { expect, test } from '@playwright/test';
import { openApp } from './open-app.ts';
import { prepare } from './prepare.ts';
import { Api, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const MONZO = 'Monzo Current Account ••1234';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const app = await openApp(await browser.newContext());
  return { app, api };
});

async function categorise(payee: string, category: string) {
  const { app } = prepared();
  await app.transactions.categorise(payee, category);
  await expect(app.transactions.transaction(payee)).toHaveCount(0);
}

test('rejects a wrong password, then signs in', async () => {
  const { app } = prepared();
  const { signIn, budget } = app;
  await budget.goto();
  await signIn.signIn('wrong');
  await expect(signIn.wrongPassword).toBeVisible();

  await signIn.signIn();
  await expect(budget.readyToAssign).toContainText('£0.00');
  await expect(budget.readyToAssign).toContainText('All money assigned');
});

test('sets up category groups and categories', async () => {
  const { app } = prepared();
  const { budget } = app;
  for (const [group, names] of [
    ['Bills', ['Rent', 'Subscriptions']],
    ['Everyday', ['Groceries']],
  ] as const) {
    await budget.addGroup(group);
    for (const name of names) {
      await budget.addCategory(group, name);
      await expect(budget.category(name)).toBeVisible();
    }
  }
  await budget.setTarget({ name: 'Groceries', amount: '300' });
  await expect(budget.targetTip('Groceries', 'Target £300.00')).toBeVisible();
  await budget.nextMonth();
  await expect(budget.targetTip('Groceries', 'Target £300.00')).toBeVisible();
  await budget.previousMonth();
});

test('links Monzo, which asks for approval in the Monzo app, and imports its transactions', async () => {
  const { app } = prepared();
  const { accounts, shell } = app;
  await shell.goToSetting('Accounts');
  await accounts.linkMonzo();
  await expect(app.page).toHaveURL(/\/bank\/callback\?.*code=/);
  await accounts.continueInMonzo();
  await accounts.finishLinking();
  await expect(accounts.account(MONZO)).toContainText('£1,204.40');
  await expect(accounts.account(MONZO)).toContainText('Synced');
});

test('categorises imported transactions', async () => {
  const { app } = prepared();
  const { budget, transactions } = app;
  await budget.goto();
  await expect(app.page.getByText('4 need a category')).toBeVisible();
  await budget.uncategorisedLink.click();

  await categorise('ACME Payroll', 'Ready to Assign');
  await categorise('Landlord Ltd', 'Rent');
  await categorise('Grocer & Co', 'Groceries');
  await categorise('Coffee Cart', 'Subscriptions');

  await expect(transactions.empty).toBeVisible();
  await expect(transactions.search).toHaveValue(/^category = none and month = \d{4}-\d{2}$/);
  await transactions.clearSearch();
  await expect(transactions.transactions).toHaveCount(6);
  await expect(transactions.category('Landlord Ltd')).toHaveText('Rent');
});

test('assigns income to categories until every pound has a job', async () => {
  const { app } = prepared();
  const { budget, shell } = app;
  await shell.go('Budget');
  await expect(budget.readyToAssign).toContainText('£2,300.00');

  await budget.assign('Rent', '950');
  await budget.assign('Groceries', '300');
  await budget.assign('Subscriptions', '12.99');

  await expect(budget.readyToAssign).toContainText('£1,037.01');
  await expect(budget.available('Rent')).toHaveText('£0.00');
  await expect(budget.available('Groceries')).toHaveText('£257.90');
  await expect(budget.available('Subscriptions')).toHaveText('£9.49');

  await budget.assign('Rent', '2000');
  await expect(budget.readyToAssign).toContainText('-£12.99');
  await expect(budget.readyToAssign).toContainText('Assigned too much');
  await budget.assign('Rent', '950');
  await expect(budget.readyToAssign).toContainText('£1,037.01');
});

test('rolls leftover money into next month', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.nextMonth();
  await expect(budget.available('Groceries')).toContainText('£257.90');
  await expect(budget.readyToAssign).toContainText('£1,037.01');
  await budget.previousMonth();
});

test('syncs new transactions from the bank', async () => {
  const { app, api } = prepared();
  const { accounts, budget, shell } = app;
  await api.bankSends({ amount: '-20.00', name: 'Grocer & Co', date: null });
  await shell.goToSetting('Accounts');
  await accounts.sync(MONZO);
  await expect(app.page.getByText('Imported 1 new transaction')).toBeVisible();
  await expect(accounts.account(MONZO)).toContainText('£1,184.40');

  await shell.go('Budget');
  await expect(budget.available('Groceries')).toHaveText('£237.90');
});

test('keeps cash on hand, adding and deleting transactions by hand', async () => {
  const { app } = prepared();
  const { accounts, newTransaction, transactions, shell } = app;
  await shell.goToSetting('Accounts');
  const dialog = await accounts.addCash();
  await expect(dialog).toBeHidden();
  await expect(accounts.account('Cash')).toBeVisible();

  await shell.account('Cash').click();
  await transactions.add();
  await newTransaction.fill({ amount: '4.50', payee: 'Corner shop', category: 'Groceries' });
  await newTransaction.submit();
  await expect(app.page.getByText('Added', { exact: true })).toBeVisible();
  await expect(shell.account('Cash')).toContainText('-£4.50');

  await shell.account('Cash').click();
  await expect(transactions.transaction('Corner shop')).toContainText('-£4.50');
  await transactions.delete('Corner shop');
  await expect(transactions.transaction('Corner shop')).toHaveCount(0);
});

test('reconnects Monzo after its 90-day approval runs out', async () => {
  const { app, api } = prepared();
  const { accounts, shell } = app;
  await shell.goToSetting('Accounts');
  await api.expireAccess();
  await accounts.sync(MONZO);
  await expect(app.page.getByText(/re-approve access every 90 days/)).toBeVisible();
  await expect(accounts.account(MONZO)).toContainText('Reconnect needed');
  await expect(app.page.getByText(/Monzo stopped sharing data, so it isn’t syncing/)).toBeVisible();

  await accounts.reconnect(MONZO);
  await accounts.continueInMonzo();
  await accounts.finishLinking();
  await expect(accounts.account(MONZO)).toContainText('Synced');
  await expect(accounts.account(MONZO)).toContainText('£1,184.40');
});

test('makes a rule and a recurring transaction for new bank transactions', async () => {
  const { app } = prepared();
  const { rules, scheduled, shell } = app;
  await shell.goToSetting('Rules');
  const rule = await rules.add();
  await rule.name.fill('Coffee');
  await rule.statement.fill('set category = Groceries where payee ~~ "cofee shop" and direction = out and amount <= 10');
  await rule.save();
  await expect(rules.rule('Coffee')).toContainText('payee ~~ "cofee shop" and direction = out and amount <= 10');

  await shell.goToSetting('Scheduled payments');
  const schedule = await scheduled.add();
  await schedule.name.fill('Gym');
  await schedule.date.fill(TODAY);
  await schedule.query.fill('payee ~~ gym and amount >= 20 and amount <= 50');
  await schedule.setCategory('Subscriptions');
  await schedule.save();
  await expect(scheduled.schedule('Gym')).toContainText('Not seen yet');
});

test('puts them in the right category as they arrive', async () => {
  const { app, api } = prepared();
  const { scheduled, accounts, transactions, shell } = app;
  await api.bankSends({ amount: '-4.20', name: 'Coffee Shop', date: null });
  await api.bankSends({ amount: '-35.00', name: 'PureGym Ltd', date: null });
  await shell.goToSetting('Accounts');
  await accounts.sync(MONZO);
  await expect(app.page.getByText('Imported 2 new transactions')).toBeVisible();

  await shell.goToSetting('Scheduled payments');
  await expect(scheduled.schedule('Gym')).toContainText('-£35.00');
  await scheduled.matches('Gym', '1 match');
  await expect(transactions.search).toHaveValue('schedule = Gym');
  await expect(transactions.category('PureGym Ltd')).toHaveText('Subscriptions');
  await expect(transactions.transaction('PureGym Ltd')).toContainText('Gym');
  await transactions.clearSearch();
  await expect(transactions.category('Coffee Shop')).toHaveText('Groceries');
});

test('splits a transaction and schedules another from the transaction list', async () => {
  const { app } = prepared();
  const { transactions, scheduled, shell } = app;
  await transactions.split('Coffee Shop', [{ amount: '1.20', category: 'Subscriptions' }, { amount: '3.00' }]);
  await expect(transactions.category('Coffee Shop')).toHaveText('Split: Subscriptions, Groceries');

  const form = await transactions.schedule('PureGym Ltd', 'PureGym');
  await expect(form.getByLabel('Amount', { exact: true })).toHaveValue('35.00');
  await form.getByRole('button', { name: 'Add' }).click();
  await expect(form).toBeHidden();
  await shell.goToSetting('Scheduled payments');
  await expect(scheduled.schedule('PureGym')).toContainText('£35.00');
});

test('keeps a Monzo pot in step with a category group, once moving money is switched on', async () => {
  const { app } = prepared();
  const { budget, potSettings, shell } = app;
  await shell.go('Budget');
  await budget.keepInPot('Everyday', 'Bills');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.pots).toContainText('Preview only');
  await expect(potSettings.potPlan).toContainText('Waiting to move money: Subscriptions is overspent.');
  await shell.go('Budget');
  await budget.assign('Subscriptions', '50');
  await shell.goToSetting('Monzo pots');
  await expect(potSettings.potPlan).toContainText('Transfers the app would make');
  await expect(potSettings.potPlan).toContainText(/£[\d.,]+ into Bills/);

  await potSettings.moveMoneySwitch.click();
  await expect(potSettings.moveMoneySwitch).toBeChecked();
  await expect(potSettings.pots).toContainText('Moving money');
  await expect(app.page.getByText(/Moving money between pots in \d+ seconds/)).toBeVisible({ timeout: 20_000 });
  await expect(app.page.getByText('Moved money between 1 pot')).toBeVisible({ timeout: 25_000 });
  await expect(potSettings.potPlan).toHaveCount(0);
});

test('auto budget covers overspending first, which here takes Rent past its target', async () => {
  const { app, api } = prepared();
  const { accounts, budget, shell } = app;
  await api.bankSends({ amount: '-600.00', name: 'Landlord Ltd' });
  await shell.goToSetting('Accounts');
  await accounts.sync(MONZO);
  await expect(app.page.getByText('Imported 2 new transactions')).toBeVisible();
  await shell.go('Budget');
  await budget.setTarget({ name: 'Rent', amount: '1500' });
  await expect(budget.targetTip('Rent', 'Target £1,500.00')).toBeVisible();
  await budget.autoBudget();
  await expect(app.page.getByText(/^Auto budget assigned £/)).toBeVisible();
  await expect(budget.assigned('Rent')).toHaveValue('1550.00');
});

test('shows a summary on the home page', async () => {
  const { app } = prepared();
  const { home, shell } = app;
  await shell.go('Home');
  await expect(home.heading).toBeVisible();
  await expect(home.accounts).toContainText('Monzo Current Account');
  await expect(home.forecast).toBeVisible();
  await expect(home.overspent).toBeHidden();
});

test('merges payees, with a rule that renames them from then on', async () => {
  const { app } = prepared();
  const { payees, rules, shell } = app;
  await shell.goToSetting('Payees');
  await payees.merge(['Grocer & Co', 'Landlord Ltd'], 'Everything');
  await expect(app.page.getByText(/^Renamed \d+ transactions? to Everything and added a rule$/)).toBeVisible();
  await expect(payees.payee('Everything')).toContainText('A rule renames to this');
  await shell.goToSetting('Rules');
  await expect(rules.rule('Rename to Everything')).toContainText('set payee = Everything where payee in ["Grocer & Co", "Landlord Ltd"]');
});

test('signs out', async () => {
  const { app } = prepared();
  await app.shell.signOut();
  await expect(app.signIn.signInButton).toBeVisible();
});

test('asks for the password again once a session has ended, then carries on from the same page', async () => {
  const { app } = prepared();
  const { signIn, budget, page } = app;
  await budget.goto('2025-01');
  await signIn.signIn();
  await expect(app.shell.heading('January 2025')).toBeVisible();
  await page.evaluate("localStorage.setItem('budget.token', 'run-out')");
  await app.reload();
  await expect(signIn.signInButton).toBeVisible();
  await signIn.signIn();
  await expect(app.shell.heading('January 2025')).toBeVisible();
  await expect(page).toHaveURL(/\/budget\/2025-01$/);
});
