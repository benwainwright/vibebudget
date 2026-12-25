import { queryOf } from '../test/query-of.ts';
import { describe, it, expect } from 'vitest';
import { testApp, fuzzy, seed } from '../test/automation-fixtures.ts';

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
