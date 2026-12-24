import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// The transactions list: adding, editing, notes and tags, filtering and
// sorting, rules from a transaction, and pending card payments.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let current: string;
let savings: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 100)).id;
  savings = (await api.account('Savings', 0)).id;
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.transaction(current, 'Bakery', -3, { categoryId: ids.Groceries });
  await api.transaction(current, 'Cinema', -12, { categoryId: ids.Fun });
  app = await App.signedIn(browser, api);
  await app.transactions.goto(current);
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('adds money coming in on the page for adding one, straight to Ready to Assign', async () => {
  const { transactions, addTransaction } = app;
  await transactions.add();
  await addTransaction.paidIn();
  await addTransaction.fill({ amount: '50', payee: 'Gift', category: 'Ready to Assign' });
  await addTransaction.submit();
  await expect(app.page.getByText('Added', { exact: true })).toBeVisible();
  await transactions.goto(current);
  await expect(transactions.transaction('Gift')).toContainText('£50.00');
  await expect(transactions.category('Gift')).toHaveValue('Ready to Assign');
});

test('shows a running balance for one account', async () => {
  // £100 to start, less £3 and £12, plus £50.
  await expect(app.transactions.balances.first()).toHaveText('£135.00');
});

test('edits a transaction, with a note and tags', async () => {
  const { transactions } = app;
  await transactions.edit('Bakery', { payee: 'Village Bakery', amount: '4.20', note: 'Sourdough for the weekend', tags: ['treats'] });
  await expect(transactions.transaction('Village Bakery')).toContainText('-£4.20');
  await expect(transactions.note('Village Bakery')).toHaveText('Sourdough for the weekend');
  await expect(transactions.tag('Village Bakery', 'treats')).toBeVisible();
});

test('shows only the transactions with a tag', async () => {
  const { transactions } = app;
  await transactions.tag('Village Bakery', 'treats').click();
  await expect.poll(() => transactions.payees()).toEqual(['Village Bakery']);
  await expect(transactions.search).toHaveValue('tag = treats');
  await transactions.clearSearch();
  await expect.poll(() => transactions.payees()).toHaveLength(4);
});

test('ticks a transaction by pressing its row, but not by pressing its controls', async () => {
  const { transactions, page } = app;
  await transactions.pressRow('Cinema');
  await expect(transactions.ticked('Cinema')).toBeChecked();
  await app.page.screenshot({ path: 'test-results/row-ticked.png' });
  // The field is swapped for another as it's pressed.
  await transactions.category('Cinema').click();
  await page.keyboard.press('Escape');
  await expect(transactions.ticked('Cinema')).toBeChecked();
  await transactions.pressRow('Cinema');
  await expect(transactions.ticked('Cinema')).not.toBeChecked();
});

test('shows only a payee’s transactions by pressing its name, and opens the payee to tag it', async () => {
  const { transactions, payees } = app;
  await transactions.showPayee('Village Bakery');
  await expect.poll(() => transactions.payees()).toEqual(['Village Bakery']);
  await expect(transactions.search).toHaveValue('payee = "Village Bakery"');
  await app.page.screenshot({ path: 'test-results/payee-filter.png' });
  await transactions.openPayee('Village Bakery');
  await expect(app.page.getByLabel('Tags for Village Bakery')).toBeFocused();
  await payees.tag('Village Bakery', 'bread');
  await expect(payees.payee('Village Bakery')).toContainText('bread');
  await app.page.screenshot({ path: 'test-results/payee-opened.png' });
  await transactions.goto(current);
  await expect(transactions.transaction('Village Bakery')).toBeVisible();
  await app.page.screenshot({ path: 'test-results/payee-list.png' });
});

test('sorts by a column, both ways', async () => {
  const { transactions } = app;
  await transactions.sortBy('amount');
  await expect.poll(() => transactions.payees()).toEqual(['Cinema', 'Village Bakery', 'Gift', 'Starting balance']);
  await transactions.sortBy('amount');
  await expect.poll(() => transactions.payees()).toEqual(['Starting balance', 'Gift', 'Village Bakery', 'Cinema']);
  // The order is part of the search. No running balance unless in date order.
  await expect(transactions.search).toHaveValue('order by amount desc');
  await expect(transactions.balances).toHaveCount(0);
  await transactions.sortBy('date');
  await expect(transactions.search).toHaveValue('');
});

test('shows every account’s transactions, or one account’s', async () => {
  const { transactions, shell } = app;
  await api.transaction(savings, 'Interest', 1);
  await transactions.goto('all');
  await expect(transactions.transaction('Interest')).toBeVisible();
  await expect(shell.heading('All transactions')).toBeVisible();
  await shell.account('Current').click();
  await expect(transactions.transaction('Interest')).toHaveCount(0);
  await expect(shell.heading('Current')).toBeVisible();
});

test('moves money to another account by choosing it as the category', async () => {
  const { transactions } = app;
  await api.transaction(current, 'Cash machine', -20);
  await app.reload();
  await transactions.categorise('Cash machine', 'Transfer: Savings');
  await expect(transactions.category('Transfer')).toHaveValue('Transfer: Savings');
  await expect(app.shell.account('Savings')).toContainText('£21.00');
});

