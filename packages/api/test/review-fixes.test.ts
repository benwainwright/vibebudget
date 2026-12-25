import {
  DASHBOARD_SECTIONS,
  INCOME_CATEGORY_ID as INCOME,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  conditionsToQuery,
  type Condition,
} from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from '../src/app.ts';
import { createTestApp, NOW } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
let current: string;
let cash: string;
let savings: string;

beforeEach(async () => {
  t = await createTestApp();
  const account = async (name: string, type: string, onBudget = true) =>
    (await t.call('POST', '/accounts', { name, type, onBudget, startingBalance: 0 })).body.id as string;
  current = await account('Current', 'current');
  cash = await account('Cash', 'cash');
  savings = await account('Savings', 'savings', false);
});
afterEach(async () => {
  await t.close();
});

const spend = async (accountId: string, amount: number, extra: Record<string, unknown> = {}) =>
  (await t.call('POST', '/transactions', { accountId, date: '2026-12-10', amount, payee: 'Supermarket', ...extra })).body;
const inAccount = async (accountId: string) => (await t.call('GET', `/transactions?accountId=${accountId}`)).body.items;
const split = (transactionId: string, splits: Record<string, unknown>[]) =>
  t.call('PUT', `/transactions/${transactionId}/splits`, { splits });

async function category(name: string) {
  const group = (await t.call('POST', '/groups', { name: `${name} group` })).body;
  return (await t.call('POST', '/categories', { groupId: group.id, name })).body as { id: string; groupId: string };
}

describe('split parts that are transfers', () => {
  it('puts the other side of a transfer part in the other account, and takes it away when the split changes', async () => {
    const food = await category('Food');
    const shop = await spend(current, -10000);
    const made = await split(shop.id, [
      { categoryId: food.id, amount: -6000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, payee: 'Cashback', transferAccountId: cash },
    ]);
    expect(made.status).toBe(200);
    expect(made.body.splits).toEqual([
      { categoryId: food.id, amount: -6000, payee: '', transferAccountId: null },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, payee: 'Cashback', transferAccountId: cash },
    ]);
    const [side] = await inAccount(cash);
    expect(side).toMatchObject({
      amount: 4000,
      payee: 'Transfer',
      originalPayee: 'Cashback',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: current,
    });

    // The side follows the split's date.
    await t.call('PATCH', `/transactions/${String(shop.id)}`, { date: '2026-12-11' });
    expect((await inAccount(cash))[0]).toMatchObject({ date: '2026-12-11' });

    // Splitting again replaces the side; a part with no payee uses the transaction's.
    await split(shop.id, [
      { categoryId: food.id, amount: -5000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -5000, transferAccountId: cash },
    ]);
    expect(await inAccount(cash)).toEqual([expect.objectContaining({ amount: 5000, payee: 'Transfer' })]);

    // A part can't move money to the account it's already in, or to one that isn't there.
    const transferPart = (transfer: Record<string, unknown>) =>
      split(shop.id, [
        { categoryId: food.id, amount: -5000 },
        { categoryId: TRANSFER_CATEGORY_ID, amount: -5000, ...transfer },
      ]);
    expect((await transferPart({ transferAccountId: current })).status).toBe(400);
    expect((await transferPart({ transferAccountId: 'missing' })).status).toBe(404);
    expect((await transferPart({})).body.error.message).toContain('Choose the account');

    // Giving the transaction one category undoes the split and its transfer.
    await t.call('PATCH', `/transactions/${String(shop.id)}`, { categoryId: food.id });
    expect(await inAccount(cash)).toEqual([]);
  });

  it('undoes the split when the other side is changed, deleted, or its account goes', async () => {
    const food = await category('Food');
    const parts = [
      { categoryId: food.id, amount: -6000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, transferAccountId: cash },
    ];
    const shop = await spend(current, -10000);
    const reload = async () => (await inAccount(current)).find((tx: { id: string }) => tx.id === shop.id);

    await split(shop.id, parts);
    const [side] = await inAccount(cash);
    await t.call('PATCH', `/transactions/${String(side.id)}`, { categoryId: food.id });
    expect(await reload()).toMatchObject({ categoryId: null, splits: [] });
    // The side that was changed stays, with its new category.
    expect(await inAccount(cash)).toEqual([expect.objectContaining({ id: side.id, categoryId: food.id })]);
    await t.call('DELETE', `/transactions/${String(side.id)}`);

    await split(shop.id, parts);
    const [again] = await inAccount(cash);
    expect((await t.call('DELETE', `/transactions/${String(again.id)}`)).status).toBe(200);
    expect(await reload()).toMatchObject({ categoryId: null });

    // Making the split a whole transfer takes away the part's side first.
    await split(shop.id, parts);
    await t.call('PATCH', `/transactions/${String(shop.id)}`, { transferAccountId: savings });
    expect(await inAccount(cash)).toEqual([]);
    expect(await inAccount(savings)).toEqual([expect.objectContaining({ amount: 10000 })]);
    await t.call('PATCH', `/transactions/${String(shop.id)}`, { categoryId: null });

    // Deleting the split takes its sides with it.
    await split(shop.id, parts);
    expect(await inAccount(cash)).toHaveLength(1);
    await t.call('DELETE', `/transactions/${String(shop.id)}`);
    expect(await inAccount(cash)).toEqual([]);

    // Deleting the account a part moves money to undoes the split.
    const other = await spend(current, -10000);
    await split(other.id, parts);
    await t.call('DELETE', `/accounts/${cash}`);
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === other.id)).toMatchObject({ categoryId: null, splits: [] });
  });

  it('splits a transaction that was a transfer, taking its other side away', async () => {
    const food = await category('Food');
    const shop = await spend(current, -10000);
    await t.call('PATCH', `/transactions/${String(shop.id)}`, { transferAccountId: savings });
    await split(shop.id, [
      { categoryId: food.id, amount: -6000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, transferAccountId: cash },
    ]);
    expect(await inAccount(savings)).toEqual([]);
    expect(await inAccount(cash)).toHaveLength(1);
    expect((await inAccount(current))[0]).toMatchObject({ categoryId: SPLIT_CATEGORY_ID, transferAccountId: null });
  });
});

