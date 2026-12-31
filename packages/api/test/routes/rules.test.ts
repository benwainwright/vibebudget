import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { between, fuzzy, seed, testApp } from '#test/support/automation-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

type Spend = Awaited<ReturnType<typeof seed>>['spend'];

const memoOf = async (id: string) => {
  const { items } = await testApp.call.body('GET', '/transactions');
  return items.find((tx) => tx.id === id) as {
    memo: string;
    memoByHand: boolean;
  };
};

const filmRule = async ({ spend, account, groceries }: { spend: Spend; account: { id: string }; groceries: string }) => {
  const plain = await spend('Odeon', -900);
  const typed = await testApp.call.body('POST', '/transactions', {
    accountId: account.id,
    date: '2026-12-01',
    payee: 'Odeon',
    amount: -800,
    memo: 'With Sam',
  });
  expect([plain.memoByHand, typed.memoByHand]).toEqual([false, true]);
  const rule = await testApp.call.body('POST', '/rules', {
    name: 'Film',
    query: 'payee ~ odeon',
    memo: 'Film night',
    categoryId: groceries,
  });
  expect(rule).toMatchObject({ memo: 'Film night', payee: null });
  expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 2, linked: 0, renamed: 0, memos: 1 });
  return { memoOf, plain, typed, rule };
};

const readNames = async () => {
  const rules = await testApp.call.body('GET', '/rules');
  return rules.map(({ name }) => name);
};