test('splits a transaction, then undoes the split', async () => {
  const { transactions, budget } = app;
  await transactions.split('Cinema', [{ amount: '7.00' }, { amount: '5.00', category: 'Groceries' }]);
  await expect(transactions.category('Cinema')).toHaveValue('Split: Fun, Groceries');
  await budget.goto();
  await expect(budget.available('Fun')).toHaveText('-£7.00');
  await expect(budget.available('Groceries')).toHaveText('-£9.20');

  await transactions.goto(current);
  await transactions.undoSplit('Cinema');
  await transactions.categorise('Cinema', 'Fun');
  await budget.goto();
  await expect(budget.available('Fun')).toHaveText('-£12.00');
  await expect(budget.available('Groceries')).toHaveText('-£4.20');
  await transactions.goto(current);
});

test('makes a rule from a transaction', async () => {
  const { dialog, statement } = await app.transactions.ruleFrom('Cinema');
  await expect(statement).toHaveValue(/^set category = \w+ where payee = Cinema$/);
  await dialog.getByRole('button', { name: 'Save rule' }).click();
  await expect(dialog).toBeHidden();
  await app.shell.goToSetting('Rules');
  await expect(app.rules.rules).toContainText(['Cinema']);
});

test('changes several transactions at once, then deletes them together', async () => {
  const { transactions } = app;
  await transactions.goto(current);
  await transactions.choose('Gift');
  await transactions.choose('Cinema');
  await expect(transactions.chosen).toContainText('2 transactions chosen');
  await transactions.editChosen({ category: 'Groceries', tags: ['weekend'] });
  await expect(transactions.chosen).toBeHidden();
  for (const payee of ['Gift', 'Cinema']) {
    await expect(transactions.category(payee)).toHaveValue('Groceries');
    await expect(transactions.tag(payee, 'weekend')).toBeVisible();
  }
  await expect(transactions.category('Village Bakery')).toHaveValue('Groceries');
  await expect(transactions.tag('Village Bakery', 'weekend')).toHaveCount(0);

  await transactions.choose('Gift');
  await transactions.choose('Cinema');
  await transactions.deleteChosen();
  await expect(transactions.transaction('Gift')).toHaveCount(0);
  await expect(transactions.transaction('Cinema')).toHaveCount(0);
  await expect(transactions.transaction('Village Bakery')).toBeVisible();
});

test('categorises a pending card payment, which keeps its category once it settles', async () => {
  const { transactions } = app;
  const [monzo] = (await api.linkBank('monzo')) as [string];
  await transactions.goto(monzo);
  await expect(transactions.pending('Coffee Cart')).toContainText('Pending');
  await transactions.categorisePending('Coffee Cart', 'Fun');
  await expect(transactions.pendingCategory('Coffee Cart')).toHaveValue('Fun');

  await api.settlePending('monzo');
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.pending('Coffee Cart')).toHaveCount(0);
  await expect(transactions.category('Coffee Cart')).toHaveValue('Fun');
});

test('settles a pending payment by hand, and the bank’s settling it later doesn’t add it twice', async () => {
  const { transactions } = app;
  const monzo = new URL(app.page.url()).searchParams.get('accountId') as string;
  await api.bankSendsPending('monzo', '-4.50', 'Deli');
  await api.sync(monzo);
  await app.reload();
  await transactions.categorisePending('Deli', 'Fun');
  await transactions.settle('Deli');
  await expect(transactions.pending('Deli')).toHaveCount(0);
  await expect(transactions.category('Deli')).toHaveValue('Fun');

  // Still pending at the bank, then settled there.
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Deli')).toHaveCount(1);
  await expect(transactions.pending('Deli')).toHaveCount(0);
  await api.settlePending('monzo');
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Deli')).toHaveCount(1);
  await expect(transactions.category('Deli')).toHaveValue('Fun');
});

test('shows a day’s transfers as one entry, opened by pressing its name, unless that’s turned off', async () => {
  const { transactions } = app;
  const cash = (await api.account('Cash', 0)).id;
  await api.transaction(cash, '', 20, { categoryId: 'transfer', transferAccountId: current });
  await api.transaction(cash, 'Market', -2);
  await api.transaction(cash, '', -5, { categoryId: 'transfer', transferAccountId: savings });
  await transactions.goto(cash);
  await expect(transactions.collapsedTransfers).toContainText('2 transfers');
  await expect(transactions.collapsedTransfers).toContainText('£15.00');
  await expect(transactions.transaction('Transfer')).toHaveCount(0);
  await transactions.collapsedTransfers.getByRole('button', { name: /^2 transfers on/ }).click();
  await expect(transactions.transaction('Transfer')).toHaveCount(2);

  await transactions.collapseTransfers.click();
  await expect(transactions.collapsedTransfers).toHaveCount(0);
  await app.reload();
  await expect(transactions.transaction('Transfer')).toHaveCount(2);
  await expect(transactions.collapsedTransfers).toHaveCount(0);
  await transactions.collapseTransfers.click();
  await expect(transactions.collapsedTransfers).toHaveCount(1);
});