describe('deleting categories', () => {
  it('moves a category’s money, transactions, rules and schedules to another when asked', async () => {
    const food = await category('Food');
    const treats = await category('Treats');
    await t.call('PUT', `/budget/2026-12/categories/${food.id}`, { amount: 5000 });
    await t.call('PUT', `/budget/2026-12/categories/${treats.id}`, { amount: 2000 });
    await t.call('PUT', `/budget/2026-11/categories/${treats.id}`, { amount: 1000 });
    await spend(current, -1500, { categoryId: treats.id });
    const shop = await spend(current, -1000);
    await split(shop.id, [
      { categoryId: food.id, amount: -400 },
      { categoryId: treats.id, amount: -600 },
    ]);
    const query = 'payee ~ cake';
    await t.call('POST', '/rules', { name: 'Cake', query, categoryId: treats.id });
    await t.call('POST', '/recurring', {
      name: 'Cake box',
      frequency: 'monthly',
      categoryId: treats.id,
      query,
      amount: -999,
      anchorDate: '2026-12-03',
    });

    expect((await t.call('DELETE', `/categories/${treats.id}?moveTo=${treats.id}`)).status).toBe(400);
    expect((await t.call('DELETE', `/categories/${treats.id}?moveTo=missing`)).status).toBe(404);
    expect((await t.call('DELETE', `/categories/missing?moveTo=${food.id}`)).status).toBe(404);
    expect((await t.call('DELETE', `/categories/${treats.id}?moveTo=${food.id}`)).status).toBe(200);

    const budget = (await t.call('GET', '/budget/2026-12')).body;
    const row = budget.groups.flatMap((group: { categories: unknown[] }) => group.categories).find((c: { id: string }) => c.id === food.id);
    expect(row).toMatchObject({ assigned: 7000, activity: -2500 });
    expect((await t.call('GET', '/budget/2026-11')).body.groups.flatMap((g: { categories: unknown[] }) => g.categories)).toContainEqual(
      expect.objectContaining({ id: food.id, assigned: 1000 }),
    );
    expect(
      (await inAccount(current))
        .find((tx: { id: string }) => tx.id === shop.id)
        .splits.map((part: { categoryId: string }) => part.categoryId),
    ).toEqual([food.id, food.id]);
    expect((await t.call('GET', '/rules')).body[0]).toMatchObject({ categoryId: food.id });
    expect((await t.call('GET', '/recurring')).body[0]).toMatchObject({ categoryId: food.id });
  });

  it('undoes splits that used a deleted category when the money isn’t moved', async () => {
    const food = await category('Food');
    const treats = await category('Treats');
    const shop = await spend(current, -1000);
    await split(shop.id, [
      { categoryId: food.id, amount: -400 },
      { categoryId: treats.id, amount: -600 },
    ]);
    await t.call('DELETE', `/categories/${treats.id}`);
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === shop.id)).toMatchObject({ categoryId: null, splits: [] });
  });

  it('moves a group’s money to a category outside it', async () => {
    const food = await category('Food');
    const treats = await category('Treats');
    await t.call('PUT', `/budget/2026-12/categories/${treats.id}`, { amount: 2000 });
    expect((await t.call('DELETE', `/groups/${treats.groupId}?moveTo=${treats.id}`)).status).toBe(400);
    expect((await t.call('DELETE', `/groups/${treats.groupId}?moveTo=${food.id}`)).status).toBe(200);
    const categories = (await t.call('GET', '/budget/2026-12')).body.groups.flatMap((g: { categories: unknown[] }) => g.categories);
    expect(categories).toEqual([expect.objectContaining({ id: food.id, assigned: 2000 })]);
  });
});

