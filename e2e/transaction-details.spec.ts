import { expect, test } from '@playwright/test';
import { requirePresent } from '@budget/core';
import { boxOf } from './pages/box.ts';
import { daysFromToday } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const MANY = 30;

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 500 });
  const { id: savings } = await api.account({ name: 'Savings' });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.transaction({ accountId: current, payee: 'Bakery', amount: -10, fields: { categoryId: ids['Groceries'], tags: ['treat'] } });
  await api.transaction({ accountId: current, payee: 'Cinema', amount: -12, fields: { categoryId: ids['Fun'] } });
  const app = await signedIn({ browser, api });
  await app.transactions.goto(current);
  return { app, api, current, savings, ids };
});

test('splits a transaction into three from its category, then changes its parts', async () => {
  const { transactions, page } = prepared().app;
  await transactions.categorise('Bakery', 'Split across categories…');
  const form = page.getByRole('form', { name: 'Split' });
  await form.getByRole('button', { name: 'Add part' }).click();
  await expect(form.getByTestId(/^part-\d/)).toHaveCount(3);
  await form.getByRole('button', { name: 'Delete part 3' }).click();
  await form.getByLabel('Payee 2').fill('Butcher');
  await transactions.pick({ within: form, label: 'Category 1', name: 'Groceries' });
  await transactions.pick({ within: form, label: 'Category 2', name: 'Fun' });
  await form.getByLabel('Amount 1').fill('6');
  await expect(form.getByLabel('Amount 2')).toHaveValue('4.00');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await expect(transactions.category('Bakery')).toHaveText('Split: Groceries, Fun (Butcher)');
});

