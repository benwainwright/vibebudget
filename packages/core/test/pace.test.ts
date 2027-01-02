import { describe, expect, it } from 'bun:test';
import { computeBudget, type EverydaySpending, listCategoryPaces, type RecurringTransaction } from '#src/index.ts';
import { simpleBudget, simpleSchedule } from './support/fixtures.ts';

const MONTH = '2027-01';

const spend = (spent: number, fields: Partial<EverydaySpending> = {}): EverydaySpending => ({
  month: MONTH,
  categoryId: 'food',
  spent,
  purchases: 4,
  ...fields,
});

const usual = (spent: number, categoryId = 'food') => ['2026-10', '2026-11', '2026-12'].map((month) => spend(spent, { month, categoryId }));

const bill = (id: string, anchorDate: string) => simpleSchedule(id, { frequency: 'once', categoryId: 'food', amount: -10_000, anchorDate });

const budgetOf = (available: Record<string, number>) => {
  const assignments = Object.entries(available).map(([categoryId, amount]) => ({ month: MONTH, categoryId, amount }));
  const input = simpleBudget({ ids: Object.keys(available), assignments });
  return computeBudget({ input, month: MONTH });
};

interface PacesInput {
  available: Record<string, number>;
  spending: EverydaySpending[];
  today?: string;
  recurring?: RecurringTransaction[];
  atRisk?: string[];
}

const findPaces = ({ available, spending, today = '2027-01-12', recurring = [], atRisk = [] }: PacesInput) =>
  listCategoryPaces({
    budget: budgetOf(available),
    recurring,
    matches: [],
    period: { from: '2027-01-05', to: '2027-02-04', fromPay: true },
    today,
    spending,
    billsAtRisk: atRisk.map((categoryId) => ({ categoryId })),
  });

describe('listCategoryPaces', () => {
  it('says when a category is likely to run out, from this month’s spending and the usual', () => {
    expect(findPaces({ available: { food: 17_200 }, spending: [spend(22_800), ...usual(42_000)] })).toEqual([
      { categoryId: 'food', name: 'food', left: 17_200, isAfterBills: false, perDay: 905, short: 12_600, runsOutOn: '2027-01-23' },
    ]);
  });

  it('says a category is on track when it’s likely to last', () => {
    expect(findPaces({ available: { food: 40_000 }, spending: [spend(10_000), ...usual(42_000)] })).toMatchObject([
      { categoryId: 'food', short: 0, runsOutOn: null },
    ]);
  });

  it('says nothing when it’s too close to call', () => {
    expect(findPaces({ available: { food: 25_000 }, spending: [spend(22_800), ...usual(42_000)] })).toEqual([]);
    expect(findPaces({ available: { food: 100 }, spending: [spend(600), ...usual(900)] })).toEqual([]);
  });

  it('says nothing after only a few purchases', () => {
    expect(findPaces({ available: { food: 1000 }, spending: [spend(30_000, { purchases: 3 }), ...usual(42_000)] })).toEqual([]);
    expect(findPaces({ available: { food: 1000 }, spending: usual(42_000) })).toEqual([]);
    expect(findPaces({ available: { food: 1000 }, spending: [] })).toEqual([]);
  });

  it('adds up purchases from whole and split payments', () => {
    const halves = [spend(11_400, { purchases: 2 }), spend(11_400, { purchases: 2 })];
    expect(findPaces({ available: { food: 17_200 }, spending: [...halves, ...usual(42_000)] })).toMatchObject([
      { runsOutOn: '2027-01-23' },
    ]);
  });

  it('goes by this month alone for a category with no earlier spending', () => {
    expect(findPaces({ available: { food: 5000 }, spending: [spend(12_000)] })).toMatchObject([{ short: 14_000, runsOutOn: '2027-01-18' }]);
  });

  it('averages only the months since a category was first spent from', () => {
    const spending = [spend(22_800), spend(42_000, { month: '2026-12' })];
    expect(findPaces({ available: { food: 17_200 }, spending })).toMatchObject([{ runsOutOn: '2027-01-23' }]);
  });

  it('treats more refunds than spending as no spending', () => {
    expect(findPaces({ available: { food: 5000 }, spending: [spend(-500), ...usual(-900)] })).toMatchObject([{ runsOutOn: null }]);
  });

  it('keeps back what bills due by the end of the month need, but not later ones', () => {
    const recurring = [bill('early', '2027-01-02'), bill('box', '2027-01-20'), bill('next', '2027-02-02')];
    expect(findPaces({ available: { food: 37_200 }, spending: [spend(22_800), ...usual(42_000)], recurring })).toMatchObject([
      { left: 17_200, isAfterBills: true, runsOutOn: '2027-01-23' },
    ]);
  });

  it('leaves out categories that are empty, overspent or warned of for their bills', () => {
    const spending = ['empty', 'over', 'risky'].flatMap((categoryId) => [spend(22_800, { categoryId }), ...usual(42_000, categoryId)]);
    expect(findPaces({ available: { empty: 0, over: -100, risky: 17_200 }, spending, atRisk: ['risky'] })).toEqual([]);
  });

  it('lists the soonest to run out first, then by name, with those on track last', () => {
    const available = { well: 90_000, fine: 90_000, later: 17_200, books: 2000, art: 2000 };
    const spending = Object.keys(available).flatMap((categoryId) => [spend(22_800, { categoryId }), ...usual(42_000, categoryId)]);
    const paces = findPaces({ available, spending });
    expect(paces.map(({ name }) => name)).toEqual(['art', 'books', 'later', 'fine', 'well']);
  });

  it('has nothing to say on the last day of the month', () => {
    expect(findPaces({ available: { food: 100 }, spending: [spend(90_000)], today: '2027-01-31' })).toEqual([]);
  });
});