describe('deleted bank transactions', () => {
  it('stay deleted when the bank sends them again', async () => {
    const imported = [
      { importId: 'bank-1', date: '2026-12-10', amount: -500, payee: 'Coffee', memo: '' },
      { importId: 'bank-2', date: '2026-12-11', amount: -700, payee: 'Lunch', memo: '' },
    ];
    expect(await t.repository.imports.importTransactions(current, imported)).toBe(2);
    const coffee = (await inAccount(current)).find((tx: { payee: string }) => tx.payee === 'Coffee');
    await t.call('DELETE', `/transactions/${String(coffee.id)}`);
    expect(await t.repository.imports.importTransactions(current, imported)).toBe(0);
    expect((await inAccount(current)).map((tx: { payee: string }) => tx.payee)).toEqual(['Lunch']);
    // Another account's transaction with the same bank id still comes in.
    expect(await t.repository.imports.importTransactions(cash, imported)).toBe(2);
  });
});

describe('matching the bank balance', () => {
  it('adds an adjustment for the difference, and refuses when the bank gave no balance', async () => {
    expect((await t.call('POST', `/accounts/${cash}/reconcile`)).status).toBe(400);
    await spend(current, -2500);
    await t.repository.bankLinks.markSynced(current, NOW.toISOString(), 10000);
    const account = (await t.call('GET', '/accounts')).body.find((a: { id: string }) => a.id === current);
    expect(account).toMatchObject({ balance: -2500, bankBalance: 10000 });

    const matched = await t.call('POST', `/accounts/${current}/reconcile`);
    expect(matched.body).toMatchObject({ balance: 10000, bankBalance: 10000 });
    expect((await inAccount(current)).find((tx: { payee: string }) => tx.payee === 'Balance adjustment')).toMatchObject({
      amount: 12500,
      memo: 'To match the bank',
      date: '2026-12-14',
    });
    // Matching again when it already matches adds nothing.
    await t.call('POST', `/accounts/${current}/reconcile`);
    expect(await inAccount(current)).toHaveLength(2);
    expect((await t.call('POST', '/accounts/missing/reconcile')).status).toBe(404);
  });
});

describe('signing in', () => {
  const login = (password: string, address?: string) =>
    t.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(address ? { 'x-forwarded-for': `${address}, 10.0.0.1` } : {}) },
      body: JSON.stringify({ password }),
    });

  it('makes an address wait after too many wrong passwords', async () => {
    for (let attempt = 0; attempt < SIGN_IN_ATTEMPTS; attempt += 1) {
      expect((await login('wrong', '1.2.3.4')).status).toBe(401);
    }
    const blocked = await login('secret', '1.2.3.4');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'Too many wrong passwords. Try again in a few minutes.' });
    // Other addresses, and callers without one, aren't held up.
    expect((await login('secret', '5.6.7.8')).status).toBe(200);
    expect((await login('secret')).status).toBe(200);

    t.setNow(new Date(NOW.getTime() + SIGN_IN_WINDOW_MS + 1));
    expect((await login('secret', '1.2.3.4')).status).toBe(200);
  });
});

describe('notes and tags', () => {
  it('saves a note and tags, finds transactions by tag, and lists the tags in use', async () => {
    const lunch = (
      await t.call('POST', '/transactions', {
        accountId: current,
        date: '2026-12-10',
        amount: -1200,
        payee: 'Cafe',
        note: 'With Sam',
        tags: ['Work', 'lunch'],
      })
    ).body;
    expect(lunch).toMatchObject({ note: 'With Sam', tags: ['work', 'lunch'] });
    const train = await spend(current, -3000);
    expect(train).toMatchObject({ note: '', tags: [] });
    const patched = (
      await t.call('PATCH', `/transactions/${String(train.id)}`, { note: 'Client visit', tags: ['#Work', 'travel', 'work'] })
    ).body;
    expect(patched).toMatchObject({ note: 'Client visit', tags: ['work', 'travel'] });

    const tagged = async (tag: string) =>
      (await t.call('GET', `/transactions?tag=${encodeURIComponent(tag)}`)).body.items.map((tx: { payee: string }) => tx.payee);
    expect(await tagged('WORK')).toEqual(['Supermarket', 'Cafe']);
    expect(await tagged('travel')).toEqual(['Supermarket']);
    expect(await tagged('nothing')).toEqual([]);
    expect((await t.call('GET', '/tags')).body).toEqual([
      { tag: 'lunch', count: 1 },
      { tag: 'travel', count: 1 },
      { tag: 'work', count: 2 },
    ]);
    expect((await t.call('PATCH', `/transactions/${String(train.id)}`, { tags: [''] })).status).toBe(400);
  });
});

