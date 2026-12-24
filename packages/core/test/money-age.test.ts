import { describe, expect, it } from 'vitest';
import { forecast, INCOME_CATEGORY_ID, MoneyAges, type BudgetInput, type Budgeted, type RecurringTransaction } from '../src/index.ts';

const schedule = (fields: Partial<RecurringTransaction> & { id: string }): RecurringTransaction => ({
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

describe('how old money is', () => {
  const lot = (date: string, amount: number, month = date.slice(0, 7), categoryId = 'food'): Budgeted => ({
    date,
    month,
    categoryId,
    amount,
  });
  /** How old £`amount` spent on `date` is, for each category's money, and how much of it is accounted for. */
  const age = (ages: MoneyAges, date: string, amount: number, onHand: number, categoryId = 'food') => {
    const spent = ages.spend(categoryId, date, amount, onHand);
    return [spent.amount, spent.amount && spent.pennyDays / spent.amount];
  };
  const of = (assigned: Record<string, number>, budgeted: Budgeted[] = [], today = '2026-12-20') =>
    new MoneyAges(
      Object.entries(assigned).map(([month, amount]) => ({ month, categoryId: 'food', amount })),
      budgeted,
      today,
    );

  it('goes by the days recorded, spending the oldest first', () => {
    const ages = of({ '2026-12': 300 }, [lot('2026-12-04', 100), lot('2026-12-14', 200)]);
    expect(age(ages, '2026-12-24', 100, 300)).toEqual([100, 20]);
    // Half of what's next is from the 14th, ten days on.
    expect(age(ages, '2026-12-24', 100, 200)).toEqual([100, 10]);
    expect(age(ages, '2026-12-25', 500, 100)).toEqual([100, 11]);
    expect(age(ages, '2026-12-25', 500, 0)).toEqual([0, 0]);
    expect(age(ages, '2026-12-25', 500, 0, 'other')).toEqual([0, 0]);
  });

  it('averages money budgeted on different days by how much there is of each', () => {
    const ages = of({ '2026-12': 400 }, [lot('2026-12-04', 100), lot('2026-12-14', 300)]);
    expect(age(ages, '2026-12-24', 400, 400)).toEqual([400, 12.5]);
  });

  it('dates what wasn’t recorded from the 1st of its month, or the first record for it, or today', () => {
    expect(age(of({ '2026-12': 100 }), '2026-12-21', 100, 100)).toEqual([100, 20]);
    expect(age(of({ '2026-12': 200 }, [lot('2026-11-21', 100, '2026-12')]), '2026-12-21', 200, 200)).toEqual([200, 30]);
    expect(age(of({ '2027-01': 100 }), '2027-01-02', 100, 100)).toEqual([100, 13]);
  });

  it('takes money back out newest first, as recorded and as it goes', () => {
    const ages = of({ '2026-12': 150 }, [lot('2026-12-01', 100), lot('2026-12-10', 100), lot('2026-12-12', -50)]);
    ages.budget('food', { month: '2026-12', date: '2026-12-15', amount: -50 });
    expect(age(ages, '2026-12-21', 500, 100)).toEqual([100, 20]);
    // Less is assigned than was recorded, so only the newest of it is left.
    expect(age(of({ '2026-12': 50 }, [lot('2026-12-01', 100), lot('2026-12-11', 50)]), '2026-12-21', 50, 50)).toEqual([50, 10]);
    // A month left with less than nothing took it from the months before.
    expect(age(of({ '2026-11': 100, '2026-12': -40 }), '2026-12-01', 100, 60)).toEqual([60, 30]);
  });

  it('leaves money budgeted for a month to come alone until then', () => {
    const ages = of({ '2026-12': 100, '2027-01': 100 }, [lot('2026-12-15', 100, '2027-01')]);
    expect(age(ages, '2026-12-31', 200, 100)).toEqual([100, 30]);
    expect(age(ages, '2027-01-01', 200, 100)).toEqual([100, 17]);
  });

  it('counts whatever has gone already as the oldest', () => {
    const ages = of({ '2026-11': 100, '2026-12': 100 });
    expect(age(ages, '2026-12-11', 50, 50)).toEqual([50, 10]);
  });
});

describe('how old the money for each payment in the forecast is', () => {
  const category = (id: string) => ({ id, groupId: 'g1', name: id, sortOrder: 0, hidden: false, potId: null });
  const budget: BudgetInput = {
    groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
    categories: ['food', 'rent', 'car', 'gym'].map(category),
    targets: [
      { categoryId: 'food', month: '2026-12', amount: 4000, kind: 'weekly', dueDate: '2026-12-18', unit: 'week', mode: 'add' },
      { categoryId: 'car', month: '2026-12', amount: 30000, kind: 'custom', dueDate: '2027-02-27', repeat: false, mode: 'add' },
    ],
    assignments: [{ month: '2026-12', categoryId: 'food', amount: 4000 }],
    transactions: [{ date: '2026-12-01', amount: 4000, categoryId: INCOME_CATEGORY_ID }],
  };
  const result = forecast({
    today: '2026-12-16',
    months: 1,
    opening: 4000,
    recurring: [
      schedule({ id: 'Pay', isSalary: true, amount: 200000, anchorDate: '2026-12-22', categoryId: INCOME_CATEGORY_ID }),
      schedule({ id: 'Rent', categoryId: 'rent', amount: -80000, anchorDate: '2026-12-28' }),
      schedule({ id: 'Overpaid', categoryId: INCOME_CATEGORY_ID, amount: -500, anchorDate: '2026-12-29' }),
      schedule({ id: 'Netflix', amount: -1000, anchorDate: '2026-12-30' }),
    ],
    matches: [],
    budget,
    budgeted: [{ date: '2026-12-08', month: '2026-12', categoryId: 'food', amount: 4000 }],
  });
  const ageOf = (name: string, date: string) => result.events.find((event) => event.name === name && event.date === date)?.age;

  it('is the days since auto budget shares out the income it comes from, or it was budgeted before today', () => {
    expect(ageOf('food', '2026-12-18')).toBe(10);
    expect(ageOf('food', '2026-12-25')).toBe(3);
    expect(ageOf('Rent', '2026-12-28')).toBe(6);
    // Money put away counts as spent then.
    expect(ageOf('car', '2026-12-27')).toBe(5);
  });

  it('isn’t known for money in, or payments with no category or from Ready to Assign', () => {
    expect(ageOf('Pay', '2026-12-22')).toBeNull();
    expect(ageOf('Netflix', '2026-12-30')).toBeNull();
    expect(ageOf('Overpaid', '2026-12-29')).toBeNull();
  });
});
