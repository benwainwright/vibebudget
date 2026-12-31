import { beforeEach, describe, expect, it } from 'bun:test';
import { seeded, spend, testApp } from '#test/support/transfers-fixtures.ts';

const TAKEN = 6000;

const newCategory = async (name: string) => {
  const { id: groupId } = await testApp.call.body('POST', '/groups', { name });
  const { id } = await testApp.call.body('POST', '/categories', { groupId, name });
  return id;
};

const takeFrom = (withdrawalsFrom: string | null) => testApp.call('PATCH', `/accounts/${seeded.cash}`, { withdrawalsFrom });

const withdraw = (date: string) =>
  spend({ accountId: seeded.current, amount: -TAKEN, extra: { date, categoryId: null, transferAccountId: seeded.cash } });

const activityIn = async (month: string) => {
  const { groups } = await testApp.call.body('GET', `/budget/${month}`);
  return Object.fromEntries(
    groups.flatMap((group: { categories: { name: string; activity: number }[] }) =>
      group.categories.map(({ name, activity }) => [name, activity]),
    ),
  );
};

const cashAccount = async () => {
  const accounts = await testApp.call.body('GET', '/accounts');
  return accounts.find((account: { id: string }) => account.id === seeded.cash);
};

describe('withdrawals from a category', () => {
  let wallet = '';

  beforeEach(async () => {
    await spend({ accountId: seeded.current, amount: 100_000, extra: { categoryId: 'income' } });
    wallet = await newCategory('Wallet');
  });

  it('come out of it rather than Ready to Assign, leaving it overspent when it’s short', async () => {
    await testApp.call('PUT', `/budget/2026-12/categories/${wallet}`, { amount: 5000 });
    await withdraw('2026-12-10');
    expect(await testApp.call.body('GET', '/budget/2026-12')).toMatchObject({ readyToAssign: 89_000 });
    const { body } = await takeFrom(wallet);
    expect(body).toMatchObject({ withdrawalsFrom: wallet });
    const budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget).toMatchObject({ readyToAssign: 95_000, cashSetAside: TAKEN });
    expect(budget.groups[0]!.categories[0]).toMatchObject({ activity: -TAKEN, available: -1000 });
    expect(await testApp.call.body('GET', `/budget/2026-12/categories/${wallet}/activity`)).toMatchObject([{ amount: -TAKEN }]);
    await spend({ accountId: seeded.cash, amount: 2000, extra: { transferAccountId: seeded.current } });
    expect(await activityIn('2026-12')).toEqual({ Wallet: -TAKEN - 2000 });
  });

  it('include cash taken out as part of another payment', async () => {
    await takeFrom(wallet);
    const shop = await spend({ accountId: seeded.current, amount: -3000 });
    const splits = [
      { categoryId: 'income', amount: -1000 },
      { categoryId: 'transfer', transferAccountId: seeded.cash, amount: -2000 },
    ];
    await testApp.call('PUT', `/transactions/${shop.id}/splits`, { splits });
    expect(await activityIn('2026-12')).toEqual({ Wallet: -2000 });
    expect(await testApp.call.body('GET', `/budget/2026-12/categories/${wallet}/activity`)).toMatchObject([{ amount: -2000, split: true }]);
  });

  it('leave earlier months as they were when the category changes', async () => {
    const other = await newCategory('Other');
    await testApp.call('PUT', `/budget/2026-11/categories/${wallet}`, { amount: 1000 });
    await withdraw('2026-11-10');
    await withdraw('2026-12-10');
    await takeFrom(wallet);
    expect(await activityIn('2026-11')).toEqual({ Wallet: 0, Other: 0 });
    testApp.setNow(new Date('2027-01-05T12:00:00Z'));
    await withdraw('2027-01-04');
    await takeFrom(other);
    expect(await activityIn('2026-12')).toEqual({ Wallet: -TAKEN, Other: 0 });
    expect(await activityIn('2027-01')).toEqual({ Wallet: 0, Other: -TAKEN });
    await takeFrom(null);
    expect(await activityIn('2027-01')).toEqual({ Wallet: 0, Other: 0 });
    expect(await activityIn('2026-12')).toEqual({ Wallet: -TAKEN, Other: 0 });
  });

  it('follow the category’s money when it’s deleted', async () => {
    const other = await newCategory('Other');
    await withdraw('2026-12-10');
    await takeFrom(wallet);
    await testApp.call('DELETE', `/categories/${wallet}?moveTo=${other}`);
    expect(await activityIn('2026-12')).toEqual({ Other: -TAKEN });
    await testApp.call('DELETE', `/categories/${other}`);
    expect(await cashAccount()).toMatchObject({ withdrawalsFrom: null });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toMatchObject({ readyToAssign: 94_000 });
  });

  it('are only for cash accounts', async () => {
    const { status } = await testApp.call('PATCH', `/accounts/${seeded.current}`, { withdrawalsFrom: wallet });
    expect(status).toBe(400);
    await takeFrom(wallet);
    await testApp.call('PATCH', `/accounts/${seeded.cash}`, { name: 'Purse' });
    expect(await cashAccount()).toMatchObject({ name: 'Purse', withdrawalsFrom: wallet });
    await testApp.call('PATCH', `/accounts/${seeded.cash}`, { type: 'savings' });
    expect(await cashAccount()).toMatchObject({ withdrawalsFrom: null });
  });

  it('can be set as the account is added', async () => {
    const added = await testApp.call.body('POST', '/accounts', { name: 'Tin', type: 'cash', withdrawalsFrom: wallet });
    expect(added).toMatchObject({ withdrawalsFrom: wallet });
  });
});