describe('sorting and running balances', () => {
  const add = (accountId: string, date: string, amount: number, payee: string, extra: Record<string, unknown> = {}) =>
    t.call('POST', '/transactions', { accountId, date, amount, payee, ...extra });
  const list = async (query: string) => (await t.call('GET', `/transactions?${query}`)).body;

  it('gives each transaction its account’s balance once it is counted', async () => {
    await add(current, '2026-12-01', 100000, 'Salary');
    await add(current, '2026-12-03', -2500, 'Cafe');
    await add(cash, '2026-12-02', 5000, 'Found');
    await add(current, '2026-12-02', -10000, 'Rent');
    const page = await list(`accountId=${current}`);
    expect(page.items.map((tx: { payee: string; balance: number }) => [tx.payee, tx.balance])).toEqual([
      ['Cafe', 87500],
      ['Rent', 90000],
      ['Salary', 100000],
    ]);
    // Filters don't change the balance: it's still the whole account's.
    expect((await list('tag=none')).items).toEqual([]);
    expect((await list(`accountId=${current}&month=2026-12&limit=1`)).items[0].balance).toBe(87500);
  });

  it('sorts by any column, both ways, a page at a time', async () => {
    const food = await category('Food');
    const bills = await category('Bills');
    await add(current, '2026-12-01', -500, 'banana', { categoryId: food.id });
    await add(cash, '2026-12-02', -9000, 'Apple', { categoryId: bills.id });
    await add(current, '2026-12-03', 2000, 'cherry');
    const payees = async (query: string) => (await list(query)).items.map((tx: { payee: string }) => tx.payee);
    expect(await payees('sort=date&order=asc')).toEqual(['banana', 'Apple', 'cherry']);
    expect(await payees('sort=date')).toEqual(['cherry', 'Apple', 'banana']);
    expect(await payees('sort=payee&order=asc')).toEqual(['Apple', 'banana', 'cherry']);
    expect(await payees('sort=payee&order=desc')).toEqual(['cherry', 'banana', 'Apple']);
    expect(await payees('sort=amount&order=asc')).toEqual(['Apple', 'banana', 'cherry']);
    // Without a category comes last either way.
    expect(await payees('sort=category&order=asc')).toEqual(['Apple', 'banana', 'cherry']);
    expect(await payees('sort=category&order=desc')).toEqual(['banana', 'Apple', 'cherry']);
    expect(await payees('sort=account&order=asc')).toEqual(['Apple', 'cherry', 'banana']);

    const first = await list('sort=payee&order=asc&limit=2');
    expect(first.items.map((tx: { payee: string }) => tx.payee)).toEqual(['Apple', 'banana']);
    const second = await list(`sort=payee&order=asc&limit=2&cursor=${String(first.nextCursor)}`);
    expect(second).toMatchObject({ items: [expect.objectContaining({ payee: 'cherry' })], nextCursor: null });

    // A page link only works in the order it was made for.
    const newest = await list('limit=1');
    expect((await t.call('GET', `/transactions?sort=payee&cursor=${String(newest.nextCursor)}`)).status).toBe(400);
    expect((await t.call('GET', `/transactions?cursor=${String(first.nextCursor)}`)).status).toBe(400);
    expect((await t.call('GET', '/transactions?sort=colour')).status).toBe(400);
  });
});

