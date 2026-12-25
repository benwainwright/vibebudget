import { queryOf } from '../test/query-of.ts';
import { describe, it, expect } from 'vitest';
import { testApp, fuzzy, seed } from '../test/automation-fixtures.ts';

const mixedTransactions = async ({
  account,
  spend,
  groceries,
  snacks,
  rent,
}: {
  account: { id: string };
  spend: (
    payee: string,
    amount: number,
    date?: string,
  ) => Promise<{
    id: string;
    accountId: string;
    date: import('@budget/core').IsoDate;
    amount: import('@budget/core').Minor;
    payee: string;
    originalPayee?: string;
    memo: string;
    memoByHand: boolean;
    note: string;
    tags: string[];
    categoryId: string | null;
    categoryByHand: boolean;
    source: 'manual' | 'bank';
    recurringId: string | null;
    splits: { categoryId: string; amount: import('@budget/core').Minor; payee: string; transferAccountId: string | null }[];
    transferAccountId: string | null;
    balance?: import('@budget/core').Minor;
    awaitingBank?: boolean;
    pendingImportId?: string;
  }>;
  groceries: string;
  snacks: string;
  rent: string;
}) => {
  const categorised = async (payee: string, categoryId: string) =>
    await testApp.call.body('POST', '/transactions', { accountId: account.id, date: '2026-12-02', payee, amount: -1200, categoryId });
  const wrong = await spend('Bee Barbers', -1200);
  const old = await testApp.call.body('POST', '/rules', { name: 'Old', query: queryOf([fuzzy('bee barbers')]), categoryId: groceries });
  await testApp.call('POST', '/rules/apply');
  await testApp.call('DELETE', `/rules/${old.id}`);
  const mine = await categorised('Bee Barbers', groceries);
  const right = await categorised('Bee Barbers', snacks);
  const other = await categorised('Bee Network', groceries);
  const split = await spend('Bee Barbers', -3000);
  await testApp.call('PUT', `/transactions/${split.id}/splits`, {
    splits: [
      { categoryId: rent, amount: -1000 },
      { categoryId: groceries, amount: -2000 },
    ],
  });
  const savings = await testApp.call.body('POST', '/accounts', { name: 'Savings', type: 'savings' });
  const moved = await spend('Bee Barbers', -500);
  await testApp.call('PATCH', `/transactions/${moved.id}`, { transferAccountId: savings.id });
  return { wrong, right, mine, other, split, moved, savings };
};

const onlyTheWrongOneChanged = async ({
  wrong,
  snacks,
  right,
  mine,
  groceries,
  other,
  split,
  moved,
  savings,
}: {
  wrong: { id: string };
  snacks: string;
  right: { id: string };
  mine: { id: string };
  groceries: string;
  other: { id: string };
  split: { id: string };
  moved: { id: string };
  savings: { id: string };
}) => {
  const { items } = await testApp.call.body('GET', '/transactions');
  const byId = new Map(items.map((tx) => [tx.id, tx]));
  expect(byId.get(wrong.id)).toMatchObject({ categoryId: snacks });
  expect(byId.get(right.id)).toMatchObject({ categoryId: snacks });
  expect(byId.get(mine.id)).toMatchObject({ categoryId: groceries, categoryByHand: true });
  expect(byId.get(other.id)).toMatchObject({ categoryId: groceries });
  expect(byId.get(split.id)).toMatchObject({ categoryId: 'split' });
  expect(byId.get(moved.id)).toMatchObject({ transferAccountId: savings.id });
};

describe('rules', () => {
  it('changes the category of everything a rule matches, when asked, but not splits or transfers', async () => {
    const { groceries, snacks, rent, account, spend } = await seed();
    const { wrong, right, mine, other, split, moved, savings } = await mixedTransactions({ account, spend, groceries, snacks, rent });
    const rule = await testApp.call.body('POST', '/rules', {
      name: 'Barbers',
      query: queryOf([{ ...fuzzy('bee network'), not: true }, { ...fuzzy('bee barbers') }]),
      categoryId: snacks,
    });

    expect(await testApp.call.body('POST', `/rules/${rule.id}/recategorise`)).toEqual({ recategorised: 1 });
    await onlyTheWrongOneChanged({ wrong, snacks, right, mine, groceries, other, split, moved, savings });
    const rename = await testApp.call.body('POST', '/rules', { name: 'Name', query: queryOf([fuzzy('bee')]), payee: 'Bee' });
    expect(await testApp.call.body('POST', `/rules/${rename.id}/recategorise`)).toEqual({ recategorised: 0 });
    expect(await testApp.call.body('POST', '/rules/missing/recategorise')).toEqual({ recategorised: 0 });
  });

  it('drops rules for a deleted category', async () => {
    const { groceries } = await seed();
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: groceries });
    const series = await testApp.call.body('POST', '/recurring', {
      name: 'Shop',
      frequency: 'weekly',
      anchorDate: '2026-12-01',
      categoryId: groceries,
      query: queryOf([fuzzy('londis')]),
    });
    await testApp.call('DELETE', `/categories/${groceries}`);
    expect(await testApp.call.body('GET', '/rules')).toEqual([]);
    const recurring = await testApp.call.body('GET', '/recurring');
    expect(recurring[0]).toMatchObject({ id: series.id, categoryId: null });
  });
});
