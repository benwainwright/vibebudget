import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 100 });
  const { id: savings } = await api.account({ name: 'Savings', startingBalance: 0 });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.transaction({ accountId: current, payee: 'Bakery', amount: -3, fields: { categoryId: ids['Groceries'] } });
  await api.transaction({ accountId: current, payee: 'Cinema', amount: -12, fields: { categoryId: ids['Fun'] } });
  const app = await signedIn({ browser, api });
  await app.transactions.goto(current);
  return { app, api, current, savings };
});

test('adds money coming in on the page for adding one, straight to Ready to Assign', async () => {
  const { app, current } = prepared();
  const { transactions, newTransaction } = app;
  await transactions.add();
  await newTransaction.paidIn();
  await newTransaction.fill({ amount: '50', payee: 'Gift', category: 'Ready to Assign' });
  await newTransaction.submit();
  await expect(app.page.getByText('Added', { exact: true })).toBeVisible();
  await transactions.goto(current);
  await expect(transactions.transaction('Gift')).toContainText('£50.00');
  await expect(transactions.category('Gift')).toHaveText('Ready to Assign');
});

test('shows a running balance for one account', async () => {
  const { app } = prepared();
  await expect(app.transactions.balances.first()).toHaveText('£135.00');
});

test('edits a transaction, with a note and tags', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.edit('Bakery', { payee: 'Village Bakery', amount: '4.20', note: 'Sourdough for the weekend', tags: ['treats'] });
  await expect(transactions.transaction('Village Bakery')).toContainText('-£4.20');
  await expect(transactions.note('Village Bakery')).toHaveText('Sourdough for the weekend');
  await expect(transactions.tag('Village Bakery', 'treats')).toBeVisible();
});

test('shows only the transactions with a tag', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.tag('Village Bakery', 'treats').click();
  await expect.poll(() => transactions.payees()).toEqual(['Village Bakery']);
  await expect(transactions.search).toHaveValue('tag = treats');
  await transactions.clearSearch();
  await expect.poll(() => transactions.payees()).toHaveLength(4);
});

test('ticks a transaction by pressing its row, but not by pressing its controls', async () => {
  const { app } = prepared();
  const { transactions, page } = app;
  await transactions.pressRow('Cinema');
  await expect(transactions.ticked('Cinema')).toBeChecked();
  await app.page.screenshot({ path: 'test-results/row-ticked.png' });
  await transactions.category('Cinema').click();
  await page.keyboard.press('Escape');
  await expect(transactions.ticked('Cinema')).toBeChecked();
  await transactions.pressRow('Cinema');
  await expect(transactions.ticked('Cinema')).not.toBeChecked();
});

test('shows only a payee’s transactions by pressing its name, and opens the payee to tag it', async () => {
  const { app, current } = prepared();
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
  await expect(transactions.payeeTag('Village Bakery', 'bread')).toBeVisible();
  await app.page.screenshot({ path: 'test-results/payee-list.png' });
  await transactions.payeeTag('Village Bakery', 'bread').click();
  await expect(transactions.search).toHaveValue('payee.tag = bread');
  await expect.poll(() => transactions.payees()).toEqual(['Village Bakery']);
  await transactions.goto(current);
  await expect(transactions.search).toHaveValue('');
});

test('tags a payee without leaving the list', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.tagPayee('Cinema', 'fun');
  await expect(transactions.payeeTag('Cinema', 'fun')).toBeVisible();
});

test('sorts by a column, both ways', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.sortBy('amount');
  await expect.poll(() => transactions.payees()).toEqual(['Cinema', 'Village Bakery', 'Gift', 'Starting balance']);
  await transactions.sortBy('amount');
  await expect.poll(() => transactions.payees()).toEqual(['Starting balance', 'Gift', 'Village Bakery', 'Cinema']);
  await expect(transactions.search).toHaveValue('order by amount desc');
  await expect(transactions.balances).toHaveCount(0);
  await transactions.sortBy('date');
  await expect(transactions.search).toHaveValue('');
});

test('shows every account’s transactions, or one account’s', async () => {
  const { app, api, savings } = prepared();
  const { transactions, shell } = app;
  await api.transaction({ accountId: savings, payee: 'Interest', amount: 1 });
  await transactions.goto('all');
  await expect(transactions.transaction('Interest')).toBeVisible();
  await expect(shell.heading('All transactions')).toBeVisible();
  await shell.account('Current').click();
  await expect(transactions.transaction('Interest')).toHaveCount(0);
  await expect(shell.heading('Current')).toBeVisible();
});

test('moves money to another account by choosing it as the category', async () => {
  const { app, api, current } = prepared();
  const { transactions } = app;
  await api.transaction({ accountId: current, payee: 'Cash machine', amount: -20 });
  await app.reload();
  await transactions.categorise('Cash machine', 'Transfer: Savings');
  await expect(transactions.category('Transfer')).toHaveText('Transfer: Savings');
  await expect(app.shell.account('Savings')).toContainText('£21.00');
});

test('splits a transaction, then undoes the split', async () => {
  const { app, current } = prepared();
  const { transactions, budget } = app;
  await transactions.split('Cinema', [{ amount: '5.00', category: 'Groceries' }, { amount: '7.00' }]);
  await expect(transactions.category('Cinema')).toHaveText('Split: Groceries, Fun');
  await transactions.category('Cinema').click();
  await transactions.closePanel('Split Cinema');
  await transactions.settled();
  await expect(transactions.dialog('Split Cinema')).toHaveCount(0);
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
  const { app } = prepared();
  const { dialog, statement } = await app.transactions.ruleFrom('Cinema');
  await expect(statement).toHaveValue(/^set category = \w+ where payee = Cinema$/);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeHidden();
  await app.shell.goToSetting('Rules');
  await expect(app.rules.rules).toContainText(['Cinema']);
});