describe('spending report', () => {
  it('adds up spending by category and month, with income apart, leaving out transfers', async () => {
    const food = await category('Food');
    const fun = await category('Fun');
    const add = (accountId: string, date: string, amount: number, extra: Record<string, unknown> = {}) =>
      t.call('POST', '/transactions', { accountId, date, amount, payee: 'Shop', ...extra });
    await add(current, '2026-10-05', -3000, { categoryId: food.id });
    await add(current, '2026-10-20', 500, { categoryId: food.id }); // a refund
    await add(current, '2026-12-01', -1000, { categoryId: food.id });
    await add(current, '2026-12-31', -700); // no category yet
    await add(current, '2026-12-15', 9000); // money in without a category isn't spending
    await add(current, '2026-12-02', 200000, { categoryId: INCOME });
    await add(current, '2026-12-03', -5000, { transferAccountId: cash });
    await add(savings, '2026-12-04', -8000, { categoryId: fun.id }); // not on the budget
    await add(current, '2026-09-30', -100, { categoryId: food.id }); // before the report
    const shared = (await add(current, '2026-11-11', -6000)).body;
    await split(shared.id, [
      { categoryId: food.id, amount: -2000 },
      { categoryId: fun.id, amount: -4000 },
    ]);

    const report = (await t.call('GET', '/reports/spending?from=2026-10&to=2026-12')).body;
    expect(report.months).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(report.rows).toEqual(
      expect.arrayContaining([
        { categoryId: food.id, amounts: [2500, 2000, 1000], total: 5500 },
        { categoryId: fun.id, amounts: [0, 4000, 0], total: 4000 },
        { categoryId: null, amounts: [0, 0, 700], total: 700 },
      ]),
    );
    expect(report.rows).toHaveLength(3);
    expect(report.income).toEqual(
      expect.arrayContaining([
        { categoryId: INCOME, amounts: [0, 0, 200000], total: 200000 },
        { categoryId: null, amounts: [0, 0, 9000], total: 9000 },
      ]),
    );
    expect(report.income).toHaveLength(2);

    expect((await t.call('GET', '/reports/spending?from=2026-12&to=2026-10')).status).toBe(400);
    expect((await t.call('GET', '/reports/spending?from=2010-01&to=2026-12')).status).toBe(400);
    expect((await t.call('GET', '/reports/spending?from=2026-13&to=2026-12')).status).toBe(400);

    // Any two days, the months at each end only in part.
    const days = (await t.call('GET', '/reports/spending?from=2026-10-10&to=2026-12-01')).body;
    expect(days.months).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(days.rows).toEqual(expect.arrayContaining([{ categoryId: food.id, amounts: [-500, 2000, 1000], total: 2500 }]));
    expect(days.rows).toHaveLength(2);
    expect((await t.call('GET', '/reports/spending?from=2026-12-02&to=2026-12-01')).status).toBe(400);
  });

  it('lists the transactions behind its amounts, adding up to them', async () => {
    const food = await category('Food');
    const fun = await category('Fun');
    const add = async (date: string, amount: number, payee: string, extra: Record<string, unknown> = {}) =>
      (await t.call('POST', '/transactions', { accountId: current, date, amount, payee, ...extra })).body;
    await add('2026-12-05', -3000, 'Tesco', { categoryId: food.id, memo: 'Weekly shop' });
    await add('2026-12-06', 500, 'Tesco', { categoryId: food.id }); // a refund
    await add('2026-12-07', -900, 'Cinema', { categoryId: fun.id });
    await add('2026-12-07', -700, 'Corner shop'); // no category yet
    await add('2026-12-08', 9000, 'Someone'); // nor this, but money in
    await add('2026-12-10', -5000, 'Savings', { transferAccountId: cash });
    await add('2026-11-30', -100, 'Tesco', { categoryId: food.id }); // before the days asked for
    await add('2026-12-09', -100, 'Off budget', { categoryId: food.id, accountId: savings });
    const shared = await add('2026-12-11', -6000, 'Market');
    await split(shared.id, [
      { categoryId: food.id, amount: -2000 },
      { categoryId: fun.id, amount: -4000, payee: 'Toy stall' },
    ]);
    const paid = await add('2026-12-12', 100000, 'Employer');
    await split(paid.id, [
      { categoryId: INCOME, amount: 99000 },
      { categoryId: food.id, amount: 1000, payee: 'Canteen' },
    ]);
    // Money already in an account when it was added isn't income.
    await t.call('POST', '/accounts', { name: 'New', type: 'current', onBudget: true, startingBalance: 5000, startingDate: '2026-12-03' });

    const activity = async (kind: string, categories: string) =>
      (await t.call('GET', `/reports/spending/activity?from=2026-12&to=2026-12&kind=${kind}&categories=${categories}`)).body;
    const lines = async (kind: string, categories: string) =>
      (await activity(kind, categories)).map((line: { payee: string; amount: number }) => [line.payee, line.amount]);
    expect((await activity('spending', food.id)).at(-1)).toEqual({
      id: expect.any(String),
      transactionId: expect.any(String),
      date: '2026-12-05',
      payee: 'Tesco',
      memo: 'Weekly shop',
      categoryId: food.id,
      amount: 3000,
    });
    expect(await lines('spending', food.id)).toEqual([
      ['Canteen', -1000],
      ['Market', 2000],
      ['Tesco', -500],
      ['Tesco', 3000],
    ]);
    expect(await lines('spending', `${fun.id},none`)).toEqual([
      ['Toy stall', 4000],
      ['Cinema', 900],
      ['Corner shop', 700],
    ]);
    expect(await lines('income', `${INCOME},none`)).toEqual([
      ['Employer', 99000],
      ['Someone', 9000],
    ]);

    const report = (await t.call('GET', '/reports/spending?from=2026-12&to=2026-12')).body;
    for (const [kind, rows] of [
      ['spending', report.rows],
      ['income', report.income],
    ] as const) {
      expect(rows.length).toBeGreaterThan(1);
      for (const row of rows) {
        const items = await activity(kind, row.categoryId ?? 'none');
        expect(items.reduce((total: number, item: { amount: number }) => total + item.amount, 0)).toBe(row.total);
      }
    }

    // Two on one day for the same amount stay in one order.
    await add('2026-12-20', -300, 'Kiosk', { categoryId: fun.id });
    await add('2026-12-20', -300, 'Kiosk', { categoryId: fun.id });
    const kiosk = (await activity('spending', fun.id)).slice(0, 2).map((line: { id: string }) => line.id);
    expect(kiosk).toEqual([...kiosk].sort());

    expect((await t.call('GET', '/reports/spending/activity?from=2026-12&to=2026-12&kind=spending')).status).toBe(400);
    expect((await t.call('GET', '/reports/spending/activity?from=2026-12&to=2026-12&kind=other&categories=none')).status).toBe(400);
    expect((await t.call('GET', '/reports/spending/activity?from=2026-12&to=2026-11&kind=spending&categories=none')).status).toBe(400);
  });

  it('adds up spending by payee, the most first, a split’s parts going to their own payees', async () => {
    const food = await category('Food');
    const add = (date: string, amount: number, payee: string, extra: Record<string, unknown> = {}) =>
      t.call('POST', '/transactions', { accountId: current, date, amount, payee, ...extra });
    await add('2026-11-05', -3000, 'Tesco', { categoryId: food.id });
    await add('2026-12-05', -1000, 'Tesco', { categoryId: food.id });
    await add('2026-12-06', 500, 'Tesco', { categoryId: food.id }); // a refund
    await add('2026-12-07', -700, 'Corner shop'); // no category yet
    await add('2026-12-07', -2000, 'Bakery', { categoryId: food.id }); // as much as the market, so by name
    await add('2026-12-08', 9000, 'Someone'); // money in without a category isn't spending
    await add('2026-12-09', 200000, 'Employer', { categoryId: INCOME });
    await add('2026-12-10', -5000, 'Savings', { transferAccountId: cash });
    await add('2027-01-01', -100, 'Tesco', { categoryId: food.id }); // after the report
    const shared = (await add('2026-12-11', -6000, 'Market')).body;
    await split(shared.id, [
      { categoryId: food.id, amount: -2000 },
      { categoryId: food.id, amount: -4000, payee: 'Cheese stall' },
    ]);

    const report = (await t.call('GET', '/reports/payees?from=2026-11-01&to=2026-12-31')).body;
    expect(report.months).toEqual(['2026-11', '2026-12']);
    expect(report.rows).toEqual([
      { payee: 'Cheese stall', amounts: [0, 4000], total: 4000, count: 1 },
      { payee: 'Tesco', amounts: [3000, 500], total: 3500, count: 3 },
      { payee: 'Bakery', amounts: [0, 2000], total: 2000, count: 1 },
      { payee: 'Market', amounts: [0, 2000], total: 2000, count: 1 },
      { payee: 'Corner shop', amounts: [0, 700], total: 700, count: 1 },
    ]);
    expect((await t.call('GET', '/reports/payees?from=2026-12&to=2026-11')).status).toBe(400);
  });
});

