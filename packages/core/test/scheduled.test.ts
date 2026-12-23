import { describe, expect, it } from 'vitest';
import type { BudgetCategoryLine, BudgetMonth, RecurringTransaction } from '../src/index.ts';
import { withScheduled } from '../src/index.ts';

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

const schedule = (id: string, categoryId: string | null, extra: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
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

describe('withScheduled', () => {
  it('shows payments you dismissed as such, needing no money, unless one came after all', () => {
    const result = withScheduled(
      budget([line('cleaning', 0)]),
      [schedule('Cleaner', 'cleaning')],
      [
        { recurringId: 'Cleaner', date: '2026-12-02', dismissed: true },
        { recurringId: 'Cleaner', date: '2026-12-09', dismissed: true },
        { recurringId: 'Cleaner', date: '2026-12-10' },
      ],
      '2026-12-15',
    );
    const [category] = result.groups[0]?.categories ?? [];
    expect(category?.scheduled.map((payment) => payment.status)).toEqual(['dismissed', 'paid', 'due', 'due', 'due']);
    expect(category?.billsShort).toBe(9000);
  });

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

  it('in the current month, counts only the bills before the next pay day, as the home page does', () => {
    const period = { from: '2026-11-27', to: '2026-12-26', fromPay: true };
    const run = (today: string) =>
      withScheduled(
        budget([line('cleaning', 5712)]),
        [
          schedule('Cleaner', 'cleaning', { anchorDate: '2026-12-21', frequency: 'monthly', amount: -5500 }),
          schedule('Cleaner 2', 'cleaning', { anchorDate: '2026-12-30', frequency: 'once', amount: -5500 }),
        ],
        [],
        today,
        period,
      ).groups[0]!.categories[0]!;
    // £55 before pay day is covered; the one after pay day can come from the next pay.
    expect(run('2026-12-15').billsShort).toBe(0);
    expect(run('2026-12-15').scheduled).toHaveLength(2);
    // Seen from another month, the one after pay day still doesn't count.
    expect(run('2026-11-15').billsShort).toBe(0);
  });

  it('once paid, leaves next month’s bills to next month’s money', () => {
    const run = (matches: { recurringId: string; date: string }[], today = '2026-12-23') =>
      withScheduled(
        budget([line('power', 0)]),
        [schedule('Power', 'power', { anchorDate: '2026-11-28', frequency: 'monthly', amount: -20000 })],
        matches,
        today,
        { from: '2026-11-27', to: '2027-01-28', fromPay: true },
      ).groups[0]!.categories[0]!.billsShort;
    const november = { recurringId: 'Power', date: '2026-11-28' };
    // December's is paid; January's, before the next pay day too, isn't December's to pay.
    expect(run([november, { recurringId: 'Power', date: '2026-12-28' }])).toBe(0);
    expect(run([november])).toBe(20000);
    // One still unpaid from last month, in this pay period, is.
    expect(run([])).toBe(40000);
  });

  it('in a later month, needs enough for the payments before it as well as its own', () => {
    const short = (available: number, paid: string[] = []) =>
      withScheduled(
        budget([line('cleaning', available)]),
        [schedule('Cleaner', 'cleaning', { anchorDate: '2026-11-24', frequency: 'monthly', amount: -5500 })],
        paid.map((date) => ({ recurringId: 'Cleaner', date })),
        '2026-11-23',
      ).groups[0]!.categories[0]!;
    // November's £55 and December's.
    expect(short(11000)).toMatchObject({ billsShort: 0, owedBefore: 5500 });
    expect(short(8000)).toMatchObject({ billsShort: 3000, owedBefore: 5500 });
    expect(short(5500, ['2026-11-24'])).toMatchObject({ billsShort: 0, owedBefore: 0 });
  });

  it('in a later month without a target, counts what’s left over once the payments before it are made', () => {
    const notCounted = (extra: Partial<BudgetCategoryLine>, matches: { recurringId: string; date: string }[] = [], today = '2026-11-15') =>
      withScheduled(
        budget([{ ...line('tv', 2598), leftoverNotCounted: 0, ...extra }]),
        [schedule('Disney', 'tv', { anchorDate: '2026-11-27', frequency: 'monthly', amount: -1599 })],
        matches,
        today,
      ).groups[0]!.categories[0]!.leftoverNotCounted;
    expect(notCounted({})).toBe(1599);
    expect(notCounted({}, [{ recurringId: 'Disney', date: '2026-11-27' }])).toBe(0);
    // Only £5 of it was left over.
    expect(notCounted({ assigned: 2098 })).toBe(500);
    // The month has come, so it all counts.
    expect(notCounted({}, [], '2026-12-01')).toBe(0);
    // With a target, the target says.
    const targetRule = { amount: 1000 } as BudgetCategoryLine['targetRule'];
    expect(notCounted({ targetRule, leftoverNotCounted: 2000 })).toBe(2000);
  });

  it('in a later month, is short only of the bills before the next pay day', () => {
    const run = (to: string) =>
      withScheduled(
        budget([line('cleaning', 1000)]),
        [schedule('Cleaner', 'cleaning', { anchorDate: '2026-12-21', frequency: 'monthly', amount: -5500 })],
        [],
        '2026-11-28',
        { from: '2026-11-27', to, fromPay: true },
      );
    expect(run('2026-12-20').groups[0]!.categories[0]!.billsShort).toBe(0);
    expect(run('2026-12-21').groups[0]!.categories[0]!.billsShort).toBe(4500);
    expect(run('2026-12-21').billsUntil).toBe('2026-12-21');
  });

  it('expects nothing from before a schedule starts, but shows a payment that came then', () => {
    const run = (extra: Partial<RecurringTransaction>, paid: string[] = [], dismissed: string[] = []) =>
      withScheduled(
        budget([line('cleaning', 0)]),
        [schedule('Cleaner', 'cleaning', extra)],
        [
          ...paid.map((date) => ({ recurringId: 'Cleaner', date })),
          ...dismissed.map((date) => ({ recurringId: 'Cleaner', date, dismissed: true })),
        ],
        '2026-12-01',
      ).groups[0]!.categories[0]!;
    // Its first is the 23rd, or its query starts on the 20th.
    for (const extra of [{ anchorDate: '2026-12-23' }, { query: 'date >= 2026-12-20' }]) {
      const found = run(extra);
      expect(found.scheduled.map((payment) => payment.date)).toEqual(['2026-12-23', '2026-12-30']);
      expect(found.billsShort).toBe(6000);
    }
    expect(run({ anchorDate: '2026-12-23' }, ['2026-12-09'], ['2026-12-16']).scheduled.map((payment) => payment.status)).toEqual([
      'paid',
      'dismissed',
      'due',
      'due',
    ]);
  });

  it('is not short when the payments to come are covered', () => {
    const result = withScheduled(budget([line('cleaning', 20000)]), [schedule('Cleaner', 'cleaning')], [], '2026-11-01');
    expect(result.groups[0]!.categories[0]!.billsShort).toBe(0);
  });
});
