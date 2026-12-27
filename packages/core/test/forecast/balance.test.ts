import { describe, expect, it } from 'vitest';
import {
  type BudgetInput,
  forecast,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';
import { schedule, setup, type Target, yearly } from '#test/support/forecast.ts';

const funding = ({
  recurring,
  targets = [],
  fields = {},
}: {
  recurring: RecurringTransaction[];
  targets?: Target[];
  fields?: Partial<Parameters<typeof forecast>[0]> & {
    transactions?: BudgetInput['transactions'];
    assigned?: Record<string, number>;
  };
}) => {
  const { transactions, assigned, ...rest } = fields;
  const categories = ['rent', 'food', 'car'];
  return forecast({
    today: '2026-12-15',
    months: 0,
    opening: 20_000,
    recurring,
    matches: [],
    budget: setup({
      categories,
      targets,
      income: 20_000,
      ...(assigned && { assigned }),
      ...(transactions && { transactions }),
    }),
    ...rest,
  }).funding;
};

const play = (fields: Partial<Parameters<typeof forecast>[0]>) =>
  forecast({
    today: '2026-12-15',
    opening: 100_000,
    recurring: [schedule({ id: 'Gym', amount: -3000, anchorDate: '2026-12-20' })],
    matches: [],
    budget: setup({ categories: [] }),
    ...fields,
  }).trend;

describe('forecast, whether the budget balances', () => {
  type Target = BudgetInput['targets'][number];

  it('fits a line to the lowest on hand of the whole months it shows after this one', () => {
    expect(play({ months: 3 })).toEqual({
      from: '2027-01',
      to: '2027-03',
      start: 94_000,
      end: 88_000,
      perMonth: -3000,
    });
    expect(play({ between: { from: '2027-02-10', to: '2027-05-15' } })).toMatchObject({
      from: '2027-02',
      to: '2027-04',
      perMonth: -3000,
    });
    expect(play({ months: 1 })).toBeNull();
  });

  const food = (amount: number): Target => ({
    categoryId: 'food',
    month: '2026-12',
    amount,
    kind: 'monthly',
    dueDate: '2026-12-30',
    unit: 'month',
    mode: 'add',
  });

  describe('says whether the budget balances', () => {
    const pay = schedule({
      id: 'Pay',
      isSalary: true,
      amount: 100_000,
      anchorDate: '2026-12-22',
      categoryId: INCOME_CATEGORY_ID,
    });
    const rent = (amount: number, anchorDate = '2026-12-28') =>
      schedule({ id: 'Rent', categoryId: 'rent', amount: -amount, anchorDate });

    it('when every target and payment in the next twelve months is funded, however few days are shown', () => {
      expect(funding({ recurring: [pay, rent(60_000)], targets: [food(30_000)] })).toMatchObject({
        to: '2027-12-31',
        balances: true,
        gaps: [],
      });
      const over = funding({ recurring: [pay, rent(80_000)], targets: [food(30_000)] });
      expect(over.balances).toBe(false);
      expect(over.gaps[0]).toMatchObject({ name: 'food', kind: 'target' });
      expect(over.gaps.at(-1)?.date.slice(0, 7)).toBe('2027-12');

      expect(
        funding({
          recurring: [pay, rent(80_000)],
          targets: [food(30_000)],
          fields: { months: 24 },
        }),
      ).toEqual(over);
    });

    const spending = (amount: number, more: RecurringTransaction[] = []) =>
      funding({
        recurring: [
          pay,
          schedule({ id: 'Loan', amount: -amount, anchorDate: '2026-12-28' }),
          ...more,
        ],
        targets: [],
        fields: { opening: 5_000_000 },
      });

    const once = (anchorDate: string) => [
      schedule({ id: 'Roof', amount: -200_000, anchorDate, frequency: 'once' }),
    ];

    it('only when the lowest on hand each month isn’t falling over the twelve whole months after this one', () => {
      expect(spending(110_000)).toMatchObject({
        balances: false,
        gaps: [],
        trend: {
          from: '2027-01',
          to: '2027-12',
          start: 4_980_000,
          end: 4_870_000,
          perMonth: -10_000,
        },
      });
      expect(spending(90_000)).toMatchObject({
        balances: true,
        trend: { start: 5_010_000, end: 5_120_000, perMonth: 10_000 },
      });

      for (const amount of [100_000, 100_040, 99_960]) {
        expect(spending(amount)).toMatchObject({ balances: true, trend: { perMonth: 0 } });
      }
      expect(spending(100_060)).toMatchObject({ balances: false, trend: { perMonth: -100 } });
      expect(spending(100_000, once('2026-12-20'))).toMatchObject({
        balances: true,
        trend: { perMonth: 0 },
      });
      expect(spending(100_000, once('2027-06-20')).trend.perMonth).toBeLessThan(0);
    });

    it('but not when a bill’s category doesn’t have enough for it on the day', () => {
      expect(
        funding({ recurring: [pay, { ...rent(50_000, '2026-12-18'), frequency: 'once' }] }).gaps,
      ).toEqual([{ date: '2026-12-18', name: 'Rent', kind: 'scheduled', short: 30_000 }]);
    });

    it('nor when there isn’t the money on hand for a payment with no category', () => {
      expect(
        funding({
          recurring: [
            schedule({ id: 'Loan', amount: -25_000, anchorDate: '2026-12-18', frequency: 'once' }),
          ],
        }).gaps,
      ).toEqual([{ date: '2026-12-18', name: 'Loan', kind: 'scheduled', short: 5000 }]);
    });

    it('counting a longer target’s share made up later in its month, but not one missed', () => {
      const car: Target = {
        ...yearly({ categoryId: 'car', amount: 130_000, dueDate: '2027-12-20' }),
        kind: 'custom',
        repeat: false,
      };
      const late = funding({
        recurring: [pay],
        targets: [car],
        fields: { opening: 0, budget: setup({ categories: ['car'], targets: [car] }) },
      });
      expect(late.gaps).toEqual([]);
      const missed = funding({
        recurring: [{ ...pay, anchorDate: '2027-01-22' }],
        targets: [car],
        fields: {
          opening: 0,
          budget: setup({ categories: ['car'], targets: [car] }),
        },
      });
      expect(missed.gaps).toEqual([
        { date: '2026-12-20', name: 'car', kind: 'saving', short: 10_000 },
      ]);
    });

    it('and counting what a target has already spent as funded', () => {
      const spent = funding({
        recurring: [pay],
        targets: [food(20_000)],
        fields: {
          assigned: { 'food 2026-12': 20_000 },
          transactions: [{ date: '2026-12-05', amount: -20_000, categoryId: 'food' }],
        },
      });
      expect(spent.gaps).toEqual([]);
    });
  });
});