describe('forecast report', () => {
  it('starts from the money in accounts on the budget and plays out the schedules', async () => {
    const add = (accountId: string, amount: number) =>
      t.call('POST', '/transactions', { accountId, date: '2026-12-01', amount, payee: 'Start' });
    await add(current, 100000);
    await add(cash, 2000);
    await add(savings, 500000); // not on the budget
    await t.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: null,
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'landlord' }]),
      amount: -80000,
      anchorDate: '2026-12-20',
    });

    const result = (await t.call('GET', '/reports/forecast')).body;
    expect(result).toMatchObject({ from: '2026-12-14', to: '2027-12-31', opening: 102000, firstShortDay: '2027-01-20' });
    expect(result.events.slice(0, 2)).toEqual([
      expect.objectContaining({ date: '2026-12-20', name: 'Rent', amount: -80000, balance: 22000 }),
      expect.objectContaining({ date: '2027-01-20', name: 'Rent', amount: -80000, balance: -58000 }),
    ]);
    // Nothing was on hand in November, so December builds a buffer up to its lowest, and January loses some.
    expect(result.months.slice(0, 2).map((month: { growth: number }) => month.growth)).toEqual([22000, -80000]);
    expect((await t.call('GET', '/reports/forecast?months=0')).body.to).toBe('2026-12-31');
    // A target spends what's funded for it, once Ready to Assign is shared out.
    const food = await category('Food');
    await t.call('PUT', `/budget/2026-12/categories/${food.id}/target`, { amount: 500000 });
    await t.call('PUT', `/budget/2026-12/categories/${food.id}`, { amount: 5000 });
    const target = async () =>
      (await t.call('GET', '/reports/forecast?months=0')).body.events.find((event: { kind: string }) => event.kind === 'target');
    expect(await target()).toMatchObject({ date: '2026-12-31', name: 'Food', amount: -102000, target: -500000, funded: 102000 });
    expect((await t.call('GET', '/reports/forecast?months=61')).status).toBe(400);
    // Or any days still to come, up to five years ahead.
    const between = await t.call('GET', '/reports/forecast?from=2027-01-10&to=2027-02-10');
    expect(between.body).toMatchObject({ from: '2027-01-10', to: '2027-02-10' });
    for (const query of ['from=2027-01-10', 'from=2027-02-10&to=2027-01-10', 'from=2027-01-10&to=2032-01-01']) {
      expect((await t.call('GET', `/reports/forecast?${query}`)).status).toBe(400);
    }
  });
});

describe('home page layout', () => {
  it('starts with every section, saves a new order, and adds sections it didn’t know about at the end', async () => {
    const first = (await t.call('GET', '/settings/dashboard')).body;
    expect(first).toEqual({ order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] });
    const saved = await t.call('PUT', '/settings/dashboard', { order: ['forecast', 'accounts'], hidden: ['bills'], categories: ['c1'] });
    expect(saved.body.order.slice(0, 3)).toEqual(['forecast', 'accounts', 'waiting']);
    expect(saved.body.order).toHaveLength(DASHBOARD_SECTIONS.length);
    expect(saved.body).toMatchObject({ hidden: ['bills'], categories: ['c1'] });
    // One saved before a section was taken away.
    await t.repository.settings.setSetting('dashboard', { order: ['gone', 'summary'], hidden: ['gone'], categories: [] });
    expect((await t.call('GET', '/settings/dashboard')).body).toMatchObject({ hidden: [] });
    expect((await t.call('GET', '/settings/dashboard')).body.order[0]).toBe('summary');
    expect((await t.call('PUT', '/settings/dashboard', { order: ['nope'], hidden: [], categories: [] })).status).toBe(400);
  });
});