describe('rules', () => {
  it('creates, lists, edits, reorders and deletes rules', async () => {
    const { groceries, snacks } = await seed();
    const first = await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: groceries });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ name: 'Londis', enabled: true, sortOrder: 1, categoryId: groceries });
    const second = await testApp.call.body('POST', '/rules', { name: 'Small', query: queryOf([between(null, 500)]), categoryId: snacks });
    expect(second.sortOrder).toBe(2);

    const edited = await testApp.call('PATCH', `/rules/${first.body.id}`, { enabled: false, name: 'Londis shop' });
    expect(edited.body).toMatchObject({ enabled: false, name: 'Londis shop' });

    const reordered = await testApp.call.body('PUT', '/rules/order', { ids: [second.id] });
    expect(reordered.map((rule) => rule.name)).toEqual(['Small', 'Londis shop']);
    const rules = await testApp.call.body('GET', '/rules');
    expect(rules.map((rule) => rule.sortOrder)).toEqual([1, 2]);

    expect(await testApp.call.status('DELETE', `/rules/${second.id}`)).toBe(200);
    expect(await testApp.call.body('GET', '/rules')).toHaveLength(1);
  });

  it('adds a rule before another, or last when that one has gone', async () => {
    const { groceries } = await seed();
    const add = (name: string, extra: Record<string, unknown> = {}) =>
      testApp.call.body('POST', '/rules', { name, query: queryOf([fuzzy(name)]), categoryId: groceries, ...extra });
    await add('First');
    const second = await add('Second');
    expect(await add('Between', { before: second.id })).toMatchObject({ name: 'Between', sortOrder: 2 });
    expect(await readNames()).toEqual(['First', 'Between', 'Second']);
    await add('After', { before: 'gone' });
    await add('Last', { before: null });
    expect(await readNames()).toEqual(['First', 'Between', 'Second', 'After', 'Last']);
  });

  it('checks rule input', async () => {
    expect(await testApp.call.status('POST', '/rules', { name: 'x', query: queryOf([]), categoryId: INCOME_CATEGORY_ID })).toBe(400);
    const query = queryOf([fuzzy('a')]);
    expect(await testApp.call.status('POST', '/rules', { name: 'x', query, categoryId: 'missing' })).toBe(404);
    expect(await testApp.call.status('POST', '/rules', { name: 'x', query, categoryId: INCOME_CATEGORY_ID })).toBe(201);
    expect(await testApp.call.status('PATCH', '/rules/missing', { name: 'y' })).toBe(404);
    expect(await testApp.call.status('DELETE', '/rules/missing')).toBe(404);
    expect(await testApp.call.status('PUT', '/rules/order', { ids: ['missing'] })).toBe(404);
  });

  it('applies the first matching rule to uncategorised transactions, and previews matches', async () => {
    const { groceries, snacks, spend } = await seed();
    await testApp.call('POST', '/rules', {
      name: 'Small Londis',
      query: queryOf([fuzzy('londis'), between(null, 500)]),
      categoryId: snacks,
    });
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: groceries });
    const big = await spend('LONDIS 1234', -2599);
    const small = await spend('LONDS LDN', -350);
    const other = await spend('Tesco', -2000);
    const kept = await testApp.call.body('POST', '/transactions', {
      accountId: big.accountId,
      date: '2026-12-02',
      payee: 'Londis',
      amount: -100,
      categoryId: groceries,
    });

    const preview = await testApp.call('POST', '/rules/preview', { query: queryOf([fuzzy('londis')]) });
    expect(preview.body.count).toBe(3);
    expect(preview.body.examples[0]!.id).toBe(kept.id);
    expect(await testApp.call.body('POST', '/rules/preview', { query: 'category = groceries and amount < 2' })).toHaveProperty('count', 1);
    expect(await testApp.call.status('POST', '/rules/preview', { query: 'payee = (' })).toBe(400);

    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 2, linked: 0, renamed: 0, memos: 0 });
    const { items } = await testApp.call.body('GET', '/transactions');
    const byId = new Map(items.map((tx) => [tx.id, tx.categoryId]));
    expect(byId.get(big.id)).toBe(groceries);
    expect(byId.get(small.id)).toBe(snacks);
    expect(byId.get(other.id)).toBeNull();
    expect(byId.get(kept.id)).toBe(groceries);
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('renames and categorises with one rule, renaming ones that already have a category', async () => {
    const { groceries, snacks, account, spend } = await seed();
    const plain = await spend('Abm Catering LTD - Zen', -265);
    const kept = await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-01',
      payee: 'Abm Catering LTD - Zen',
      amount: -115,
      categoryId: groceries,
    });
    await testApp.call('POST', '/rules', {
      name: 'Eats',
      query: queryOf([fuzzy('Abm Catering LTD - Zen')]),
      categoryId: snacks,
      payee: 'Eats',
    });
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 1, linked: 0, renamed: 2, memos: 0 });
    const { items } = await testApp.call.body('GET', '/transactions');
    const byId = new Map(items.map((tx) => [tx.id, tx]));
    expect(byId.get(plain.id)).toMatchObject({ payee: 'Eats', categoryId: snacks });
    expect(byId.get(kept.id)).toMatchObject({ payee: 'Eats', categoryId: groceries });
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });
  });

  it('sets memos, apart from ones you typed yourself', async () => {
    const { groceries, account, spend } = await seed();
    const { memoOf, plain, typed } = await filmRule({ spend, account, groceries });
    expect(await memoOf(plain.id)).toMatchObject({ memo: 'Film night', memoByHand: false });
    expect(await memoOf(typed.id)).toMatchObject({ memo: 'With Sam', memoByHand: true });
    expect(await testApp.call.body('POST', '/rules/apply')).toEqual({ categorised: 0, linked: 0, renamed: 0, memos: 0 });

    await testApp.call('PATCH', `/transactions/${plain.id}`, { memo: 'Film night', note: 'x' });
    expect(await memoOf(plain.id)).toMatchObject({ memoByHand: false });
    await testApp.call('PATCH', `/transactions/${plain.id}`, { memo: 'Alone' });
    await testApp.call('PATCH', `/transactions/${typed.id}`, { memo: '' });
    expect(await testApp.call.body('POST', '/rules/apply')).toMatchObject({ memos: 1 });
    expect(await memoOf(plain.id)).toMatchObject({ memo: 'Alone', memoByHand: true });
    expect(await memoOf(typed.id)).toMatchObject({ memo: 'Film night', memoByHand: false });
  });

  it('keeps a rule’s memo when its category goes, and can clear it', async () => {
    const { groceries, account, spend } = await seed();
    const { memoOf, plain, typed, rule } = await filmRule({ spend, account, groceries });
    await testApp.call('PATCH', `/transactions/${plain.id}`, { memo: 'Alone' });
    await testApp.call('PATCH', `/transactions/${typed.id}`, { memo: '' });
    expect(await testApp.call.body('POST', '/rules/apply')).toMatchObject({ memos: 1 });
    await testApp.call('DELETE', `/categories/${groceries}`);
    expect(await testApp.call.body('GET', '/rules')).toEqual<unknown>([
      expect.objectContaining({ id: rule.id, memo: 'Film night', categoryId: null }),
    ]);
    expect(await testApp.call.status('PATCH', `/rules/${rule.id}`, { memo: null })).toBe(400);
    expect(await testApp.call.body('PATCH', `/rules/${rule.id}`, { memo: '' })).toMatchObject({ memo: '' });
    expect(await testApp.call.body('POST', '/rules/apply')).toMatchObject({ memos: 1 });
    expect(await memoOf(typed.id)).toMatchObject({ memo: '' });
  });
});
