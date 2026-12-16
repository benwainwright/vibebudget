import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SIGN_IN_ATTEMPTS, SIGN_IN_WINDOW_MS } from '../src/app.ts';
import { createTestApp, NOW } from './helpers.ts';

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
const split = (transactionId: string, splits: Record<string, unknown>[]) => t.call('PUT', `/transactions/${transactionId}/splits`, { splits });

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
    expect(side).toMatchObject({ amount: 4000, payee: 'Cashback', categoryId: TRANSFER_CATEGORY_ID, transferAccountId: current });

    // The side follows the split's date.
    await t.call('PATCH', `/transactions/${shop.id}`, { date: '2026-12-11' });
    expect((await inAccount(cash))[0]).toMatchObject({ date: '2026-12-11' });

    // Splitting again replaces the side; a part with no payee uses the transaction's.
    await split(shop.id, [
      { categoryId: food.id, amount: -5000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -5000, transferAccountId: cash },
    ]);
    expect(await inAccount(cash)).toEqual([expect.objectContaining({ amount: 5000, payee: 'Supermarket' })]);

    // A part can't move money to the account it's already in, or to one that isn't there.
    const transferPart = (transfer: Record<string, unknown>) => split(shop.id, [{ categoryId: food.id, amount: -5000 }, { categoryId: TRANSFER_CATEGORY_ID, amount: -5000, ...transfer }]);
    expect((await transferPart({ transferAccountId: current })).status).toBe(400);
    expect((await transferPart({ transferAccountId: 'missing' })).status).toBe(404);
    expect((await transferPart({})).body.error.message).toContain('Choose the account');

    // Giving the transaction one category undoes the split and its transfer.
    await t.call('PATCH', `/transactions/${shop.id}`, { categoryId: food.id });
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
    await t.call('PATCH', `/transactions/${side.id}`, { categoryId: food.id });
    expect(await reload()).toMatchObject({ categoryId: null, splits: [] });
    // The side that was changed stays, with its new category.
    expect(await inAccount(cash)).toEqual([expect.objectContaining({ id: side.id, categoryId: food.id })]);
    await t.call('DELETE', `/transactions/${side.id}`);

    await split(shop.id, parts);
    const [again] = await inAccount(cash);
    expect((await t.call('DELETE', `/transactions/${again.id}`)).status).toBe(200);
    expect(await reload()).toMatchObject({ categoryId: null });

    // Making the split a whole transfer takes away the part's side first.
    await split(shop.id, parts);
    await t.call('PATCH', `/transactions/${shop.id}`, { transferAccountId: savings });
    expect(await inAccount(cash)).toEqual([]);
    expect(await inAccount(savings)).toEqual([expect.objectContaining({ amount: 10000 })]);
    await t.call('PATCH', `/transactions/${shop.id}`, { categoryId: null });

    // Deleting the split takes its sides with it.
    await split(shop.id, parts);
    expect(await inAccount(cash)).toHaveLength(1);
    await t.call('DELETE', `/transactions/${shop.id}`);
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
    await t.call('PATCH', `/transactions/${shop.id}`, { transferAccountId: savings });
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
    const conditions = [{ type: 'text', field: 'payee', operator: 'contains', value: 'cake' }];
    await t.call('POST', '/rules', { name: 'Cake', conditions, categoryId: treats.id });
    await t.call('POST', '/recurring', { name: 'Cake box', frequency: 'monthly', categoryId: treats.id, conditions, amount: -999, anchorDate: '2026-12-03' });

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
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === shop.id).splits.map((part: { categoryId: string }) => part.categoryId)).toEqual([food.id, food.id]);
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
    expect(await t.repository.importTransactions(current, imported)).toBe(2);
    const coffee = (await inAccount(current)).find((tx: { payee: string }) => tx.payee === 'Coffee');
    await t.call('DELETE', `/transactions/${coffee.id}`);
    expect(await t.repository.importTransactions(current, imported)).toBe(0);
    expect((await inAccount(current)).map((tx: { payee: string }) => tx.payee)).toEqual(['Lunch']);
    // Another account's transaction with the same bank id still comes in.
    expect(await t.repository.importTransactions(cash, imported)).toBe(2);
  });
});

describe('matching the bank balance', () => {
  it('adds an adjustment for the difference, and refuses when the bank gave no balance', async () => {
    expect((await t.call('POST', `/accounts/${cash}/reconcile`)).status).toBe(400);
    await spend(current, -2500);
    await t.repository.markSynced(current, NOW.toISOString(), 10000);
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
    const lunch = (await t.call('POST', '/transactions', { accountId: current, date: '2026-12-10', amount: -1200, payee: 'Cafe', note: 'With Sam', tags: ['Work', 'lunch'] })).body;
    expect(lunch).toMatchObject({ note: 'With Sam', tags: ['work', 'lunch'] });
    const train = await spend(current, -3000);
    expect(train).toMatchObject({ note: '', tags: [] });
    const patched = (await t.call('PATCH', `/transactions/${train.id}`, { note: 'Client visit', tags: ['#Work', 'travel', 'work'] })).body;
    expect(patched).toMatchObject({ note: 'Client visit', tags: ['work', 'travel'] });

    const tagged = async (tag: string) => (await t.call('GET', `/transactions?tag=${encodeURIComponent(tag)}`)).body.items.map((tx: { payee: string }) => tx.payee);
    expect(await tagged('WORK')).toEqual(['Supermarket', 'Cafe']);
    expect(await tagged('travel')).toEqual(['Supermarket']);
    expect(await tagged('nothing')).toEqual([]);
    expect((await t.call('GET', '/tags')).body).toEqual([
      { tag: 'lunch', count: 1 },
      { tag: 'travel', count: 1 },
      { tag: 'work', count: 2 },
    ]);
    expect((await t.call('PATCH', `/transactions/${train.id}`, { tags: [''] })).status).toBe(400);
  });
});
