import { describe, expect, it } from 'vitest';
import type { BudgetCategoryLine, BudgetMonth, RecurringTransaction } from '../src/index.ts';
import { withScheduled } from '../src/index.ts';

const line = (id: string, available: number): BudgetCategoryLine => ({
  id,
  name: id,
  hidden: false,
  target: null,
  targetSetHere: false,
  assigned: 0,
  activity: 0,
  available,
  scheduled: [],
  billsShort: 0,
});

const budget = (lines: BudgetCategoryLine[]): BudgetMonth => ({
  month: '2026-12',
  readyToAssign: 0,
  income: 0,
  assigned: 0,
  activity: 0,
  available: 0,
  overspentLastMonth: 0,
  uncategorised: 0,
  groups: [{ id: 'g', name: 'Bills', assigned: 0, activity: 0, available: 0, categories: lines }],
});

const schedule = (id: string, categoryId: string | null, extra: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
  id,
  name: id,
  nextDate: null,
  matchFrom: null,
  endDate: null,
  frequency: 'weekly',
  categoryId,
  conditions: [],
  sortOrder: 0,
  amount: -3000,
  anchorDate: '2026-12-02',
  isSalary: false,
  ...extra,
});

describe('withScheduled', () => {
  it('lists each payment that falls in the month, and whether it was seen', () => {
    const result = withScheduled(
      budget([line('cleaning', 10000), line('rent', 0)]),
      [
        schedule('Cleaner', 'cleaning'),
        schedule('Pay', null, { amount: 200000 }),
        schedule('Refund', 'cleaning', { frequency: 'once', anchorDate: '2026-12-20', amount: 500 }),
        schedule('Window cleaner', 'cleaning', { frequency: 'once', anchorDate: '2026-12-20', amount: null }),
      ],
      [
        { recurringId: 'Cleaner', date: '2026-12-02' },
        { recurringId: null, date: '2026-12-09' },
      ],
      '2026-12-15',
    );
    const [cleaning, rent] = result.groups[0]!.categories;
    expect(cleaning!.scheduled.map((payment) => [payment.date, payment.name, payment.status])).toEqual([
      ['2026-12-02', 'Cleaner', 'paid'],
      // Missed by more than the weekly 3 days' grace.
      ['2026-12-09', 'Cleaner', 'late'],
      ['2026-12-16', 'Cleaner', 'due'],
      ['2026-12-20', 'Refund', 'due'],
      ['2026-12-20', 'Window cleaner', 'due'],
      ['2026-12-23', 'Cleaner', 'due'],
      ['2026-12-30', 'Cleaner', 'due'],
    ]);
    // Four cleans still to pay need £120; £100 is there.
    expect(cleaning!.billsShort).toBe(2000);
    expect(rent).toMatchObject({ scheduled: [], billsShort: 0 });
  });

  it('is not short when the payments to come are covered', () => {
    const result = withScheduled(budget([line('cleaning', 20000)]), [schedule('Cleaner', 'cleaning')], [], '2026-11-01');
    expect(result.groups[0]!.categories[0]!.billsShort).toBe(0);
  });
});
