import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  type BudgetInput,
  computeBudget,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';
import { budget, run, schedule, target, transactions } from '#test/support/auto-budget.ts';
import { december, takenBack } from '#test/support/taking-back.ts';

const takenBackBy = (overrides: Partial<BudgetInput>) => takenBack(run(overrides));

const phoneTarget = target({ categoryId: 'phone', amount: 3000 });

describe('autoBudget, taking money back', () => {
  const income = { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID };

  it('does it before anything else, so the money covers overspending', () => {
    const overrides = {
      targets: [phoneTarget, target({ categoryId: 'rent', amount: 92_000 })],
      assignments: [december('phone', 8000), december('rent', 92_000)],
      transactions: [income, { date: '2026-12-05', amount: -4000, categoryId: 'fun' }],
    };
    const result = run(overrides);
    expect(result.steps).toEqual([
      {
        month: '2026-12',
        categoryId: 'phone',
        amount: -5000,
        reason: {
          kind: 'overfunded',
          rule: expect.objectContaining({ amount: 3000 }) as unknown,
          goal: 3000,
          had: 8000,
        },
      },
      {
        month: '2026-12',
        categoryId: 'fun',
        amount: 4000,
        reason: { kind: 'overspend', overspent: 4000 },
      },
    ]);
    expect(result.assignments).toEqual([december('phone', -5000), december('fun', 4000)]);
    expect(result).toMatchObject({ freed: 5000, available: 5000, assigned: 4000, left: 1000 });

    const after = { ...overrides, assignments: [...overrides.assignments, ...result.assignments] };
    expect(computeBudget({ input: budget(after), month: '2026-12' }).readyToAssign).toBe(1000);
    expect(run(after).steps).toEqual([]);
  });

  it('has nothing to cover overspending with when next month already has it all', () => {
    const result = run({
      targets: [target({ categoryId: 'rent', amount: 60_000 })],
      assignments: [
        december('rent', 60_000),
        { month: '2027-01', categoryId: 'rent', amount: 40_000 },
      ],
      transactions: [income, { date: '2026-12-05', amount: -4000, categoryId: 'fun' }],
    });
    expect(result).toMatchObject({ available: 0, assigned: 0, left: 0, steps: [] });
  });

  it('takes it back even when that only makes Ready to Assign less negative', () => {
    const result = run({
      targets: [phoneTarget, target({ categoryId: 'rent', amount: 102_000 })],
      assignments: [december('phone', 8000), december('rent', 102_000)],
      transactions: [income],
    });
    expect(result.assignments).toEqual([december('phone', -5000)]);
    expect(result).toMatchObject({ freed: 5000, available: 0, assigned: 0, left: -5000 });
  });

  it('only takes back money that hasn’t been spent', () => {
    const transactions = [income, { date: '2026-12-05', amount: -6000, categoryId: 'phone' }];
    expect(
      takenBackBy({ targets: [phoneTarget], assignments: [december('phone', 8000)], transactions }),
    ).toEqual([['phone', -2000]]);
  });

  it('doesn’t count money scheduled to come into the category as already there', () => {
    const result = run(
      {
        targets: [phoneTarget],
        assignments: [december('phone', 8000)],
        transactions: [income, { date: '2026-12-05', amount: -6000, categoryId: 'phone' }],
      },
      {
        schedules: [
          schedule('Cashback', {
            frequency: 'once',
            amount: 1000,
            anchorDate: '2026-12-20',
            categoryId: 'phone',
          }),
        ],
      },
    );
    expect(takenBack(result)).toEqual([['phone', -2000]]);
  });

  it('counts last month’s leftovers for a target that refills, not for one that sets more aside', () => {
    const assignments = [
      { month: '2026-11', categoryId: 'phone', amount: 5000 },
      december('phone', 3000),
    ];
    const transactions = [income];
    expect(takenBackBy({ targets: [phoneTarget], assignments, transactions })).toEqual([
      ['phone', -5000],
    ]);
    expect(
      takenBackBy({ targets: [{ ...phoneTarget, mode: 'add' }], assignments, transactions }),
    ).toEqual([]);
  });

  it('leaves saving ahead for a longer target until it has more than the whole amount', () => {
    const yearly = {
      ...target({ categoryId: 'car', amount: 60_000 }),
      kind: 'yearly' as const,
      dueDate: '2027-06-01',
      unit: 'year' as const,
    };
    const car = (amount: number) =>
      takenBackBy({
        targets: [yearly],
        assignments: [december('car', amount)],
        transactions: [income],
      });
    expect(car(60_000)).toEqual([]);
    expect(car(70_000)).toEqual([['car', -10_000]]);
  });

  it('doesn’t give back what it has just taken from a longer target', () => {
    const targets = [
      {
        ...target({ categoryId: 'car', amount: 30_000, month: '2026-11' }),
        kind: 'yearly' as const,
        dueDate: '2027-06-10',
        unit: 'year' as const,
        mode: 'refill' as const,
      },
    ];
    const assignments = [{ month: '2026-11', categoryId: 'car', amount: 41_000 }];
    const input = budget({
      targets,
      assignments,
      transactions: [{ date: '2026-11-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID }],
    });
    for (const snoozes of [[], [{ categoryId: 'car', month: '2026-12' }]]) {
      const run = {
        budget: { ...input, snoozes },
        schedules: [],
        paid: new Map(),
        today: '2026-12-15',
      };
      const result = autoBudget(run);
      expect(result.assignments).toEqual([
        { month: '2026-12', categoryId: 'car', amount: -11_000 },
      ]);

      const after = { ...run.budget, assignments: [...assignments, ...result.assignments] };
      expect(autoBudget({ ...run, budget: after }).assignments).toEqual([]);
    }
  });

  it('takes back everything from a category with neither a target nor scheduled payments', () => {
    expect(takenBackBy({ assignments: [december('fun', 9000)], transactions: [income] })).toEqual([
      ['fun', -9000],
    ]);

    const parking = { date: '2026-12-10', amount: 12_500, categoryId: 'fun' };
    expect(takenBackBy({ assignments: [], transactions: [income, parking] })).toEqual([
      ['fun', -12_500],
    ]);

    const later = target({ categoryId: 'fun', amount: 20_000, month: '2027-01' });
    const gone = target({ categoryId: 'fun', amount: null, month: '2027-01' });
    expect(
      takenBackBy({
        targets: [later],
        assignments: [december('fun', 9000)],
        transactions: [income],
      }),
    ).toEqual([]);
    expect(
      takenBackBy({
        targets: [gone],
        assignments: [december('fun', 9000)],
        transactions: [income],
      }),
    ).toEqual([['fun', -9000]]);
  });

  it('treats a hidden category like any other', () => {
    const bill = schedule('Bill', { amount: -2000, anchorDate: '2026-12-20', categoryId: 'old' });
    const same = (overrides: Partial<BudgetInput>, schedules: RecurringTransaction[] = []) => {
      const shown = budget().categories.map((each) => ({ ...each, hidden: false }));
      const result = run(overrides, { schedules });
      expect(result.steps).not.toEqual([]);
      expect(result).toEqual(run({ ...overrides, categories: shown }, { schedules }));
      return result;
    };
    const targets = [target({ categoryId: 'old', amount: 5000 })];
    const assignments = [december('old', 9000)];
    expect(takenBack(same({ targets: [], assignments, transactions: [income] }))).toEqual([
      ['old', -9000],
    ]);
    expect(takenBack(same({ targets, assignments, transactions: [income] }))).toEqual([
      ['old', -4000],
    ]);
    expect(
      same({ targets, assignments: [], transactions: [income] }, [bill]).assignments,
    ).toContainEqual(december('old', 5000));
  });

  it('keeps enough for payments still to come, and ones that are late', () => {
    const overrides = {
      targets: [phoneTarget],
      assignments: [december('phone', 20_000)],
      transactions: [income],
    };
    const bill = ({
      id,
      anchorDate,
      amount = -4000,
    }: {
      id: string;
      anchorDate: string;
      amount?: number;
    }) => schedule(id, { frequency: 'once', categoryId: 'phone', amount, anchorDate });
    const free = (...bills: RecurringTransaction[]) =>
      takenBack(run(overrides, { schedules: bills, paid: new Map([['Paid', ['2026-12-11']]]) }));
    expect(free()).toEqual([['phone', -17_000]]);
    expect(free(bill({ id: 'Due', anchorDate: '2026-12-20' }))).toEqual([['phone', -16_000]]);
    expect(
      free(
        bill({ id: 'Due', anchorDate: '2026-12-20' }),
        bill({ id: 'Late', anchorDate: '2026-12-08' }),
      ),
    ).toEqual([['phone', -12_000]]);
    expect(free(bill({ id: 'Paid', anchorDate: '2026-12-10' }))).toEqual([['phone', -17_000]]);
    expect(free(schedule('Undated', { categoryId: 'phone', amount: -4000 }))).toEqual([
      ['phone', -17_000],
    ]);
    expect(free(bill({ id: 'Too much', anchorDate: '2026-12-20', amount: -30_000 }))).toEqual([]);

    const january = bill({ id: 'January', anchorDate: '2027-01-05', amount: -18_000 });
    const salary = (anchorDate: string) =>
      schedule('Salary', {
        amount: 300_000,
        anchorDate,
        isSalary: true,
        categoryId: INCOME_CATEGORY_ID,
      });
    expect(free(january)).toEqual([['phone', -17_000]]);
    expect(free(january, salary('2026-12-28'))).toEqual([['phone', -17_000]]);

    expect(
      free(bill({ id: 'New Year’s Eve', anchorDate: '2026-12-31' }), salary('2026-12-31')),
    ).toEqual([['phone', -16_000]]);
    expect(free(january, salary('2027-01-10'))).toEqual([['phone', -2000]]);
  });

  it('covers overspending this month first, top to bottom, and counts it towards the target', () => {
    const overspent = budget({ transactions: transactions(500_000) });
    const result = autoBudget({
      budget: overspent,
      schedules: [],
      paid: new Map(),
      today: '2026-12-15',
    });
    expect(result.steps).toEqual([
      {
        month: '2026-12',
        categoryId: 'groceries',
        amount: 15_000,
        reason: { kind: 'overspend', overspent: 15_000 },
      },
      {
        month: '2026-12',
        categoryId: 'fun',
        amount: 2000,
        reason: { kind: 'overspend', overspent: 2000 },
      },

      {
        month: '2026-12',
        categoryId: 'phone',
        amount: 3000,
        reason: {
          kind: 'target',
          date: '2026-12-31',
          rule: expect.objectContaining({ amount: 3000 }) as unknown,
          goal: 3000,
          had: 0,
        },
      },
    ]);
    expect(result.left).toBe(500_000 - 20_000 - 20_000);

    const after = { ...overspent, assignments: [...overspent.assignments, ...result.assignments] };
    expect(computeBudget({ input: after, month: '2027-01' }).readyToAssign).toBe(result.left);

    const short = autoBudget({
      budget: budget({ transactions: transactions(30_000) }),
      schedules: [],
      paid: new Map(),
      today: '2026-12-15',
    });
    expect(short.steps).toEqual([
      {
        month: '2026-12',
        categoryId: 'groceries',
        amount: 10_000,
        reason: { kind: 'overspend', overspent: 15_000 },
      },
    ]);
    expect(short.left).toBe(0);
  });
});
