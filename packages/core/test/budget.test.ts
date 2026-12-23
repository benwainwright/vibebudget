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

  it('takes overspending out of the next month only, even when that month is fully assigned', () => {
    const data = input({
      transactions: [salary('2026-12-01', 20000), spend('2026-12-20', 'games', 8000)],
      assignments: [
        { month: '2026-12', categoryId: 'games', amount: 5000 },
        { month: '2027-01', categoryId: 'rent', amount: 15000 },
      ],
    });
    expect(computeBudget(data, '2026-12').readyToAssign).toBe(0);
    expect(computeBudget(data, '2027-01')).toMatchObject({ readyToAssign: -3000, overspentLastMonth: 3000 });
    // It stays taken out of the months after.
    expect(computeBudget(data, '2027-02')).toMatchObject({ readyToAssign: -3000, overspentLastMonth: 0 });
    // Covering it from Ready to Assign takes it out of this month's instead.
    const covered = { ...data, assignments: [...data.assignments, { month: '2026-12', categoryId: 'games', amount: 3000 }] };
    expect(computeBudget(covered, '2026-12').readyToAssign).toBe(-3000);
    expect(computeBudget(covered, '2027-01')).toMatchObject({ readyToAssign: -3000, overspentLastMonth: 0 });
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

describe('what a longer target will likely ask of a month still to come', () => {
  const yearly = {
    kind: 'yearly' as const,
    mode: 'refill' as const,
    amount: 10000,
    dueDate: '2027-04-01',
    repeat: true,
    every: 1,
    unit: 'year' as const,
  };
  const rent = (overrides: Partial<BudgetInput>, month: string, current = '2026-12') =>
    computeBudget(input(overrides), month, current)
      .groups.flatMap((group) => group.categories)
      .find((category) => category.id === 'rent');
  const target = { ...yearly, categoryId: 'rent', month: '2026-12' };
  const twenty = [{ month: '2026-12', categoryId: 'rent', amount: 2000 }];

  it('takes the months before to have met the target, and its money to be spent when due', () => {
    // £20 saved and nothing more until November leaves £80 over six months; on track it's a twelfth.
    expect(rent({ targets: [target], assignments: twenty }, '2027-11')).toMatchObject({ target: 1334, targetLikely: 833 });
    // Before it's first due: £100 over December to April, a month at a time.
    expect(rent({ targets: [target], assignments: twenty }, '2027-01')).toMatchObject({ target: 2000, targetLikely: 2000 });
    expect(rent({ targets: [target], assignments: twenty }, '2027-03')).toMatchObject({ target: 4000, targetLikely: 2000 });
    expect(rent({ targets: [target], assignments: twenty }, '2027-05')).toMatchObject({ targetLikely: 834 });
  });

  it('works the same for money set aside', () => {
    const targets = [{ ...target, mode: 'add' as const }];
    expect(rent({ targets }, '2027-11')).toMatchObject({ target: 1667, targetLikely: 833 });
    // More already assigned ahead leaves less for later.
    const assignments = [{ month: '2027-05', categoryId: 'rent', amount: 7000 }];
    expect(rent({ targets, assignments }, '2027-06')).toMatchObject({ targetLikely: 273 });
  });

  it('counts what was left over going into this month, and this month’s spending', () => {
    const assignments = [{ month: '2026-11', categoryId: 'rent', amount: 6000 }];
    expect(rent({ targets: [target], assignments }, '2027-01')).toMatchObject({ targetLikely: 800 });
    const transactions = [spend('2026-12-05', 'rent', 4000)];
    expect(rent({ targets: [target], assignments, transactions }, '2027-01')).toMatchObject({ targetLikely: 1800 });
  });

  it('doesn’t take what was already spent off twice in the month it’s due', () => {
    const assignments = [{ month: '2027-03', categoryId: 'rent', amount: 12000 }];
    const transactions = [spend('2027-04-01', 'rent', 10000)];
    // £20 more than it needed stays towards the next one.
    expect(rent({ targets: [target], assignments, transactions }, '2027-05', '2027-04')).toMatchObject({ targetLikely: 667 });
  });

  it('allows for snoozed months, and months before the target was set', () => {
    const snoozes = [{ categoryId: 'rent', month: '2027-01' }];
    expect(rent({ targets: [target], snoozes }, '2027-02')).toMatchObject({ targetLikely: 2500 });
    expect(rent({ targets: [{ ...target, month: '2027-02' }] }, '2027-03')).toMatchObject({ targetLikely: 3333 });
  });

  it('is left out for this month, months gone by and shorter targets', () => {
    expect(rent({ targets: [target] }, '2026-12')?.targetLikely).toBeNull();
    expect(rent({ targets: [target] }, '2026-12', '2027-01')?.targetLikely).toBeNull();
    expect(rent({ targets: [{ categoryId: 'rent', month: '2026-12', amount: 5000 }] }, '2027-02')?.targetLikely).toBeNull();
    expect(rent({}, '2027-02')?.targetLikely).toBeNull();
  });
});