test('changes everything a search matches with set, once confirmed', async () => {
  const { app, current } = prepared();
  const { transactions } = app;
  await transactions.goto(current);
  const before = await transactions.category('Gift').textContent();
  await transactions.typeSearch('set category = Groceries and memo = "From the search" where payee in [Gift, Cinema]');
  await transactions.search.press('Enter');
  const question = transactions.dialog('Change 2 transactions?');
  await expect(question).toContainText('set the category to “Groceries” and set the memo to “From the search”');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  await expect(transactions.category('Gift')).toHaveText(before ?? '');

  await app.page.getByRole('button', { name: 'Review changes' }).click();
  await question.getByRole('switch', { name: 'Also add a rule, so future ones get this too' }).click();
  await question.getByRole('button', { name: 'Change', exact: true }).click();
  await expect(app.page.getByText('Changed 2 transactions')).toBeVisible();
  for (const payee of ['Gift', 'Cinema']) {
    await expect(transactions.category(payee)).toHaveText('Groceries');
  }
  await app.shell.goToSetting('Rules');
  await expect(app.rules.rules).toContainText(['Groceries: payee in [Gift, Cinema]']);
});

test('changes several transactions at once, then deletes them together', async () => {
  const { app, current } = prepared();
  const { transactions } = app;
  await transactions.goto(current);
  await transactions.choose('Gift');
  await transactions.choose('Cinema');
  await expect(transactions.chosen).toContainText('2 chosen');
  await transactions.editChosen({ category: 'Groceries', tags: ['weekend'] });
  await expect(transactions.chosen).toBeHidden();
  for (const payee of ['Gift', 'Cinema']) {
    await expect(transactions.category(payee)).toHaveText('Groceries');
    await expect(transactions.tag(payee, 'weekend')).toBeVisible();
  }
  await expect(transactions.category('Village Bakery')).toHaveText('Groceries');
  await expect(transactions.tag('Village Bakery', 'weekend')).toHaveCount(0);

  await transactions.choose('Gift');
  await transactions.choose('Cinema');
  await transactions.deleteChosen();
  await expect(transactions.transaction('Gift')).toHaveCount(0);
  await expect(transactions.transaction('Cinema')).toHaveCount(0);
  await expect(transactions.transaction('Village Bakery')).toBeVisible();
});

test('categorises a pending card payment, which keeps its category once it settles', async () => {
  const { app, api } = prepared();
  const { transactions } = app;
  const [monzo] = (await api.linkMonzo()) as [string];
  await transactions.goto(monzo);
  await expect(transactions.pending('Coffee Cart')).toContainText('Pending');
  await transactions.categorisePending('Coffee Cart', 'Fun');
  await expect(transactions.pendingCategory('Coffee Cart')).toHaveText('Fun');

  await api.settlePending();
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.pending('Coffee Cart')).toHaveCount(0);
  await expect(transactions.category('Coffee Cart')).toHaveText('Fun');
});

test('settles a pending payment by hand, and the bank’s settling it later doesn’t add it twice', async () => {
  const { app, api } = prepared();
  const { transactions } = app;
  const monzo = new URL(app.page.url()).searchParams.get('accountId') as string;
  await api.bankSendsPending('-4.50', 'Deli');
  await api.sync(monzo);
  await app.reload();
  await transactions.categorisePending('Deli', 'Fun');
  await transactions.settle('Deli');
  await expect(transactions.pending('Deli')).toHaveCount(0);
  await expect(transactions.category('Deli')).toHaveText('Fun');

  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Deli')).toHaveCount(1);
  await expect(transactions.pending('Deli')).toHaveCount(0);
  await api.settlePending();
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.transaction('Deli')).toHaveCount(1);
  await expect(transactions.category('Deli')).toHaveText('Fun');
});

test('shows a day’s transfers as one entry, opened by pressing its name, unless that’s turned off', async () => {
  const { app, api, current, savings } = prepared();
  const { transactions } = app;
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 0 });
  await api.transaction({ accountId: cash, payee: '', amount: 20, fields: { categoryId: 'transfer', transferAccountId: current } });
  await api.transaction({ accountId: cash, payee: 'Market', amount: -2 });
  await api.transaction({ accountId: cash, payee: '', amount: -5, fields: { categoryId: 'transfer', transferAccountId: savings } });
  await transactions.goto(cash);
  await expect(transactions.collapsedTransfers).toContainText('2 transfers');
  await expect(transactions.collapsedTransfers).toContainText('£15.00');
  await expect(transactions.transaction('Transfer')).toHaveCount(0);
  await transactions.collapsedTransfers.getByRole('button', { name: /^2 transfers on/ }).click();
  await expect(transactions.transaction('Transfer')).toHaveCount(2);

  await transactions.openOptions();
  await transactions.collapseTransfers.click();
  await expect(transactions.collapsedTransfers).toHaveCount(0);
  await app.reload();
  await expect(transactions.transaction('Transfer')).toHaveCount(2);
  await expect(transactions.collapsedTransfers).toHaveCount(0);
  await transactions.openOptions();
  await transactions.collapseTransfers.click();
  await expect(transactions.collapsedTransfers).toHaveCount(1);
});
