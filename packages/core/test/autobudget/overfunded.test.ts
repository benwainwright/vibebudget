import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  computeBudget,
  type BudgetInput,
  type CategoryTarget,
  INCOME_CATEGORY_ID,
  newlyOverfunded,
  paidDates,
  type RecurringTransaction,
  withSurplus,
} from '#src/index.ts';
import { budget, schedule, spent, target } from '#test/support/auto-budget.ts';
import { income, simpleBudget, simpleSchedule, today } from '#test/support/fixtures.ts';

const assigned = (amount: number) => [{ month: '2026-12', categoryId: 'phone', amount }];

const DUE = ['2026-12-15'];

const from = (transactions: BudgetInput['transactions'], paid: string[] = []) => ({
  transactions,
  paid: new Map([['Bill', paid]]),
});

describe('newlyOverfunded', () => {
  const income = { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID };
  const bill = schedule('Bill', {
    frequency: 'once',
    categoryId: 'phone',
    amount: -3500,
    anchorDate: '2026-12-15',
  });
  const newly = ({
    amount,
    before = from([income]),
    after,
  }: {
    amount: number;
    before?: ReturnType<typeof from>;
    after: ReturnType<typeof from>;
  }) =>
    newlyOverfunded(
      {
        budget: budget({
          targets: [target({ categoryId: 'phone', amount: 2000 })],
          assignments: assigned(amount),
          transactions: after.transactions,
        }),
        paid: after.paid,
        schedules: [bill],
        today: '2026-12-15',
      },
      before,
    );

  it('finds one whose bill came to less than was set aside for it', () => {
    const cheaper = from([income, spent(3000)], DUE);
    const exact = from([income, spent(3500)], DUE);
    expect(newly({ amount: 3500, after: cheaper })).toEqual([{ categoryId: 'phone', amount: 500 }]);
    expect(newly({ amount: 3500, after: exact })).toEqual([]);
  });

  it('finds one that got a refund', () => {
    const before = from([income, spent(3500)], DUE);
    const after = from([...before.transactions, spent(-1000)], DUE);
    expect(newly({ amount: 3500, before, after })).toEqual([{ categoryId: 'phone', amount: 1000 }]);
  });

  it('leaves out one that already was, as when you gave it more yourself', () => {
    const after = from([income, spent(3000)], DUE);
    expect(newly({ amount: 9000, after })).toEqual([]);
  });
});

const takenFromBills = (schedules: RecurringTransaction[], fields: Partial<BudgetInput> = {}) => {
  const input = simpleBudget({
    assignments: [{ month: '2026-12', categoryId: 'bills', amount: 100_000 }],
    transactions: [income(100_000)],
    ...fields,
  });
  const step = autoBudget({ budget: input, schedules, paid: new Map(), today }).steps.find(
    ({ reason, categoryId }) => reason.kind === 'overfunded' && categoryId === 'bills',
  );
  return step && step.amount;
};

const bill = (fields: Partial<RecurringTransaction>) =>
  simpleSchedule('Bill', { categoryId: 'bills', amount: -10_000, ...fields });

const laterTarget = (categoryId: string) => ({
  targets: [{ categoryId, month: '2027-02', amount: 5000 }],
});