test('explains a split, and opens it from the edit form', async () => {
  const { transactions, page } = prepared().app;
  const why = await transactions.whyCategory('Bakery');
  await expect(why).toContainText('You split it yourself, so scheduled payments and rules leave it alone.');
  await page.keyboard.press('Escape');
  await expect(why).toBeHidden();
  await transactions.menu('Bakery', 'Edit');
  const form = page.getByRole('form', { name: 'Edit transaction' });
  await form.getByText(/^Split: /).click();
  await expect(page.getByRole('form', { name: 'Split' })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('gives a split in the edit form as much room as the other fields', async () => {
  const { transactions, page } = prepared().app;
  const computer = page.viewportSize();
  await transactions.menu('Bakery', 'Edit');
  const form = page.getByRole('form', { name: 'Edit transaction' });
  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    const memo = await boxOf(form.getByLabel('Memo'));
    const split = await boxOf(form.getByRole('button', { name: /Split: / }));
    expect(split.height).toBeGreaterThanOrEqual(memo.height);
    expect(split.width).toBeCloseTo(memo.width, 0);
  }
  await page.setViewportSize(requirePresent(computer));
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
});

test('changes a transaction from money out to money in', async () => {
  const { transactions, page } = prepared().app;
  await transactions.menu('Cinema', 'Edit');
  const form = page.getByRole('form', { name: 'Edit transaction' });
  await form.getByRole('radiogroup', { name: 'Paid out or in' }).getByText('Paid in').click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await expect(transactions.transaction('Cinema')).toContainText('£12.00');
  await expect(transactions.transaction('Cinema')).not.toContainText('-£12.00');
});

test('explains categories from schedules, and says when there’s none', async () => {
  const { app, api, current, ids } = prepared();
  const { transactions, page } = app;
  await api.transaction({ accountId: current, payee: 'Gym', amount: -20, fields: { date: TODAY } });
  await api.transaction({ accountId: current, payee: 'Mystery', amount: -1 });
  await api.schedule({ name: 'Gym club', amount: -2000, anchorDate: TODAY, categoryId: ids['Fun'], query: 'payee = gym' });
  await api.schedule({ name: 'Gym again', amount: -2000, anchorDate: TODAY, categoryId: ids['Fun'], query: 'payee = gym' });
  await api.call({ method: 'POST', path: '/rules/apply' });
  await app.reload();
  const gym = await transactions.whyCategory('Gym');
  await expect(gym).toContainText('From the scheduled payment “Gym club”.');
  await expect(gym).toContainText('“Gym again” matches too, but comes later in the list');
  await page.keyboard.press('Escape');
  await expect(gym).toBeHidden();
  const mystery = await transactions.whyCategory('Mystery');
  await expect(mystery).toContainText('No scheduled payment or rule matches');
  await page.keyboard.press('Escape');
  await expect(mystery).toBeHidden();
});

test('explains a category whose schedule has since gone', async () => {
  const { app, api } = prepared();
  const { transactions, page } = app;
  const schedules = await api.call<{ id: string }[]>({ method: 'GET', path: '/recurring' });
  for (const { id } of schedules) {
    await api.call({ method: 'DELETE', path: `/recurring/${id}` });
  }
  await app.reload();
  const why = await transactions.whyCategory('Gym');
  await expect(why).toContainText('No scheduled payment or rule gives it this now.');
  await page.keyboard.press('Escape');
});

test('renames several at once and takes a tag off, leaving a transfer’s name alone', async () => {
  const { app, api, current, savings } = prepared();
  const { transactions, page } = app;
  await api.transaction({
    accountId: current,
    payee: '',
    amount: -5,
    fields: { categoryId: 'transfer', transferAccountId: savings },
  });
  await app.reload();
  await page.getByLabel('Choose all shown').check();
  await transactions.chosen.getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('form', { name: 'Edit transactions' });
  await form.getByLabel('Payee').fill('Everyone');
  await transactions.pick({ within: form, label: 'Take off tags', name: 'treat' });
  await form.getByText('Only what you fill in changes').click();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(transactions.notice(/; left \d+ as they were: /)).toBeVisible();
  await expect(transactions.transaction('Everyone').first()).toBeVisible();
  await expect(transactions.tag('Everyone', 'treat')).toHaveCount(0);
});

test('ticks all of a day’s transfers together', async () => {
  const { app, api, current, savings } = prepared();
  const { transactions, page } = app;
  await api.transaction({ accountId: current, payee: '', amount: -6, fields: { categoryId: 'transfer', transferAccountId: savings } });
  await app.reload();
  const day = page.getByRole('checkbox', { name: /^Choose 2 transfers on / });
  await day.check();
  await expect(transactions.chosen).toContainText('2');
  await transactions.collapsedTransfers.getByText('-£11.00').click();
  await expect(day).not.toBeChecked();
});

test('makes a rule that turns payments into transfers', async () => {
  const { app } = prepared();
  const { rules } = app;
  await rules.goto();
  const form = await rules.add();
  await form.name.fill('To savings');
  await form.statement.fill('set transfer = Savings where payee = mover');
  await form.save();
  await expect(rules.rule('To savings')).toContainText('set transfer = Savings where payee = mover');
});

test('draws more transactions as the list is scrolled', async () => {
  const { app, api, current } = prepared();
  const { transactions } = app;
  await Array.fromAsync(
    Array.from({ length: MANY }, (_item, index) => index),
    (index) =>
      api.transaction({ accountId: current, payee: `Shop ${String(index)}`, amount: -1, fields: { date: daysFromToday(-1 - index) } }),
  );
  await transactions.goto(current);
  await expect(transactions.transaction('Shop 0')).toBeVisible();
  await transactions.transactions.last().scrollIntoViewIfNeeded();
  await expect(transactions.transaction(`Shop ${String(MANY - 1)}`)).toBeAttached();
});

test('puts a transaction’s category back when it can’t be saved', async () => {
  const { app } = prepared();
  const { transactions, page } = app;
  await page.route('**/api/transactions/*', (route) => route.fulfill({ status: 500, json: { error: 'The server is having a rest' } }), {
    times: 1,
  });
  await transactions.categorise('Shop 0', 'Groceries');
  await expect(transactions.notice('The server is having a rest')).toBeVisible();
  await expect(transactions.category('Shop 0')).toHaveText('Choose category');
});

test('adds a transaction for another day, taking a part of a split off again', async () => {
  const { app } = prepared();
  const { transactions, newTransaction, home, page } = app;
  await home.goto();
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await newTransaction.fill({ amount: '9', payee: 'Late lunch', category: 'Fun' });
  await newTransaction.pickDate(page.getByLabel('Date', { exact: true }), `${MONTH}-01`);
  await newTransaction.split();
  await page.getByRole('button', { name: 'Delete part 1' }).click();
  await newTransaction.submit();
  await newTransaction.closed();
  await transactions.goto('all');
  await transactions.search.fill('late');
  await expect(transactions.transaction('Late lunch')).toContainText('1 ');
});

test('reorders rules with the arrow keys', async () => {
  const { app, api, ids } = prepared();
  const { rules, page } = app;
  await api.call({ method: 'POST', path: '/rules', data: { name: 'Second', query: 'payee = second', categoryId: ids['Fun'] } });
  await rules.goto();
  await rules.handle('Second').press('ArrowUp');
  await expect.poll(() => rules.ruleNames()).toEqual(['Second', 'To savings']);
  await rules.handle('Second').press('ArrowDown');
  await expect.poll(() => rules.ruleNames()).toEqual(['To savings', 'Second']);
  await page.reload();
  await expect.poll(() => rules.ruleNames()).toEqual(['To savings', 'Second']);
});
