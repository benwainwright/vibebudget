import { describe, expect, it } from 'vitest';
import {
  type Budgeted,
  type BudgetInput,
  forecast,
  INCOME_CATEGORY_ID,
  MoneyAges,
  type RecurringTransaction,
} from '#src/index.ts';
import { today } from './support/fixtures.ts';

const schedule = (
  fields: Partial<RecurringTransaction> & { id: string },
): RecurringTransaction => ({
  name: fields.id,
  nextDate: null,
  frequency: 'monthly',
  categoryId: null,
  query: '',
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...fields,
});

const lot = ({
  date,
  amount,
  month = date.slice(0, 7),
}: {
  date: string;
  amount: number;
  month?: string;
}): Budgeted => ({
  date,
  month,
  categoryId: 'food',
  amount,
});

const age = ({
  ages,
  date,
  amount,
  onHand,
  categoryId = 'food',
}: {
  ages: MoneyAges;
  date: string;
  amount: number;
  onHand: number;
  categoryId?: string;
}) => {
  const spent = ages.spend({ categoryId, date, amount, onHand });
  return [spent.amount, spent.amount === 0 ? 0 : spent.pennyDays / spent.amount];
};

const of = ({
  assigned,
  budgeted = [],
}: {
  assigned: Record<string, number>;
  budgeted?: Budgeted[];
}) =>
  new MoneyAges({
    assignments: Object.entries(assigned).map(([month, amount]) => ({
      month,
      categoryId: 'food',
      amount,
    })),
    budgeted,
    today: '2026-12-20',
  });

describe('how old money is', () => {
  it('goes by the days recorded, spending the oldest first', () => {
    const ages = of({
      assigned: { '2026-12': 300 },
      budgeted: [
        lot({ date: '2026-12-04', amount: 100 }),
        lot({ date: '2026-12-14', amount: 200 }),
      ],
    });
    expect(age({ ages, date: '2026-12-24', amount: 100, onHand: 300 })).toEqual([100, 20]);

    expect(age({ ages, date: '2026-12-24', amount: 100, onHand: 200 })).toEqual([100, 10]);
    expect(age({ ages, date: '2026-12-25', amount: 500, onHand: 100 })).toEqual([100, 11]);
    expect(age({ ages, date: '2026-12-25', amount: 500, onHand: 0 })).toEqual([0, 0]);
    expect(age({ ages, date: '2026-12-25', amount: 500, onHand: 0, categoryId: 'other' })).toEqual([
      0, 0,
    ]);
  });

  it('averages money budgeted on different days by how much there is of each', () => {
    const ages = of({
      assigned: { '2026-12': 400 },
      budgeted: [
        lot({ date: '2026-12-04', amount: 100 }),
        lot({ date: '2026-12-14', amount: 300 }),
      ],
    });
    expect(age({ ages, date: '2026-12-24', amount: 400, onHand: 400 })).toEqual([400, 12.5]);
  });

  it('dates what wasn’t recorded from the 1st of its month, or the first record for it, or today', () => {
    expect(
      age({
        ages: of({ assigned: { '2026-12': 100 } }),
        date: '2026-12-21',
        amount: 100,
        onHand: 100,
      }),
    ).toEqual([100, 20]);
    const early = of({
      assigned: { '2026-12': 200 },
      budgeted: [lot({ date: '2026-11-21', amount: 100, month: '2026-12' })],
    });
    expect(age({ ages: early, date: '2026-12-21', amount: 200, onHand: 200 })).toEqual([200, 30]);
    expect(
      age({
        ages: of({ assigned: { '2027-01': 100 } }),
        date: '2027-01-02',
        amount: 100,
        onHand: 100,
      }),
    ).toEqual([100, 13]);
  });

  it('takes money back out newest first, as recorded and as it goes', () => {
    const ages = of({
      assigned: { '2026-12': 150 },
      budgeted: [
        lot({ date: '2026-12-01', amount: 100 }),
        lot({ date: '2026-12-10', amount: 100 }),
        lot({ date: '2026-12-12', amount: -50 }),
      ],
    });
    ages.budget('food', { month: '2026-12', date: '2026-12-15', amount: -50 });
    expect(age({ ages, date: '2026-12-21', amount: 500, onHand: 100 })).toEqual([100, 20]);

    const less = of({
      assigned: { '2026-12': 50 },
      budgeted: [lot({ date: '2026-12-01', amount: 100 }), lot({ date: '2026-12-11', amount: 50 })],
    });
    expect(age({ ages: less, date: '2026-12-21', amount: 50, onHand: 50 })).toEqual([50, 10]);

    expect(
      age({
        ages: of({ assigned: { '2026-11': 100, '2026-12': -40 } }),
        date: '2026-12-01',
        amount: 100,
        onHand: 60,
      }),
    ).toEqual([60, 30]);
  });

  it('leaves money budgeted for a month to come alone until then', () => {
    const ages = of({
      assigned: { '2026-12': 100, '2027-01': 100 },
      budgeted: [lot({ date: '2026-12-15', amount: 100, month: '2027-01' })],
    });
    expect(age({ ages, date: '2026-12-31', amount: 200, onHand: 100 })).toEqual([100, 30]);
    expect(age({ ages, date: '2027-01-01', amount: 200, onHand: 100 })).toEqual([100, 17]);
  });

  it('counts whatever has gone already as the oldest', () => {
    const ages = of({ assigned: { '2026-11': 100, '2026-12': 100 } });
    expect(age({ ages, date: '2026-12-11', amount: 50, onHand: 50 })).toEqual([50, 10]);
  });
});