describe('transfers that can’t be made', () => {
  it('leaves the transaction as it was', async () => {
    const food = await category('Food');
    const { id } = await spend(current, -5000);
    await split(id, [
      { categoryId: food.id, amount: -3000 },
      { categoryId: food.id, amount: -2000 },
    ]);
    const before = (await inAccount(current))[0];
    for (const transferAccountId of [current, 'missing']) {
      const change = { categoryId: TRANSFER_CATEGORY_ID, transferAccountId };
      expect((await t.call('PATCH', `/transactions/${String(id)}`, change)).status).toBeGreaterThanOrEqual(400);
      expect(await inAccount(current)).toEqual([before]);
    }
    // One of several chosen is in the account itself: it's skipped, and really is left alone.
    const other = await spend(savings, -700);
    const bulk = await t.call('POST', '/transactions/bulk', {
      ids: [id, other.id],
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: current,
    });
    expect(bulk.body).toMatchObject({ changed: 1, skipped: [{ id }] });
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === id)).toMatchObject({ categoryId: SPLIT_CATEGORY_ID });
  });

  it('doesn’t leave half of a new one behind', async () => {
    const made = await t.call('POST', '/transactions', {
      accountId: cash,
      date: '2026-12-10',
      amount: -500,
      payee: 'Oops',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: cash,
    });
    expect(made.status).toBe(400);
    expect(await inAccount(cash)).toEqual([]);
  });
});

describe('both sides of a transfer', () => {
  it('stay a pair when applying rules matches the other side to a category', async () => {
    const food = await category('Food');
    const rule = (query: string, extra: Record<string, unknown>) =>
      t.call('POST', '/rules', {
        name: query,
        enabled: true,
        query,
        categoryId: null,
        transferAccountId: null,
        payee: null,
        memo: null,
        ...extra,
      });
    const out = await spend(current, -4000, { payee: 'ATM', date: '2026-12-11' });
    const back = await spend(cash, 4000, { payee: 'Paid in' });
    await rule('payee = ATM', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    await rule('payee = "Paid in"', { categoryId: food.id });
    await t.call('POST', '/rules/apply');
    expect(await inAccount(current)).toEqual([expect.objectContaining({ id: out.id, transferAccountId: cash })]);
    expect(await inAccount(cash)).toEqual([
      expect.objectContaining({ id: back.id, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: current }),
    ]);
  });

  it('follow each other’s amount, whichever is changed', async () => {
    const { id } = await spend(current, -4000, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    const [side] = await inAccount(cash);
    await t.call('PATCH', `/transactions/${String(side.id)}`, { amount: 4500, date: '2026-12-12' });
    expect(await inAccount(current)).toEqual([expect.objectContaining({ id, amount: -4500, date: '2026-12-12' })]);
  });
});

describe('a category that goes from under a transaction', () => {
  it('leaves it to the rules again, though you chose the old one', async () => {
    const [old, food] = [await category('Old'), await category('Food')];
    const byHand = async (accountId: string, extra: Record<string, unknown>) => (await spend(accountId, -900, extra)).id as string;
    const deleted = await byHand(current, { categoryId: old.id });
    const lostAccount = await byHand(current, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: savings });
    const unsplit = await byHand(current, {});
    await split(unsplit, [
      { categoryId: old.id, amount: -400 },
      { categoryId: food.id, amount: -500 },
    ]);
    await t.call('DELETE', `/categories/${old.id}`);
    await t.call('DELETE', `/accounts/${savings}`);

    const rule = { name: 'Shop', enabled: true, query: 'payee = Supermarket', categoryId: food.id };
    const { id: ruleId } = (await t.call('POST', '/rules', rule)).body;
    await t.call('POST', '/rules/apply');
    const ids = [deleted, lostAccount, unsplit].sort();
    const inCategory = async (categoryId: string) =>
      (await inAccount(current))
        .filter((tx: { categoryId: string }) => tx.categoryId === categoryId)
        .map((tx: { id: string }) => tx.id)
        .sort();
    expect(await inCategory(food.id)).toEqual(ids);
    // The rule changes, and so do they: nobody chose the category they have.
    const fun = await category('Fun');
    await t.call('PATCH', `/rules/${String(ruleId)}`, { categoryId: fun.id });
    await t.call('POST', '/rules/apply');
    expect(await inCategory(fun.id)).toEqual(ids);
  });
});

describe('what still points at something deleted', () => {
  const waiting = (importId: string, categoryId: string | null, transferAccountId: string | null = null) => ({
    importId,
    date: '2026-12-13',
    amount: -500,
    payee: 'Card shop',
    memo: '',
    categoryId,
    transferAccountId,
  });
  const pending = async () =>
    Object.fromEntries((await t.repository.pending.listPending(current)).map((payment) => [payment.importId, payment]));

  it('moves a pending payment’s category with the rest, or leaves it to be chosen again', async () => {
    const [food, fun] = [await category('Food'), await category('Fun')];
    await t.repository.pending.replacePending(current, [waiting('chosen', null), waiting('other', null)]);
    await t.repository.pending.categorisePending(current, 'chosen', { categoryId: food.id, transferAccountId: null });

    await t.call('DELETE', `/categories/${food.id}?moveTo=${fun.id}`);
    expect((await pending()).chosen).toMatchObject({ categoryId: fun.id, chosen: true });

    await t.call('DELETE', `/categories/${fun.id}`);
    expect((await pending()).chosen).toMatchObject({ categoryId: null, chosen: false });
    // Settled now, its money is still on the budget, to categorise.
    await t.repository.imports.settlePending(current, 'chosen');
    expect((await inAccount(current))[0]).toMatchObject({ amount: -500, categoryId: null });
  });

  it('forgets that a pending payment was a transfer to an account that’s gone', async () => {
    await t.repository.pending.replacePending(current, [waiting('cashpoint', null), waiting('kept', null)]);
    await t.repository.pending.categorisePending(current, 'cashpoint', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    await t.repository.pending.categorisePending(current, 'kept', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: savings });
    await t.call('DELETE', `/accounts/${cash}`);
    expect(await pending()).toMatchObject({
      cashpoint: { categoryId: null, transferAccountId: null, chosen: false },
      kept: { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: savings, chosen: true },
    });
  });

  it('doesn’t carry over a choice left behind by something deleted before it was cleared up', async () => {
    const food = await category('Food');
    await t.repository.pending.replacePending(current, [waiting('kept', null), waiting('gone', null), waiting('nowhere', null)]);
    await t.repository.pending.categorisePending(current, 'kept', { categoryId: food.id, transferAccountId: null });
    await t.repository.pending.categorisePending(current, 'gone', { categoryId: food.id, transferAccountId: null });
    await t.database.db.execute(sql`update pending_transactions set category_id = 'deleted' where import_id = 'gone'`);
    await t.repository.pending.categorisePending(current, 'nowhere', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: null });
    expect([...(await t.repository.pending.pendingChoices(current)).keys()]).toEqual(['kept']);
  });
});

