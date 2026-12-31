import { describe, expect, it } from 'bun:test';
import { seeded, spend, testApp } from '#test/support/transfers-fixtures.ts';

const TODAY = '2026-12-14';

const newCategory = async () => {
  const { id: groupId } = await testApp.call.body('POST', '/groups', { name: 'Everyday' });
  const { id } = await testApp.call.body('POST', '/categories', { groupId, name: 'Groceries' });
  return id;
};

const december = () => testApp.call.body('GET', '/budget/2026-12');

describe('money in cash accounts', () => {
  it('is set aside when it’s taken out, and pays for what’s bought in cash', async () => {
    const groceries = await newCategory();
    await spend({ accountId: seeded.current, amount: 100_000, extra: { categoryId: 'income' } });
    await spend({ accountId: seeded.current, amount: -5000, extra: { transferAccountId: seeded.cash } });
    expect(await december()).toMatchObject({ readyToAssign: 95_000, cashSetAside: 5000 });

    await spend({ accountId: seeded.cash, amount: -1000, extra: { categoryId: groceries } });
    const shop = await spend({ accountId: seeded.cash, amount: -500 });
    const splits = [
      { categoryId: groceries, amount: -300 },
      { categoryId: 'income', amount: -200 },
    ];
    await testApp.call('PUT', `/transactions/${shop.id}/splits`, { splits });
    const budget = await december();
    expect(budget).toMatchObject({ readyToAssign: 95_000, cashSetAside: 3500 });
    expect(budget.groups[0]!.categories[0]).toMatchObject({ activity: 0, cashActivity: -1300, available: 0 });
    expect(await testApp.call.body('GET', `/budget/2026-12/categories/${groceries}/activity`)).toHaveLength(2);
  });

  it('keeps cash from before budgeting began set aside', async () => {
    const early = { date: '2024-12-01', categoryId: 'income' };
    await spend({ accountId: seeded.current, amount: 7000, extra: early });
    await spend({ accountId: seeded.cash, amount: 2000, extra: early });
    expect(await december()).toMatchObject({ readyToAssign: 7000, cashSetAside: 2000 });
  });

  it('isn’t on hand in the forecast, now or in the days before', async () => {
    await spend({ accountId: seeded.current, amount: 7000, extra: { categoryId: 'income' } });
    await spend({ accountId: seeded.cash, amount: 2000, extra: { categoryId: 'income' } });
    expect(await testApp.repository.accounts.listBudgetChangesSince('2026-12-01')).toEqual([{ date: '2026-12-10', amount: 7000 }]);
    const { cash, transactions } = await testApp.repository.budget.readBudgetInput(TODAY);
    expect({ cash, transactions }).toMatchObject({ cash: [{ amount: 2000 }], transactions: [{ amount: 7000 }] });
  });
});
