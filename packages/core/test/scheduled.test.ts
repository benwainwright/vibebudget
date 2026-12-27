import { describe, expect, it } from 'vitest';
import {
  type BudgetCategoryLine,
  type BudgetInput,
  type BudgetMonth,
  computeBudget,
  type RecurringTransaction,
  withScheduled,
} from '#src/index.ts';
import { simpleBudget, simpleSchedule, today } from './support/fixtures.ts';

const line = (id: string, available: number): BudgetCategoryLine => ({
  id,
  name: id,
  hidden: false,
  target: null,
  targetSetHere: false,
  targetSnoozed: false,
  targetFunded: 0,
  targetRule: null,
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

const schedule = ({
  id,
  categoryId,
  extra = {},
}: {
  id: string;
  categoryId: string | null;
  extra?: Partial<RecurringTransaction>;
}): RecurringTransaction => ({
  id,
  name: id,
  nextDate: null,
  frequency: 'weekly',
  categoryId,
  query: '',
  sortOrder: 0,
  amount: -3000,
  anchorDate: '2026-12-02',
  isSalary: false,
  ...extra,
});

const short = (available: number, paid: string[] = []) =>
  withScheduled({
    budget: budget([line('cleaning', available)]),
    recurring: [
      schedule({
        id: 'Cleaner',
        categoryId: 'cleaning',
        extra: { anchorDate: '2026-11-24', frequency: 'monthly', amount: -5500 },
      }),
    ],
    matches: paid.map((date) => ({ recurringId: 'Cleaner', date })),
    today: '2026-11-23',
  }).groups[0]!.categories[0]!;

const inMonthOn = (today: string) =>
  withScheduled({
    budget: budget([line('cleaning', 5712)]),
    recurring: [
      schedule({
        id: 'Cleaner',
        categoryId: 'cleaning',
        extra: { anchorDate: '2026-12-21', frequency: 'monthly', amount: -5500 },
      }),
      schedule({
        id: 'Cleaner 2',
        categoryId: 'cleaning',
        extra: { anchorDate: '2026-12-30', frequency: 'once', amount: -5500 },
      }),
    ],
    matches: [],
    today,
    period: { from: '2026-11-27', to: '2026-12-26', fromPay: true },
  }).groups[0]!.categories[0]!;

const run = (matches: { recurringId: string; date: string }[]) =>
  withScheduled({
    budget: budget([line('power', 0)]),
    recurring: [
      schedule({
        id: 'Power',
        categoryId: 'power',
        extra: { anchorDate: '2026-11-28', frequency: 'monthly', amount: -20_000 },
      }),
    ],
    matches,
    today: '2026-12-23',
    period: { from: '2026-11-27', to: '2027-01-28', fromPay: true },
  }).groups[0]!.categories[0]!.billsShort;

const untilPay = (to: string) =>
  withScheduled({
    budget: budget([line('cleaning', 1000)]),
    recurring: [
      schedule({
        id: 'Cleaner',
        categoryId: 'cleaning',
        extra: { anchorDate: '2026-12-21', frequency: 'monthly', amount: -5500 },
      }),
    ],
    matches: [],
    today: '2026-11-28',
    period: { from: '2026-11-27', to, fromPay: true },
  });

const weekly = ({
  extra,
  paid = [],
  dismissed = [],
}: {
  extra: Partial<RecurringTransaction>;
  paid?: string[];
  dismissed?: string[];
}) =>
  withScheduled({
    budget: budget([line('cleaning', 0)]),
    recurring: [schedule({ id: 'Cleaner', categoryId: 'cleaning', extra })],
    matches: [
      ...paid.map((date) => ({ recurringId: 'Cleaner', date })),
      ...dismissed.map((date) => ({ recurringId: 'Cleaner', date, dismissed: true })),
    ],
    today: '2026-12-01',
  }).groups[0]!.categories[0]!;

describe('withScheduled', () => {
  it('shows payments you dismissed as such, needing no money, unless one came after all', () => {
    const result = withScheduled({
      budget: budget([line('cleaning', 0)]),
      recurring: [schedule({ id: 'Cleaner', categoryId: 'cleaning' })],
      matches: [
        { recurringId: 'Cleaner', date: '2026-12-02', dismissed: true },
        { recurringId: 'Cleaner', date: '2026-12-09', dismissed: true },
        { recurringId: 'Cleaner', date: '2026-12-10' },
      ],
      today: '2026-12-15',
    });
    const [category] = result.groups[0]?.categories ?? [];
    expect(category?.scheduled.map((payment) => payment.status)).toEqual([
      'dismissed',
      'paid',
      'due',
      'due',
      'due',
    ]);
    expect(category?.billsShort).toBe(9000);
  });

  it('lists each payment that falls in the month, and whether it was seen', () => {
    const result = withScheduled({
      budget: budget([line('cleaning', 10_000), line('rent', 0)]),
      recurring: [
        schedule({ id: 'Cleaner', categoryId: 'cleaning' }),
        schedule({ id: 'Pay', categoryId: null, extra: { amount: 200_000 } }),
        schedule({
          id: 'Refund',
          categoryId: 'cleaning',
          extra: { frequency: 'once', anchorDate: '2026-12-20', amount: 500 },
        }),
        schedule({
          id: 'Window cleaner',
          categoryId: 'cleaning',
          extra: { frequency: 'once', anchorDate: '2026-12-20', amount: null },
        }),
      ],
      matches: [
        { recurringId: 'Cleaner', date: '2026-12-02' },
        { recurringId: null, date: '2026-12-09' },
      ],
      today: '2026-12-15',
    });
    const [cleaning, rent] = result.groups[0]!.categories;
    expect(
      cleaning!.scheduled.map((payment) => [payment.date, payment.name, payment.status]),
    ).toEqual([
      ['2026-12-02', 'Cleaner', 'paid'],

      ['2026-12-09', 'Cleaner', 'late'],
      ['2026-12-16', 'Cleaner', 'due'],
      ['2026-12-20', 'Refund', 'due'],
      ['2026-12-20', 'Window cleaner', 'due'],
      ['2026-12-23', 'Cleaner', 'due'],
      ['2026-12-30', 'Cleaner', 'due'],
    ]);

    expect(cleaning!.billsShort).toBe(2000);
    expect(rent).toMatchObject({ scheduled: [], billsShort: 0 });
  });

  it('in the current month, counts only the bills before the next pay day, as the home page does', () => {
    expect(inMonthOn('2026-12-15').billsShort).toBe(0);
    expect(inMonthOn('2026-12-15').scheduled).toHaveLength(2);

    expect(inMonthOn('2026-11-15').billsShort).toBe(0);
  });

  it('once paid, leaves next month’s bills to next month’s money', () => {
    const november = { recurringId: 'Power', date: '2026-11-28' };

    expect(run([november, { recurringId: 'Power', date: '2026-12-28' }])).toBe(0);
    expect(run([november])).toBe(20_000);

    expect(run([])).toBe(40_000);
  });

  it('in a later month, needs enough for the payments before it as well as its own', () => {
    expect(short(11_000)).toMatchObject({ billsShort: 0, owedBefore: 5500 });
    expect(short(8000)).toMatchObject({ billsShort: 3000, owedBefore: 5500 });
    expect(short(5500, ['2026-11-24'])).toMatchObject({ billsShort: 0, owedBefore: 0 });
  });

  it('in a later month without a target, counts what’s left over once the payments before it are made', () => {
    const notCounted = ({
      extra,
      matches = [],
      today = '2026-11-15',
    }: {
      extra: Partial<BudgetCategoryLine>;
      matches?: { recurringId: string; date: string }[];
      today?: string;
    }) =>
      withScheduled({
        budget: budget([{ ...line('tv', 2598), leftoverNotCounted: 0, ...extra }]),
        recurring: [
          schedule({
            id: 'Disney',
            categoryId: 'tv',
            extra: { anchorDate: '2026-11-27', frequency: 'monthly', amount: -1599 },
          }),
        ],
        matches,
        today,
      }).groups[0]!.categories[0]!.leftoverNotCounted;
    expect(notCounted({ extra: {} })).toBe(1599);
    expect(
      notCounted({ extra: {}, matches: [{ recurringId: 'Disney', date: '2026-11-27' }] }),
    ).toBe(0);

    expect(notCounted({ extra: { assigned: 2098 } })).toBe(500);

    expect(notCounted({ extra: {}, matches: [], today: '2026-12-01' })).toBe(0);

    const targetRule = { amount: 1000 } as BudgetCategoryLine['targetRule'];
    expect(notCounted({ extra: { targetRule, leftoverNotCounted: 2000 } })).toBe(2000);
  });

  it('in a later month, is short only of the bills before the next pay day', () => {
    expect(untilPay('2026-12-20').groups[0]!.categories[0]!.billsShort).toBe(0);
    expect(untilPay('2026-12-21').groups[0]!.categories[0]!.billsShort).toBe(4500);
    expect(untilPay('2026-12-21').billsUntil).toBe('2026-12-21');
  });

  it('expects nothing from before a schedule starts, but shows a payment that came then', () => {
    for (const extra of [{ anchorDate: '2026-12-23' }, { query: 'date >= 2026-12-20' }]) {
      const found = weekly({ extra });
      expect(found.scheduled.map((payment) => payment.date)).toEqual(['2026-12-23', '2026-12-30']);
      expect(found.billsShort).toBe(6000);
    }
    expect(
      weekly({
        extra: { anchorDate: '2026-12-23' },
        paid: ['2026-12-09'],
        dismissed: ['2026-12-16'],
      }).scheduled.map((payment) => payment.status),
    ).toEqual(['paid', 'dismissed', 'due', 'due']);
  });

  it('is not short when the payments to come are covered', () => {
    const result = withScheduled({
      budget: budget([line('cleaning', 20_000)]),
      recurring: [schedule({ id: 'Cleaner', categoryId: 'cleaning' })],
      matches: [],
      today: '2026-11-01',
    });
    expect(result.groups[0]!.categories[0]!.billsShort).toBe(0);
  });
});

const month = ({
  recurring,
  fields = {},
  shown = '2026-12',
  matches = [],
}: {
  recurring: RecurringTransaction[];
  fields?: Partial<BudgetInput>;
  shown?: string;
  matches?: { recurringId: string; date: string }[];
}) => {
  const input = computeBudget({ input: simpleBudget(fields), month: shown });
  const pay = { from: '2026-12-01', to: '2027-01-20', fromPay: true };
  return withScheduled({ budget: input, recurring, matches, today, period: pay }).groups[0]
    ?.categories[0];
};

const bill = ({
  id,
  anchorDate,
  fields = {},
}: {
  id: string;
  anchorDate: string;
  fields?: Partial<RecurringTransaction>;
}) =>
  simpleSchedule(id, {
    categoryId: 'bills',
    amount: -10_000,
    anchorDate,
    frequency: 'once',
    ...fields,
  });

describe('a month with its scheduled payments', () => {
  it('stops at the last day of the month, for the list and what’s short', () => {
    const line = month({
      recurring: [
        bill({ id: 'Last', anchorDate: '2026-12-31' }),
        bill({ id: 'First', anchorDate: '2027-01-01' }),
        bill({ id: 'Other', anchorDate: '2026-12-20', fields: { categoryId: null } }),
      ],
    });
    expect(line?.scheduled.map(({ name }) => name)).toEqual(['Last']);
    expect(line?.billsShort).toBe(10_000);
  });

  it('is late only once its days of grace are over, and never short in a month that’s gone', () => {
    const status = (date: string) =>
      month({ recurring: [bill({ id: 'A', anchorDate: date })] })?.scheduled[0]?.status;
    expect(status('2026-12-09')).toBe('due');
    expect(status('2026-12-08')).toBe('late');
    expect(
      month({
        recurring: [bill({ id: 'Old', anchorDate: '2026-11-20' })],
        fields: {},
        shown: '2026-11',
      }),
    ).toMatchObject({
      billsShort: 0,
      scheduled: [{ status: 'late' }],
    });
  });

  it('counts only a schedule’s own payments as settling what’s owed before a later month', () => {
    const matches = [{ recurringId: 'Someone else’s', date: '2026-12-20' }];
    expect(
      month({
        recurring: [bill({ id: 'A', anchorDate: '2026-12-20' })],
        fields: {},
        shown: '2027-01',
        matches,
      })?.owedBefore,
    ).toBe(10_000);
    expect(
      month({
        recurring: [bill({ id: 'A', anchorDate: '2026-12-20' })],
        fields: {},
        shown: '2027-01',
        matches: [{ recurringId: 'A', date: '2026-12-20' }],
      })?.owedBefore,
    ).toBe(0);

    expect(
      month({
        recurring: [
          bill({ id: 'A', anchorDate: '2027-01-01' }),
          bill({ id: 'In', anchorDate: '2026-12-20', fields: { amount: 500 } }),
        ],
        fields: {},
        shown: '2027-01',
      })?.owedBefore,
    ).toBe(0);
  });

  it('puts what was left over, not what this month added or spent, on earlier payments', () => {
    const fields = {
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 7000 },
        { month: '2027-01', categoryId: 'bills', amount: 4000 },
      ],
      transactions: [{ date: '2027-01-02', amount: -1000, categoryId: 'bills' }],
    };
    expect(
      month({ recurring: [bill({ id: 'A', anchorDate: '2026-12-20' })], fields, shown: '2027-01' }),
    ).toMatchObject({
      owedBefore: 10_000,
      leftoverNotCounted: 7000,
    });
  });
});