const category = (id: string) => ({
  id,
  groupId: 'g1',
  name: id,
  sortOrder: 0,
  hidden: false,
  potId: null,
});

describe('how old the money for each payment in the forecast is', () => {
  const budget: BudgetInput = {
    groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
    categories: ['food', 'rent', 'car', 'gym'].map((id) => category(id)),
    targets: [
      {
        categoryId: 'food',
        month: '2026-12',
        amount: 4000,
        kind: 'weekly',
        dueDate: '2026-12-18',
        unit: 'week',
        mode: 'add',
      },
      {
        categoryId: 'car',
        month: '2026-12',
        amount: 30_000,
        kind: 'custom',
        dueDate: '2027-02-27',
        repeat: false,
        mode: 'add',
      },
    ],
    assignments: [{ month: '2026-12', categoryId: 'food', amount: 4000 }],
    transactions: [{ date: '2026-12-01', amount: 4000, categoryId: INCOME_CATEGORY_ID }],
  };
  const result = forecast({
    today: '2026-12-16',
    months: 1,
    opening: 4000,
    recurring: [
      schedule({
        id: 'Pay',
        isSalary: true,
        amount: 200_000,
        anchorDate: '2026-12-22',
        categoryId: INCOME_CATEGORY_ID,
      }),
      schedule({ id: 'Rent', categoryId: 'rent', amount: -80_000, anchorDate: '2026-12-28' }),
      schedule({
        id: 'Overpaid',
        categoryId: INCOME_CATEGORY_ID,
        amount: -500,
        anchorDate: '2026-12-29',
      }),
      schedule({ id: 'Netflix', amount: -1000, anchorDate: '2026-12-30' }),
    ],
    matches: [],
    budget,
    budgeted: [{ date: '2026-12-08', month: '2026-12', categoryId: 'food', amount: 4000 }],
  });
  const ageOf = (name: string, date: string) =>
    result.events.find((event) => event.name === name && event.date === date)?.age;

  it('is the days since auto budget shares out the income it comes from, or it was budgeted before today', () => {
    expect(ageOf('food', '2026-12-18')).toBe(10);
    expect(ageOf('food', '2026-12-25')).toBe(3);
    expect(ageOf('Rent', '2026-12-28')).toBe(6);

    expect(ageOf('car', '2026-12-27')).toBe(5);
  });

  it('isn’t known for money in, or payments with no category or from Ready to Assign', () => {
    expect(ageOf('Pay', '2026-12-22')).toBeNull();
    expect(ageOf('Netflix', '2026-12-30')).toBeNull();
    expect(ageOf('Overpaid', '2026-12-29')).toBeNull();
  });
});

describe('how old money is, by month and date', () => {
  it('takes months in order, and the oldest by date first, however they were recorded', () => {
    const ages = new MoneyAges({
      assignments: [
        { month: '2026-12', categoryId: 'a', amount: -50 },
        { month: '2026-11', categoryId: 'a', amount: 100 },
      ],
      budgeted: [],
      today,
    });

    expect(
      ages.spend({ categoryId: 'a', date: '2026-12-01', amount: 100, onHand: 100 }).amount,
    ).toBe(50);

    const later = new MoneyAges({ assignments: [], budgeted: [], today });
    later.budget('a', { month: '2026-12', date: '2026-12-10', amount: 100 });
    later.budget('a', { month: '2026-11', date: '2026-11-30', amount: 100 });
    expect(later.spend({ categoryId: 'a', date: '2026-12-20', amount: 100, onHand: 200 })).toEqual({
      amount: 100,
      pennyDays: 2000,
    });

    expect(later.spend({ categoryId: 'a', date: '2026-12-20', amount: 500, onHand: 100 })).toEqual({
      amount: 100,
      pennyDays: 1000,
    });
  });

  it('takes money back only from its own month and earlier ones', () => {
    const ages = new MoneyAges({ assignments: [], budgeted: [], today });
    ages.budget('a', { month: '2026-12', date: '2026-12-01', amount: 100 });
    ages.budget('a', { month: '2027-01', date: '2026-12-02', amount: 100 });
    ages.budget('a', { month: '2026-12', date: '2026-12-03', amount: -60 });
    expect(
      ages.spend({ categoryId: 'a', date: '2026-12-31', amount: 500, onHand: 100 }).amount,
    ).toBe(40);
    expect(
      ages.spend({ categoryId: 'a', date: '2027-01-01', amount: 500, onHand: 100 }).amount,
    ).toBe(100);
  });

  it('dates only what wasn’t recorded from the 1st', () => {
    const ages = new MoneyAges({
      assignments: [{ month: '2026-12', categoryId: 'a', amount: 300 }],
      budgeted: [{ month: '2026-12', categoryId: 'a', date: '2026-12-11', amount: 100 }],
      today,
    });
    expect(ages.spend({ categoryId: 'a', date: '2026-12-21', amount: 300, onHand: 300 })).toEqual({
      amount: 300,
      pennyDays: 200 * 20 + 100 * 10,
    });
  });
});
