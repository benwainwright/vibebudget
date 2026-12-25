import { describe, expect, it } from 'vitest';
import { INCOME_CATEGORY_ID, autoBudget, type BudgetInput, type CategoryTarget, type RecurringTransaction } from '../index.ts';
import { budget, income, schedule, today } from '../testing/fixtures.ts';

describe('what auto budget takes back from a category without a target', () => {
  const takenFrom = (id: string, schedules: RecurringTransaction[], fields: Partial<BudgetInput> = {}, on = today) => {
    const input = budget({
      assignments: [{ month: '2026-12', categoryId: 'bills', amount: 100000 }],
      transactions: [income(100000)],
      ...fields,
    });
    const step = autoBudget({ budget: input, schedules, paid: new Map(), today: on }).steps.find(
      ({ reason, categoryId }) => reason.kind === 'overfunded' && categoryId === id,
    );
    return step && step.amount;
  };
  const bill = (fields: Partial<RecurringTransaction>) => schedule('Bill', { categoryId: 'bills', amount: -10000, ...fields });

  it('keeps what’s due by the last day of next month, beyond what next month has of its own', () => {
    expect(takenFrom('bills', [bill({ anchorDate: '2026-12-31' })])).toBe(-80000);
    expect(takenFrom('bills', [bill({ anchorDate: '2027-01-31', frequency: 'once' })])).toBe(-90000);
    const own = [
      { month: '2026-12', categoryId: 'bills', amount: 100000 },
      { month: '2027-01', categoryId: 'bills', amount: 10000 },
    ];
    // Next month's is paid with next month's own, but not this month's last day's.
    expect(takenFrom('bills', [bill({ anchorDate: '2027-01-31', frequency: 'once' })], { assignments: own })).toBe(-100000);
    expect(takenFrom('bills', [bill({ anchorDate: '2026-12-31', frequency: 'once' })], { assignments: own })).toBe(-90000);
  });

  it('keeps one payment of a yearly bill, however far off, and none of a monthly one beyond next month', () => {
    expect(takenFrom('bills', [bill({ anchorDate: '2027-08-05', frequency: 'yearly' })])).toBe(-90000);
    expect(takenFrom('bills', [bill({ anchorDate: '2027-08-05', frequency: 'monthly' })])).toBe(-100000);
    // Next month's own money is for next month's bills, not for one after it.
    const assignments = [
      { month: '2026-12', categoryId: 'bills', amount: 100000 },
      { month: '2027-01', categoryId: 'bills', amount: 10000 },
    ];
    expect(takenFrom('bills', [bill({ anchorDate: '2027-02-01', frequency: 'yearly' })], { assignments })).toBe(-90000);
    // Next month's yearly one is all that counts of it.
    expect(takenFrom('bills', [bill({ anchorDate: '2027-01-05', frequency: 'yearly' })])).toBe(-90000);
  });

  it('leaves one alone only for a target of its own that has yet to start', () => {
    const target = (categoryId: string, month: string) => ({ targets: [{ categoryId, month, amount: 5000 }] });
    expect(takenFrom('bills', [], target('bills', '2027-02'))).toBeUndefined();
    expect(takenFrom('bills', [], target('fun', '2027-02'))).toBe(-100000);
    // One that has ended isn't coming back.
    const ended = [
      { categoryId: 'bills', month: '2026-10', amount: 5000 },
      { categoryId: 'bills', month: '2026-12', amount: null },
    ];
    expect(takenFrom('bills', [], { targets: ended })).toBe(-100000);
  });

  it('keeps what a target’s payments before the next pay day need, but not that day’s own', () => {
    const targets: CategoryTarget[] = [{ categoryId: 'bills', month: '2026-12', amount: 20000 }];
    const pay = schedule('Pay', { isSalary: true, amount: 200000, anchorDate: '2027-01-10', categoryId: INCOME_CATEGORY_ID });
    const due = (anchorDate: string) => [pay, bill({ anchorDate, frequency: 'once', amount: -95000 })];
    expect(takenFrom('bills', due('2027-01-09'), { targets })).toBe(-5000);
    expect(takenFrom('bills', due('2027-01-10'), { targets })).toBe(-80000);
  });
});
