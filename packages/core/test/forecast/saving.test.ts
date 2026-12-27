import { describe, expect, it } from 'vitest';
import { forecast, INCOME_CATEGORY_ID } from '#src/index.ts';
import { budget, category, schedule } from '#test/support/forecast.ts';

const saving = (fields: { rent?: number; saved?: boolean; bill?: number } = {}) =>
  forecast({
    today: '2026-12-21',
    months: 12,
    opening: 200_000,
    recurring: [
      schedule({
        id: 'Pay',
        isSalary: true,
        amount: 300_000,
        anchorDate: '2026-12-25',
        categoryId: INCOME_CATEGORY_ID,
      }),
      schedule({
        id: 'Rent',
        categoryId: 'rent',
        amount: -(fields.rent ?? 130_000),
        anchorDate: '2026-12-28',
      }),
      ...(fields.bill === undefined
        ? []
        : [
            schedule({
              id: 'Bill',
              amount: -fields.bill,
              anchorDate: '2026-12-23',
              frequency: 'once',
            }),
          ]),
    ],
    matches: [],
    budget: {
      groups: budget.groups,
      categories: [category({ id: 'rent', sortOrder: 1 }), category({ id: 'house', sortOrder: 2 })],
      targets:
        fields.saved === false
          ? []
          : [
              {
                categoryId: 'house',
                month: '2026-12',
                amount: 2_000_000,
                kind: 'custom',
                dueDate: '2027-12-15',
                repeat: false,
                mode: 'add',
              },
            ],
      assignments: [],
      transactions: [{ date: '2026-12-01', amount: 200_000, categoryId: INCOME_CATEGORY_ID }],
    },
    recent: [{ date: '2026-11-01', amount: 200_000 }],
  });

describe('forecast, saving for something later', () => {
  describe('saving for something a year away', () => {
    it('puts it away a month at a time, and never lists the £20,000', () => {
      const months = saving().months;

      expect(
        saving({ saved: false })
          .months.slice(1)
          .every((month) => month.growth === 170_000),
      ).toBe(true);
      expect(
        months.slice(1).every((month) => Math.abs((month.growth as number) - 16_154) <= 1),
      ).toBe(true);
      expect(months.slice(0, 2).map((month) => month.setAside)).toEqual([153_847, 307_694]);
      expect(months.at(-1)?.setAside).toBe(0);
      const shares = saving().events.filter((event) => event.kind === 'saving');
      expect(shares.map((event) => event.date.slice(8))).toEqual([
        '21',
        ...Array.from({ length: 12 }, () => '15'),
      ]);
      expect(shares.reduce((total, event) => total + event.amount, 0)).toBe(-2_000_000);
      expect(saving().events.some((event) => event.kind === 'target')).toBe(false);
    });

    it('says when bills would need what’s set aside, though the accounts aren’t empty', () => {
      const dips = saving({ bill: 100_000 });
      expect([dips.firstShortDay, dips.firstEmptyDay]).toEqual(['2026-12-23', null]);
      expect(dips.shortPayments.map((event) => event.name)).toEqual(['Bill']);
      expect(dips.days[2]).toEqual({ date: '2026-12-23', balance: -53_847, setAside: 153_847 });
    });
  });

  describe('says how much of a target is missing because of spending', () => {
    const weekly = { amount: 4000, kind: 'weekly', dueDate: '2026-12-05', unit: 'week' } as const;

    const spending = ({
      assigned,
      spent,
      fields = {},
    }: {
      assigned: Record<string, number>;
      spent: Record<string, number>;
      fields?: { today?: string; months?: number; income?: number };
    }) => {
      const total = Object.values(assigned).reduce((sum, amount) => sum + amount, 0);
      return forecast({
        today: fields.today ?? '2026-12-22',
        months: fields.months ?? 0,
        opening: 100_000,
        recurring: [],
        matches: [],
        budget: {
          groups: budget.groups,
          categories: [category({ id: 'food', sortOrder: 1 })],
          targets: [{ categoryId: 'food', month: '2026-01', mode: 'add', ...weekly }],
          assignments: Object.entries(assigned).map(([month, amount]) => ({
            month,
            categoryId: 'food',
            amount,
          })),
          transactions: [
            { date: '2026-01-01', amount: fields.income ?? total, categoryId: INCOME_CATEGORY_ID },
            ...Object.entries(spent).map(([month, amount]) => ({
              date: `${month}-02`,
              amount: -amount,
              categoryId: 'food',
            })),
          ],
        },
      });
    };
    const short = (result: ReturnType<typeof spending>) =>
      result.events.map((event) => [event.date, event.funded, event.alreadySpent] as const);

    it('when more has gone this month than the dates so far asked for', () => {
      const result = spending({ assigned: { '2026-12': 16_000 }, spent: { '2026-12': 15_000 } });
      expect(short(result)).toEqual([['2026-12-26', 1000, 3000]]);
      expect(result.months[0]).toMatchObject({ unfunded: 3000, alreadySpent: 3000 });
    });

    it('even when auto budget has covered the category being overspent', () => {
      expect(
        short(
          spending({
            assigned: { '2026-12': 16_000 },
            spent: { '2026-12': 18_000 },
            fields: { income: 18_000 },
          }),
        ),
      ).toEqual([['2026-12-26', 0, 4000]]);
    });

    it('but not when spending kept to the target and too little was assigned', () => {
      expect(
        short(spending({ assigned: { '2026-12': 12_000 }, spent: { '2026-12': 12_000 } })),
      ).toEqual([['2026-12-26', 0, 0]]);
    });

    it('and only as much as was spent, when some was never assigned', () => {
      expect(
        short(spending({ assigned: { '2026-12': 14_000 }, spent: { '2026-12': 14_000 } })),
      ).toEqual([['2026-12-26', 0, 2000]]);
    });

    it('counting it once, on the dates that go short, and never in later months', () => {
      const result = spending({
        assigned: { '2026-12': 16_000 },
        spent: { '2026-12': 14_000 },
        fields: { today: '2026-12-15', months: 1 },
      });
      expect(short(result).slice(0, 4)).toEqual([
        ['2026-12-19', 2000, 2000],
        ['2026-12-26', 0, 4000],
        ['2027-01-02', 0, 0],
        ['2027-01-09', 0, 0],
      ]);
      expect(result.months.map((month) => month.alreadySpent)).toEqual([6000, 0]);
    });
  });
});
