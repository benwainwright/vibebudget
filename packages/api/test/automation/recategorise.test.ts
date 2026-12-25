import { describe, expect, it } from 'vitest';
import { fuzzy, seed, testApp } from '#test/support/automation-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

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

const ruledAndChosen = async ({ spend, account, rent, snacks, groceries }: Awaited<ReturnType<typeof seed>>) => {
  const ruled = await spend('Londis', -400);
  const mine = await testApp.call.body('POST', '/transactions', {
    accountId: account.id,
    date: '2026-12-01',
    payee: 'Londis',
    amount: -500,
    categoryId: rent,
  });
  expect(mine.categoryByHand).toBe(true);
  const rule = await testApp.call.body('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: snacks });
  expect(await testApp.call.body('POST', '/rules/apply')).toMatchObject({ categorised: 1 });

  await testApp.call('POST', '/recurring', {
    name: 'Shop',
    frequency: 'weekly',
    anchorDate: '2026-12-01',
    categoryId: groceries,
    query: queryOf([fuzzy('londis')]),
  });
  return { ruled, mine, rule };
};

describe('categories you choose and categories rules give', () => {
  it('lets rules and schedules replace any category but one you chose, until you choose none', async () => {
    const seeded = await seed();
    const { groceries, rent } = seeded;
    const { ruled, mine, rule } = await ruledAndChosen(seeded);
    const get = async (id: string) => await testApp.call.body('GET', `/transactions/${id}/category-explanation`);
    expect(await get(ruled.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
    expect(await get(mine.id)).toMatchObject({ categoryId: rent, source: 'hand' });

    expect(await testApp.call.body('PATCH', `/transactions/${ruled.id}`, {})).toMatchObject({
      categoryId: groceries,
      categoryByHand: false,
    });

    await testApp.call('PATCH', `/transactions/${ruled.id}`, { categoryId: rent });
    await testApp.call('PATCH', `/rules/${rule.id}`, { categoryId: groceries });
    await testApp.call('POST', '/rules/apply');
    expect(await get(ruled.id)).toMatchObject({ categoryId: rent, source: 'hand' });
    await testApp.call('POST', '/transactions/bulk', { ids: [ruled.id, mine.id], categoryId: null });
    expect(await testApp.call.body('POST', '/rules/apply')).toMatchObject({ categorised: 2 });
    expect(await get(mine.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
  });

  it('gives a split transaction back to the schedule once it is put together', async () => {
    const seeded = await seed();
    const { groceries, snacks, rent } = seeded;
    const { mine } = await ruledAndChosen(seeded);
    const get = async (id: string) => await testApp.call.body('GET', `/transactions/${id}/category-explanation`);
    await testApp.call('PUT', `/transactions/${mine.id}/splits`, {
      splits: [
        { categoryId: rent, amount: -200 },
        { categoryId: snacks, amount: -300 },
      ],
    });
    expect(await testApp.call.body('GET', `/transactions/${mine.id}/category-explanation`)).toMatchObject({ source: 'split' });
    await testApp.call('PUT', `/transactions/${mine.id}/splits`, { splits: [] });
    await testApp.call('POST', '/rules/apply');
    expect(await get(mine.id)).toMatchObject({ categoryId: groceries, source: 'schedule' });
  });

  it('gives pending payments the rules’ category in place of another, but not one you chose', async () => {
    const { groceries, snacks, account } = await seed();
    await testApp.repository.pending.replacePending(account.id, [
      { importId: 'p1', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: groceries },
      { importId: 'p2', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: snacks },
      { importId: 'p3', date: '2026-12-15', amount: -300, payee: 'Londis', memo: '', categoryId: null },
    ]);
    await testApp.call('PUT', `/pending/${account.id}/p3`, { categoryId: groceries, transferAccountId: null });
    await testApp.call('POST', '/rules', { name: 'Londis', query: queryOf([fuzzy('londis')]), categoryId: snacks });
    expect(await testApp.call.body('POST', '/rules/apply')).toMatchObject({ categorised: 1 });
    const pending = await testApp.call.body('GET', '/pending');
    expect(Object.fromEntries(pending.map((payment) => [payment.importId, payment.categoryId]))).toEqual({
      p1: snacks,
      p2: snacks,
      p3: groceries,
    });
  });
});
