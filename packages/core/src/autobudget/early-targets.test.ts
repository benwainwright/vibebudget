import { describe, it, expect } from 'vitest';
import { INCOME_CATEGORY_ID, type BudgetInput, autoBudget, type RecurringTransaction } from '../index.ts';
import { target, budget, schedule, schedules } from '../test/auto-budget.ts';

const carSpending = { date: '2026-12-05', amount: -4000, categoryId: 'car' };

describe('autoBudget, around the start of the next month', () => {
  describe('targets due early next month, before the next pay day', () => {
    const pay = schedule('Salary', {
      amount: 300_000,
      anchorDate: '2026-12-16',
      frequency: 'every 4 weeks',
      isSalary: true,
      categoryId: INCOME_CATEGORY_ID,
    });
    const rent = schedule('Rent', { amount: -100_000, anchorDate: '2027-01-20', categoryId: 'rent' });

    const weekly = {
      ...target({ categoryId: 'fun', amount: 1000, month: '2027-01' }),
      kind: 'weekly' as const,
      dueDate: '2027-01-01',
      unit: 'week' as const,
    };
    const gives = (
      income: number,
      targets: BudgetInput['targets'] = [weekly, target({ categoryId: 'phone', amount: 3000, month: '2027-01' })],
    ) =>
      autoBudget({
        budget: budget({
          assignments: [],
          targets,
          transactions: [{ date: '2026-12-01', amount: income, categoryId: INCOME_CATEGORY_ID }],
        }),
        schedules: [pay, rent],
        paid: new Map(),
        today: '2026-12-16',
        maxPeriods: 2,
      });

    it('are funded before payments the next pay could cover', () => {
      const { periods, assignments } = gives(10_000);
      expect(periods).toEqual([
        { start: '2026-12-16', end: '2027-01-12', month: '2026-12' },
        { start: '2027-01-13', end: '2027-02-09', month: '2027-01' },
      ]);

      expect(assignments).toEqual([
        { month: '2027-01', categoryId: 'fun', amount: 2000 },
        { month: '2027-01', categoryId: 'rent', amount: 8000 },
      ]);
    });

    it('come after the targets of the month the pay mostly covers', () => {
      expect(gives(4000, [weekly, target({ categoryId: 'phone', amount: 3000 })]).assignments).toEqual([
        { month: '2026-12', categoryId: 'phone', amount: 3000 },
        { month: '2027-01', categoryId: 'fun', amount: 1000 },
      ]);
    });

    it('aren’t funded twice once their month’s turn comes', () => {
      expect(gives(500_000).assignments).toEqual([
        { month: '2027-01', categoryId: 'fun', amount: 5000 },
        { month: '2027-01', categoryId: 'rent', amount: 100_000 },
        { month: '2027-01', categoryId: 'phone', amount: 3000 },

        { month: '2027-02', categoryId: 'fun', amount: 1000 },
      ]);
    });

    it('leave a longer target’s share for its month’s turn', () => {
      const yearly = {
        ...target({ categoryId: 'car', amount: 12_000, month: '2027-01' }),
        kind: 'yearly' as const,
        dueDate: '2027-01-05',
        unit: 'year' as const,
      };
      expect(gives(10_000, [yearly]).assignments).toEqual([{ month: '2027-01', categoryId: 'rent', amount: 10_000 }]);
    });
  });

  describe('a pay period that runs into the next month', () => {
    const today = '2026-12-27';
    const pay = schedule('Salary', { amount: 300_000, anchorDate: '2026-12-21', isSalary: true, categoryId: INCOME_CATEGORY_ID });
    const income = { date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID };
    const gives = (overrides: Partial<BudgetInput>) =>
      autoBudget({
        budget: budget({ assignments: [], transactions: [income], ...overrides }),
        schedules: [pay],
        paid: new Map(),
        today,
        maxPeriods: 1,
      }).assignments.map((entry) => [entry.month, entry.categoryId, entry.amount]);

    it('counts what it gives this month for a longer target towards next month’s share', () => {
      const targets = [
        {
          ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
          kind: 'custom' as const,
          dueDate: '2027-01-11',
          repeat: false,
        },
      ];
      expect(gives({ targets })).toEqual([
        ['2026-12', 'car', 6000],
        ['2027-01', 'car', 6000],
      ]);
    });

    it('takes what it gives for a longer target due this month to be spent by the next', () => {
      const targets = [
        {
          ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
          kind: 'yearly' as const,
          dueDate: '2026-12-30',
          unit: 'year' as const,
        },
      ];
      expect(gives({ targets })).toEqual([
        ['2026-12', 'car', 12_000],
        ['2027-01', 'car', 1000],
      ]);
    });

    it('counts it for next month’s weekly refill, when nothing has been spent', () => {
      const targets = [
        { ...target({ categoryId: 'car', amount: 2500 }), kind: 'weekly' as const, dueDate: '2026-12-07', unit: 'week' as const },
      ];

      expect(gives({ targets })).toEqual([['2026-12', 'car', 10_000]]);
    });

    it('doesn’t pay next month’s bills with what it gives this month', () => {
      const targets = [target({ categoryId: 'car', amount: 5000 })];
      const { assignments } = autoBudget({
        budget: budget({ assignments: [], transactions: [income], targets }),
        schedules: [pay],
        paid: new Map(),
        today,
        maxPeriods: 2,
      });
      expect(assignments.filter((entry) => entry.month === '2027-01')).toEqual([{ month: '2027-01', categoryId: 'car', amount: 5000 }]);
    });
  });

  it('takes a longer target’s money as spent once it’s due, less what this month’s spending and payments already took', () => {
    const run = (transactions: BudgetInput['transactions'], bills: RecurringTransaction[]) =>
      autoBudget({
        budget: budget({
          targets: [
            {
              ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
              mode: 'add',
              kind: 'yearly',
              dueDate: '2026-12-20',
              unit: 'year',
            },
          ],

          assignments: [
            { month: '2026-11', categoryId: 'car', amount: 3000 },
            { month: '2026-12', categoryId: 'car', amount: 12_000 },
          ],
          transactions: [{ date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID }, ...transactions],
        }),
        schedules: [
          schedules[0]!,
          ...bills,
          schedule('MOT', { frequency: 'once', amount: -5000, anchorDate: '2027-01-10', categoryId: 'car' }),
        ],
        paid: new Map(),
        today: '2026-12-15',
        maxPeriods: 2,
      }).assignments.filter((entry) => entry.categoryId === 'car');

    const january = [{ month: '2027-01', categoryId: 'car', amount: 2000 }];
    expect(run([], [])).toEqual(january);
    expect(run([carSpending], [])).toEqual(january);
    const service = schedule('Service', { frequency: 'once', amount: -3000, anchorDate: '2026-12-18', categoryId: 'car' });
    expect(run([carSpending], [service])).toEqual(january);
  });

  it('doesn’t take this month’s spending off a longer target due in a later month', () => {
    const result = autoBudget({
      budget: budget({
        targets: [
          {
            ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
            mode: 'add',
            kind: 'yearly',
            dueDate: '2027-01-20',
            unit: 'year',
          },
        ],

        assignments: [
          { month: '2026-11', categoryId: 'car', amount: 4000 },
          { month: '2026-12', categoryId: 'car', amount: 12_000 },
        ],
        transactions: [
          { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID },
          { date: '2026-12-05', amount: -4000, categoryId: 'car' },
        ],
      }),
      schedules: [schedules[0]!, schedule('MOT', { frequency: 'once', amount: -5000, anchorDate: '2027-02-10', categoryId: 'car' })],
      paid: new Map(),
      today: '2026-12-15',
      maxPeriods: 3,
    });
    expect(result.assignments).toEqual([{ month: '2027-02', categoryId: 'car', amount: 5000 }]);
  });
});
