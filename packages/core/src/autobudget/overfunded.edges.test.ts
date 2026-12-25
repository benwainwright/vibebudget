import { describe, expect, it } from 'vitest';
import { INCOME_CATEGORY_ID, autoBudget, type BudgetInput, type CategoryTarget, type RecurringTransaction } from '../index.ts';
import { budget, income, schedule, today } from '../test/fixtures.ts';

const takenFromBills = (schedules: RecurringTransaction[], fields: Partial<BudgetInput> = {}) => {
  const input = budget({
    assignments: [{ month: '2026-12', categoryId: 'bills', amount: 100_000 }],
    transactions: [income(100_000)],
    ...fields,
  });
  const step = autoBudget({ budget: input, schedules, paid: new Map(), today }).steps.find(
    ({ reason, categoryId }) => reason.kind === 'overfunded' && categoryId === 'bills',
  );
  return step && step.amount;
};

const bill = (fields: Partial<RecurringTransaction>) => schedule('Bill', { categoryId: 'bills', amount: -10_000, ...fields });

const target = (categoryId: string) => ({ targets: [{ categoryId, month: '2027-02', amount: 5000 }] });

describe('what auto budget takes back from a category without a target', () => {
  it('keeps what’s due by the last day of next month, beyond what next month has of its own', () => {
    expect(takenFromBills([bill({ anchorDate: '2026-12-31' })])).toBe(-80_000);
    expect(takenFromBills([bill({ anchorDate: '2027-01-31', frequency: 'once' })])).toBe(-90_000);
    const own = [
      { month: '2026-12', categoryId: 'bills', amount: 100_000 },
      { month: '2027-01', categoryId: 'bills', amount: 10_000 },
    ];

    expect(takenFromBills([bill({ anchorDate: '2027-01-31', frequency: 'once' })], { assignments: own })).toBe(-100_000);
    expect(takenFromBills([bill({ anchorDate: '2026-12-31', frequency: 'once' })], { assignments: own })).toBe(-90_000);
  });

  it('keeps one payment of a yearly bill, however far off, and none of a monthly one beyond next month', () => {
    expect(takenFromBills([bill({ anchorDate: '2027-08-05', frequency: 'yearly' })])).toBe(-90_000);
    expect(takenFromBills([bill({ anchorDate: '2027-08-05', frequency: 'monthly' })])).toBe(-100_000);

    const assignments = [
      { month: '2026-12', categoryId: 'bills', amount: 100_000 },
      { month: '2027-01', categoryId: 'bills', amount: 10_000 },
    ];
    expect(takenFromBills([bill({ anchorDate: '2027-02-01', frequency: 'yearly' })], { assignments })).toBe(-90_000);

    expect(takenFromBills([bill({ anchorDate: '2027-01-05', frequency: 'yearly' })])).toBe(-90_000);
  });

  it('leaves one alone only for a target of its own that has yet to start', () => {
    expect(takenFromBills([], target('bills'))).toBeUndefined();
    expect(takenFromBills([], target('fun'))).toBe(-100_000);

    const ended = [
      { categoryId: 'bills', month: '2026-10', amount: 5000 },
      { categoryId: 'bills', month: '2026-12', amount: null },
    ];
    expect(takenFromBills([], { targets: ended })).toBe(-100_000);
  });

  it('keeps what a target’s payments before the next pay day need, but not that day’s own', () => {
    const targets: CategoryTarget[] = [{ categoryId: 'bills', month: '2026-12', amount: 20_000 }];
    const pay = schedule('Pay', { isSalary: true, amount: 200_000, anchorDate: '2027-01-10', categoryId: INCOME_CATEGORY_ID });
    const due = (anchorDate: string) => [pay, bill({ anchorDate, frequency: 'once', amount: -95_000 })];
    expect(takenFromBills(due('2027-01-09'), { targets })).toBe(-5000);
    expect(takenFromBills(due('2027-01-10'), { targets })).toBe(-80_000);
  });
});
