import { describe, expect, it } from 'vitest';
import { queryOf } from '#test/support/query-of.ts';
import { category, seeded, testApp } from '#test/support/review-fixes-fixtures.ts';

describe('forecast report', () => {
  it('starts from the money in accounts on the budget and plays out the schedules', async () => {
    const add = (accountId: string, amount: number) =>
      testApp.call('POST', '/transactions', {
        accountId,
        date: '2026-12-01',
        amount,
        payee: 'Start',
      });
    await add(seeded.current, 100_000);
    await add(seeded.cash, 2000);
    await add(seeded.savings, 500_000);
    await testApp.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: null,
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'landlord' }]),
      amount: -80_000,
      anchorDate: '2026-12-20',
    });

    const result = await testApp.call.body('GET', '/reports/forecast');
    expect(result).toMatchObject({
      from: '2026-12-14',
      to: '2027-12-31',
      opening: 102_000,
      firstShortDay: '2027-01-20',
    });
    expect(result.events.slice(0, 2)).toEqual([
      expect.objectContaining({
        date: '2026-12-20',
        name: 'Rent',
        amount: -80_000,
        balance: 22_000,
      }),
      expect.objectContaining({
        date: '2027-01-20',
        name: 'Rent',
        amount: -80_000,
        balance: -58_000,
      }),
    ]);
    expect(result.months.slice(0, 2).map((month) => month.growth)).toEqual([22_000, -80_000]);
    expect(await testApp.call.body('GET', '/reports/forecast?months=0')).toHaveProperty(
      'to',
      '2026-12-31',
    );
    const food = await category('Food');
    await testApp.call('PUT', `/budget/2026-12/categories/${food.id}/target`, { amount: 500_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${food.id}`, { amount: 5000 });
    const target = async () => {
      const { events } = await testApp.call.body('GET', '/reports/forecast?months=0');
      return events.find((event) => event.kind === 'target');
    };
    expect(await target()).toMatchObject({
      date: '2026-12-31',
      name: 'Food',
      amount: -102_000,
      target: -500_000,
      funded: 102_000,
    });
    expect(await testApp.call.status('GET', '/reports/forecast?months=61')).toBe(400);
    const between = await testApp.call('GET', '/reports/forecast?from=2027-01-10&to=2027-02-10');
    expect(between.body).toMatchObject({ from: '2027-01-10', to: '2027-02-10' });
    for (const query of [
      'from=2027-01-10',
      'from=2027-02-10&to=2027-01-10',
      'from=2027-01-10&to=2032-01-01',
    ]) {
      expect(await testApp.call.status('GET', `/reports/forecast?${query}`)).toBe(400);
    }
  });
});