describe('a rule that makes transfers, applied to what has a category', () => {
  it('leaves alone what’s already in the account it moves money to', async () => {
    const food = await category('Food');
    const rule = (
      await t.call('POST', '/rules', {
        name: 'Cash',
        query: 'payee ~ "cashpoint"',
        categoryId: TRANSFER_CATEGORY_ID,
        transferAccountId: cash,
      })
    ).body;
    // Given their categories by a rule, so another may change them.
    await t.repository.imports.importNew(cash, [
      { importId: 'a', date: '2026-12-10', amount: 900, payee: 'Cashpoint', memo: '', categoryId: food.id },
    ]);
    await t.repository.imports.importNew(current, [
      { importId: 'b', date: '2026-12-01', amount: -2000, payee: 'Cashpoint', memo: '', categoryId: food.id },
    ]);
    const applied = await t.call('POST', `/rules/${String(rule.id)}/recategorise`);
    expect(applied).toMatchObject({ status: 200, body: { recategorised: 1 } });
    expect(await inAccount(cash)).toEqual([
      expect.objectContaining({ amount: 900, categoryId: food.id }),
      expect.objectContaining({ amount: 2000, transferAccountId: current }),
    ]);
  });
});

describe('a schedule’s next payment', () => {
  it('must come after the first, whichever of them changes', async () => {
    const { id } = (
      await t.call('POST', '/recurring', {
        name: 'Rent',
        frequency: 'monthly',
        query: 'payee ~ "rent"',
        anchorDate: '2026-12-01',
        nextDate: '2027-01-04',
      })
    ).body;
    const change = async (fields: Record<string, unknown>) => (await t.call('PATCH', `/recurring/${String(id)}`, fields)).status;
    expect(await change({ nextDate: '2026-12-01' })).toBe(400);
    expect(await change({ anchorDate: '2027-01-04' })).toBe(400);
    expect(await change({ anchorDate: '2027-01-03' })).toBe(200);
    expect(await change({ anchorDate: '2027-02-01', nextDate: '2027-03-03' })).toBe(200);
    expect(await change({ anchorDate: '2027-04-01', nextDate: null })).toBe(200);
    expect(await change({ nextDate: '2027-04-02' })).toBe(200);
    expect(await change({ name: 'Flat' })).toBe(200);
    expect((await t.call('PATCH', '/recurring/missing', { nextDate: '2026-12-01' })).status).toBe(404);
  });
});
