import { describe, expect, it } from 'vitest';
import { seed, testApp } from '#test/support/splits-fixtures.ts';

describe('when budgeting starts', () => {
  it('folds history before the first budgeted month into what you started with', async () => {
    const { rent, account } = await seed();
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2024-12-01',
      amount: 5_000_000,
      payee: 'Savings',
      categoryId: 'income',
    });
    for (const month of ['2025-01', '2025-06', '2026-11', '2026-12']) {
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date: `${month}-03`,
        amount: -100_000,
        payee: 'Landlord',
        categoryId: rent.id,
      });
    }
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-10-03',
      amount: -2500,
      payee: 'Old shop',
    });

    let budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.readyToAssign).toBe(5_000_000 - 300_000 - 2500);
    expect(budget.overspentLastMonth).toBe(0);
    expect(budget.uncategorised).toBe(0);
    expect(budget.groups[0]!.categories[0]).toMatchObject({
      name: 'Rent',
      activity: -100_000,
      available: -100_000,
    });

    await testApp.call('PUT', `/budget/2027-01/categories/${rent.id}`, { amount: 1000 });
    expect(await testApp.repository.assignments.budgetStart('2026-12-14')).toBe('2026-12');
    await testApp.call('PUT', `/budget/2026-11/categories/${rent.id}`, { amount: 100_000 });
    expect(await testApp.repository.assignments.budgetStart('2026-12-14')).toBe('2026-11');
    budget = await testApp.call.body('GET', '/budget/2026-11');
    expect(budget.groups[0]!.categories[0]).toMatchObject({
      name: 'Rent',
      activity: -100_000,
      available: 0,
    });
  });
});
