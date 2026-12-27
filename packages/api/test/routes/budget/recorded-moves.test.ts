import { INCOME_CATEGORY_ID, type BudgetMoveKind } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';
import { errorIn } from '#test/support/call-api.ts';

const DECEMBER = '2026-12';

interface Assigned {
  id: string;
  amount: number;
  month?: string;
}

const assign = ({ id, amount, month = DECEMBER }: Assigned) => testApp.call('PUT', `/budget/${month}/categories/${id}`, { amount });

const changesBy = async (how: BudgetMoveKind) => {
  const { entries } = await testApp.call.body('GET', '/history?show=budget');
  return entries.flatMap((entry) => (entry.kind === 'budget' && entry.how === how ? { month: entry.month, changes: entry.changes } : []));
};

const until = (to: string) => testApp.call('GET', `/reports/forecast?from=2026-12-14&to=${to}` as '/reports/forecast');

describe('what the history says of a reset', () => {
  it('is only the month’s own money', async () => {
    const { rent, power } = await seedBudget();
    await assign({ id: power.id, amount: 700, month: '2027-01' });
    await assign({ id: rent.id, amount: 500 });
    await testApp.call('POST', '/budget/2026-12/reset');
    expect(await changesBy('reset assigned')).toEqual([{ month: DECEMBER, changes: [{ name: 'Rent', amount: -500 }] }]);
  });

  it('is only the categories with something to take back', async () => {
    const { rent } = await seedBudget();
    await assign({ id: rent.id, amount: 500 });
    await testApp.call('POST', '/budget/2026-12/reset-available');
    expect(await changesBy('reset available')).toEqual([{ month: DECEMBER, changes: [{ name: 'Rent', amount: -500 }] }]);
    expect(await testApp.repository.assignments.listAssignments()).toEqual([]);
  });

  it('is each month’s own money when it resets a month and all those after it', async () => {
    const { rent, power } = await seedBudget();
    await assign({ id: rent.id, amount: 300, month: '2026-11' });
    await assign({ id: rent.id, amount: 500 });
    await assign({ id: power.id, amount: 700, month: '2027-01' });
    await assign({ id: rent.id, amount: 900, month: '2027-02' });
    expect(await testApp.call.status('POST', '/budget/2026-12/reset-onwards')).toBe(200);
    expect(await changesBy('reset available')).toEqual([{ month: DECEMBER, changes: [{ name: 'Rent', amount: -800 }] }]);
    const later = await changesBy('reset assigned');
    expect(later).toHaveLength(2);
    expect(later).toEqual(
      expect.arrayContaining([
        { month: '2027-01', changes: [{ name: 'Power', amount: -700 }] },
        { month: '2027-02', changes: [{ name: 'Rent', amount: -900 }] },
      ]),
    );
  });
});

describe('moving money', () => {
  it('can take all a category has, whichever one it is, but no more', async () => {
    const { rent, power, games } = await seedBudget();
    await assign({ id: rent.id, amount: 900 });
    await assign({ id: power.id, amount: 300 });
    const move = (amount: number) =>
      testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: power.id, toCategoryId: games.id, amount });
    expect(errorIn(await move(301))).toBe('Power only has £3.00 to move');
    expect(await move(300)).toHaveProperty('status', 200);
    expect(await changesBy('move')).toMatchObject([
      {
        changes: [
          { name: 'Power', amount: -300 },
          { name: 'Games', amount: 300 },
        ],
      },
    ]);
  });

  it('asks again only for money moved back into that category', async () => {
    const { rent, power, games } = await seedBudget();
    for (const { id } of [rent, power]) {
      await testApp.call('PUT', `/budget/2026-12/categories/${id}/target`, { amount: 1000 });
      await assign({ id, amount: 1000 });
      await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: id, toCategoryId: games.id, amount: 400 });
    }
    const givenUp = async () => {
      const saved = await testApp.repository.targets.listGivenUp();
      return Object.fromEntries(saved.map(({ categoryId, amount }) => [categoryId, amount]));
    };
    expect(await givenUp()).toEqual({ [rent.id]: 400, [power.id]: 400 });
    await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: INCOME_CATEGORY_ID, toCategoryId: rent.id, amount: 100 });
    expect(await givenUp()).toEqual({ [rent.id]: 300, [power.id]: 400 });
  });
});

describe('how far a forecast looks', () => {
  it('is five years at most, that month included', async () => {
    expect(await until('2031-12-31')).toHaveProperty('status', 200);
    expect(errorIn(await until('2032-01-01'))).toBe('A forecast looks at most 5 years ahead');
  });
});