describe('what auto budget takes back from a category without a target', () => {
  it('keeps what’s due by the last day of next month, beyond what next month has of its own', () => {
    expect(takenFromBills([bill({ anchorDate: '2026-12-31' })])).toBe(-80_000);
    expect(takenFromBills([bill({ anchorDate: '2027-01-31', frequency: 'once' })])).toBe(-90_000);
    const own = [
      { month: '2026-12', categoryId: 'bills', amount: 100_000 },
      { month: '2027-01', categoryId: 'bills', amount: 10_000 },
    ];

    expect(
      takenFromBills([bill({ anchorDate: '2027-01-31', frequency: 'once' })], { assignments: own }),
    ).toBe(-100_000);
    expect(
      takenFromBills([bill({ anchorDate: '2026-12-31', frequency: 'once' })], { assignments: own }),
    ).toBe(-90_000);
  });

  it('keeps one payment of a yearly bill, however far off, and none of a monthly one beyond next month', () => {
    expect(takenFromBills([bill({ anchorDate: '2027-08-05', frequency: 'yearly' })])).toBe(-90_000);
    expect(takenFromBills([bill({ anchorDate: '2027-08-05', frequency: 'monthly' })])).toBe(
      -100_000,
    );

    const assignments = [
      { month: '2026-12', categoryId: 'bills', amount: 100_000 },
      { month: '2027-01', categoryId: 'bills', amount: 10_000 },
    ];
    expect(
      takenFromBills([bill({ anchorDate: '2027-02-01', frequency: 'yearly' })], { assignments }),
    ).toBe(-90_000);

    expect(takenFromBills([bill({ anchorDate: '2027-01-05', frequency: 'yearly' })])).toBe(-90_000);
  });

  it('leaves one alone only for a target of its own that has yet to start', () => {
    expect(takenFromBills([], laterTarget('bills'))).toBeUndefined();
    expect(takenFromBills([], laterTarget('fun'))).toBe(-100_000);

    const ended = [
      { categoryId: 'bills', month: '2026-10', amount: 5000 },
      { categoryId: 'bills', month: '2026-12', amount: null },
    ];
    expect(takenFromBills([], { targets: ended })).toBe(-100_000);
  });

  it('keeps what a target’s payments before the next pay day need, but not that day’s own', () => {
    const targets: CategoryTarget[] = [{ categoryId: 'bills', month: '2026-12', amount: 20_000 }];
    const pay = simpleSchedule('Pay', {
      isSalary: true,
      amount: 200_000,
      anchorDate: '2027-01-10',
      categoryId: INCOME_CATEGORY_ID,
    });
    const due = (anchorDate: string) => [
      pay,
      bill({ anchorDate, frequency: 'once', amount: -95_000 }),
    ];
    expect(takenFromBills(due('2027-01-09'), { targets })).toBe(-5000);
    expect(takenFromBills(due('2027-01-10'), { targets })).toBe(-80_000);
  });
});

describe('withSurplus', () => {
  const bills = simpleSchedule('Bill', {
    categoryId: 'bills',
    amount: -10_000,
    anchorDate: '2026-12-31',
    frequency: 'once',
  });
  const surplusIn = (
    month: string,
    { amount = 25_000, ...fields }: Partial<BudgetInput> & { amount?: number } = {},
  ) => {
    const input = simpleBudget({
      assignments: [{ month: '2026-12', categoryId: 'bills', amount }],
      transactions: [income(100_000)],
      ...fields,
    });
    const shown = withSurplus(computeBudget({ input, month }), {
      budget: input,
      schedules: [bills],
      paid: new Map(),
      today,
    });
    return shown.groups.flatMap((group) => group.categories).find(({ id }) => id === 'bills')
      ?.surplus;
  };

  it('says how far each category is over or under what it needs this month', () => {
    expect(surplusIn('2026-12')).toBe(15_000);
    expect(surplusIn('2026-12', { amount: 4000 })).toBe(-6000);
    expect(
      surplusIn('2026-12', {
        targets: [{ categoryId: 'bills', month: '2026-12', amount: 20_000 }],
      }),
    ).toBe(5000);
  });

  it('says it isn’t known for a target yet to start, and nothing at all in another month', () => {
    const [target] = laterTarget('bills').targets;
    const unscheduled = simpleBudget({ targets: [target!] });
    const shown = withSurplus(computeBudget({ input: unscheduled, month: '2026-12' }), {
      budget: unscheduled,
      schedules: [],
      paid: new Map(),
      today,
    });
    expect(
      shown.groups.flatMap((group) => group.categories).find(({ id }) => id === 'bills')?.surplus,
    ).toBeNull();
    expect(surplusIn('2027-01')).toBeUndefined();
  });
});

describe('paidDates', () => {
  it('lists the dates each schedule was paid', () => {
    const matches = [
      { recurringId: 'rent', date: '2026-11-01' },
      { recurringId: 'phone', date: '2026-11-05' },
      { recurringId: 'rent', date: '2026-12-01' },
    ];
    expect([...paidDates(matches)]).toEqual([
      ['rent', ['2026-11-01', '2026-12-01']],
      ['phone', ['2026-11-05']],
    ]);
  });
});
