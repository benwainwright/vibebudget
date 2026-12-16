import { describe, expect, it } from 'vitest';
import {
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  computeBudget,
  type BudgetInput,
  type Category,
  type CategoryGroup,
} from '../src/index.ts';

const groups: CategoryGroup[] = [
  { id: 'g-bills', name: 'Bills', sortOrder: 1, potId: null },
  { id: 'g-fun', name: 'Fun', sortOrder: 2, potId: null },
  { id: 'g-alpha', name: 'Alpha', sortOrder: 2, potId: null },
];

const categories: Category[] = [
  { id: 'rent', groupId: 'g-bills', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
  { id: 'power', groupId: 'g-bills', name: 'Power', sortOrder: 2, hidden: false, potId: null },
  { id: 'water', groupId: 'g-bills', name: 'Water', sortOrder: 2, hidden: true, potId: null },
  { id: 'games', groupId: 'g-fun', name: 'Games', sortOrder: 1, hidden: false, potId: null },
];

function input(overrides: Partial<BudgetInput> = {}): BudgetInput {
  return { groups, categories, assignments: [], transactions: [], targets: [], ...overrides };
}

const salary = (date: string, amount: number) => ({ date, amount, categoryId: INCOME_CATEGORY_ID });
const spend = (date: string, categoryId: string | null, amount: number) => ({ date, amount: -amount, categoryId });

describe('computeBudget', () => {
  it('returns an empty month when there is no data', () => {
    const month = computeBudget(input({ groups: [], categories: [] }), '2026-12');
    expect(month).toEqual({
      month: '2026-12',
      readyToAssign: 0,
      income: 0,
      assigned: 0,
      activity: 0,
      available: 0,
      overspentLastMonth: 0,
      uncategorised: 0,
      groups: [],
    });
  });

  it('puts income into Ready to Assign until it is assigned', () => {
    const month = computeBudget(
      input({
        transactions: [salary('2026-12-01', 300000)],
        assignments: [
          { month: '2026-12', categoryId: 'rent', amount: 120000 },
          { month: '2026-12', categoryId: 'games', amount: 5000 },
        ],
      }),
      '2026-12',
    );
    expect(month.income).toBe(300000);
    expect(month.assigned).toBe(125000);
    expect(month.readyToAssign).toBe(175000);
  });

  it('orders groups and categories by sort order then name', () => {
    const month = computeBudget(input(), '2026-12');
    expect(month.groups.map((group) => group.name)).toEqual(['Bills', 'Alpha', 'Fun']);
    expect(month.groups[0]?.categories.map((category) => category.name)).toEqual(['Rent', 'Power', 'Water']);
    expect(month.groups[0]?.categories[2]?.hidden).toBe(true);
  });

  it('tracks activity and available per category and group', () => {
    const month = computeBudget(
      input({
        transactions: [salary('2026-12-01', 200000), spend('2026-12-03', 'rent', 100000), spend('2026-12-09', 'power', 4000)],
        assignments: [
          { month: '2026-12', categoryId: 'rent', amount: 100000 },
          { month: '2026-12', categoryId: 'power', amount: 6000 },
        ],
      }),
      '2026-12',
    );
    const bills = month.groups[0];
    expect(bills).toMatchObject({ assigned: 106000, activity: -104000, available: 2000 });
    expect(bills?.categories[1]).toMatchObject({ id: 'power', assigned: 6000, activity: -4000, available: 2000 });
    expect(month).toMatchObject({ assigned: 106000, activity: -104000, available: 2000, readyToAssign: 94000 });
  });

  it('rolls positive balances over to the next month', () => {
    const data = input({
      transactions: [salary('2026-11-01', 50000), spend('2026-12-05', 'games', 3000)],
      assignments: [{ month: '2026-11', categoryId: 'games', amount: 10000 }],
    });
    const december = computeBudget(data, '2026-12');
    const games = december.groups[2]?.categories[0];
    expect(games).toMatchObject({ assigned: 0, activity: -3000, available: 7000 });
    expect(december.readyToAssign).toBe(40000);
    expect(december.overspentLastMonth).toBe(0);
  });

  it('takes overspending out of next month Ready to Assign and resets the category', () => {
    const data = input({
      transactions: [salary('2026-11-01', 50000), spend('2026-11-20', 'games', 8000)],
      assignments: [{ month: '2026-11', categoryId: 'games', amount: 5000 }],
    });
    const november = computeBudget(data, '2026-11');
    expect(november.groups[2]?.categories[0]?.available).toBe(-3000);
    expect(november.readyToAssign).toBe(45000);

    const december = computeBudget(data, '2026-12');
    expect(december.groups[2]?.categories[0]?.available).toBe(0);
    expect(december.overspentLastMonth).toBe(3000);
    expect(december.readyToAssign).toBe(42000);
  });

  it('accounts for money already assigned in future months', () => {
    const data = input({
      transactions: [salary('2026-12-01', 10000)],
      assignments: [{ month: '2027-01', categoryId: 'rent', amount: 10000 }],
    });
    expect(computeBudget(data, '2026-12').readyToAssign).toBe(0);
    expect(computeBudget(data, '2027-01').readyToAssign).toBe(0);
  });

  it('does not count future income in earlier months', () => {
    const data = input({ transactions: [salary('2027-01-01', 10000)] });
    expect(computeBudget(data, '2026-12').readyToAssign).toBe(0);
    expect(computeBudget(data, '2027-01').readyToAssign).toBe(10000);
  });

  it('ignores unknown categories, and counts uncategorised transactions and transfers', () => {
    const month = computeBudget(
      input({
        transactions: [
          { date: '2026-12-01', amount: -5000, categoryId: TRANSFER_CATEGORY_ID },
          spend('2026-12-02', 'deleted-category', 1000),
          spend('2026-12-03', null, 1000),
          spend('2026-12-04', null, 2000),
          spend('2026-11-04', null, 2000),
        ],
        assignments: [{ month: '2026-12', categoryId: 'deleted-category', amount: 500 }],
      }),
      '2026-12',
    );
    expect(month.activity).toBe(0);
    expect(month.assigned).toBe(0);
    expect(month.uncategorised).toBe(2);
    // Uncategorised spending has already left the account, so there's that much less to assign;
    // so has a transfer with no other side in the budget, to an account outside it.
    expect(month.readyToAssign).toBe(-10000);
  });

  it('counts uncategorised money in and out against Ready to Assign until it has a category', () => {
    const before = computeBudget(
      input({
        transactions: [salary('2026-12-01', 10000), spend('2026-12-02', null, 3000), { date: '2026-12-03', amount: 500, categoryId: null }],
      }),
      '2026-12',
    );
    expect(before.readyToAssign).toBe(7500);
    expect(before.income).toBe(10000);
    const after = computeBudget(
      input({ transactions: [salary('2026-12-01', 10000), spend('2026-12-02', 'games', 3000), salary('2026-12-03', 500)] }),
      '2026-12',
    );
    // Categorised, the spending is that category's overspending instead, which comes out of next month.
    expect(after.readyToAssign).toBe(10500);
    expect(
      computeBudget(input({ transactions: [salary('2026-12-01', 10000), spend('2026-12-02', 'games', 3000)] }), '2027-01').readyToAssign,
    ).toBe(7000);
  });

  it('supports negative assignments (moving money back)', () => {
    const month = computeBudget(
      input({
        transactions: [salary('2026-10-01', 10000)],
        assignments: [
          { month: '2026-10', categoryId: 'rent', amount: 8000 },
          { month: '2026-11', categoryId: 'rent', amount: -3000 },
        ],
      }),
      '2026-11',
    );
    expect(month.groups[0]?.categories[0]?.available).toBe(5000);
    expect(month.readyToAssign).toBe(5000);
  });
});
