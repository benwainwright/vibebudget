import { describe, expect, it } from 'bun:test';
import { computeAutoBudget, computeBudget, INCOME_CATEGORY_ID, listLinesOf, type BudgetInput, type Month } from '#src/index.ts';
import { budget, schedule, target } from '#test/support/auto-budget.ts';

const DECEMBER = '2026-12';
const JANUARY = '2027-01';
const FEBRUARY = '2027-02';
const INCOME = 100_000;

const start = budget({
  targets: [target({ categoryId: 'groceries', amount: 30_000 }), target({ categoryId: 'phone', amount: 3000 })],
  assignments: [
    { month: DECEMBER, categoryId: 'groceries', amount: 30_000 },
    { month: JANUARY, categoryId: 'groceries', amount: 20_000 },
    { month: FEBRUARY, categoryId: 'phone', amount: 45_000 },
  ],
  transactions: [{ date: '2026-12-01', amount: INCOME, categoryId: INCOME_CATEGORY_ID }],
});

const resetAvailable = (input: BudgetInput, month: Month): BudgetInput => ({
  ...input,
  assignments: [
    ...input.assignments,
    ...listLinesOf(computeBudget({ input, month })).map(({ id, available }) => ({ month, categoryId: id, amount: -available })),
  ],
});

function autoBudgetAfterResetting(...months: Month[]) {
  let input = start;
  for (const month of months) {
    input = resetAvailable(input, month);
  }
  return computeAutoBudget({
    budget: input,
    schedules: [schedule('Salary', { amount: 300_000, anchorDate: '2026-12-28', isSalary: true, categoryId: INCOME_CATEGORY_ID })],
    paid: new Map(),
    today: '2026-12-15',
  });
}

describe('what auto budget says it assigned after "Reset available"', () => {
  it('is the money there is, when the earliest month is reset first', () => {
    expect(autoBudgetAfterResetting(DECEMBER, JANUARY, FEBRUARY)).toMatchObject({
      putBack: 0,
      available: INCOME,
      assigned: INCOME,
      left: 0,
    });
  });

  it('is the same when the latest month is reset first, which leaves later months below nothing', () => {
    expect(autoBudgetAfterResetting(FEBRUARY, JANUARY, DECEMBER)).toMatchObject({
      putBack: 30_000 + 50_000,
      available: INCOME,
      assigned: INCOME,
      left: 0,
    });
  });

  it('counts money taken only from a later month, as nothing there is below nothing', () => {
    expect(autoBudgetAfterResetting(FEBRUARY)).toMatchObject({ putBack: 0, available: INCOME, assigned: INCOME, left: 0 });
  });

  it('leaves out what was taken from a category that’s gone', () => {
    const gone = { month: JANUARY, categoryId: 'deleted', amount: -40_000 };
    const result = computeAutoBudget({
      budget: { ...start, assignments: [gone] },
      schedules: [],
      paid: new Map(),
      today: '2026-12-15',
    });
    expect(result).toMatchObject({ putBack: 0, available: INCOME });
  });
});
