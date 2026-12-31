import { describe, expect, it } from 'bun:test';
import { computeBudget, INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '#src/index.ts';
import { input, spend } from '#test/support/budget.ts';
import { category, simpleBudget } from '#test/support/fixtures.ts';

const salary = (date: string, amount: number) => ({ date, amount, categoryId: INCOME_CATEGORY_ID });

describe('computeBudget', () => {
  it('returns an empty month when there is no data', () => {
    const month = computeBudget({ input: input({ groups: [], categories: [] }), month: '2026-12' });
    expect(month).toEqual({
      month: '2026-12',
      readyToAssign: 0,
      income: 0,
      assigned: 0,
      activity: 0,
      cashActivity: 0,
      cashSetAside: 0,
      available: 0,
      overspentLastMonth: 0,
      overspentEarlier: 0,
      uncategorised: 0,
      groups: [],
    });
  });

  it('puts income into Ready to Assign until it is assigned', () => {
    const month = computeBudget({
      input: input({
        transactions: [salary('2026-12-01', 300_000)],
        assignments: [
          { month: '2026-12', categoryId: 'rent', amount: 120_000 },
          { month: '2026-12', categoryId: 'games', amount: 5000 },
        ],
      }),
      month: '2026-12',
    });
    expect(month.income).toBe(300_000);
    expect(month.assigned).toBe(125_000);
    expect(month.readyToAssign).toBe(175_000);
  });

  it('orders groups and categories by sort order then name', () => {
    const month = computeBudget({ input: input(), month: '2026-12' });
    expect(month.groups.map((group) => group.name)).toEqual(['Bills', 'Alpha', 'Fun']);
    expect(month.groups[0]?.categories.map((category) => category.name)).toEqual(['Rent', 'Power', 'Water']);
    expect(month.groups[0]?.categories[2]?.hidden).toBe(true);
  });

  it('tracks activity and available per category and group', () => {
    const month = computeBudget({
      input: input({
        transactions: [
          salary('2026-12-01', 200_000),
          spend({ date: '2026-12-03', categoryId: 'rent', amount: 100_000 }),
          spend({ date: '2026-12-09', categoryId: 'power', amount: 4000 }),
        ],
        assignments: [
          { month: '2026-12', categoryId: 'rent', amount: 100_000 },
          { month: '2026-12', categoryId: 'power', amount: 6000 },
        ],
      }),
      month: '2026-12',
    });
    const bills = month.groups[0];
    expect(bills).toMatchObject({ assigned: 106_000, activity: -104_000, available: 2000 });
    expect(bills?.categories[1]).toMatchObject({ id: 'power', assigned: 6000, activity: -4000, available: 2000 });
    expect(month).toMatchObject({ assigned: 106_000, activity: -104_000, available: 2000, readyToAssign: 94_000 });
  });

  it('rolls positive balances over to the next month', () => {
    const data = input({
      transactions: [salary('2026-11-01', 50_000), spend({ date: '2026-12-05', categoryId: 'games', amount: 3000 })],
      assignments: [{ month: '2026-11', categoryId: 'games', amount: 10_000 }],
    });
    const december = computeBudget({ input: data, month: '2026-12' });
    const games = december.groups[2]?.categories[0];
    expect(games).toMatchObject({ assigned: 0, activity: -3000, available: 7000 });
    expect(december.readyToAssign).toBe(40_000);
    expect(december.overspentLastMonth).toBe(0);
  });

  it('takes overspending out of next month Ready to Assign and resets the category', () => {
    const data = input({
      transactions: [salary('2026-11-01', 50_000), spend({ date: '2026-11-20', categoryId: 'games', amount: 8000 })],
      assignments: [{ month: '2026-11', categoryId: 'games', amount: 5000 }],
    });
    const november = computeBudget({ input: data, month: '2026-11' });
    expect(november.groups[2]?.categories[0]?.available).toBe(-3000);
    expect(november.readyToAssign).toBe(45_000);

    const december = computeBudget({ input: data, month: '2026-12' });
    expect(december.groups[2]?.categories[0]?.available).toBe(0);
    expect(december.overspentLastMonth).toBe(3000);
    expect(december.readyToAssign).toBe(42_000);
  });

  it('accounts for money already assigned in future months', () => {
    const data = input({
      transactions: [salary('2026-12-01', 10_000)],
      assignments: [{ month: '2027-01', categoryId: 'rent', amount: 10_000 }],
    });
    expect(computeBudget({ input: data, month: '2026-12' }).readyToAssign).toBe(0);
    expect(computeBudget({ input: data, month: '2027-01' }).readyToAssign).toBe(0);
  });

  it('takes overspending out of the next month only, even when that month is fully assigned', () => {
    const data = input({
      transactions: [salary('2026-12-01', 20_000), spend({ date: '2026-12-20', categoryId: 'games', amount: 8000 })],
      assignments: [
        { month: '2026-12', categoryId: 'games', amount: 5000 },
        { month: '2027-01', categoryId: 'rent', amount: 15_000 },
      ],
    });
    expect(computeBudget({ input: data, month: '2026-12' }).readyToAssign).toBe(0);
    expect(computeBudget({ input: data, month: '2027-01' })).toMatchObject({ readyToAssign: -3000, overspentLastMonth: 3000 });

    expect(computeBudget({ input: data, month: '2027-02' })).toMatchObject({ readyToAssign: -3000, overspentLastMonth: 0 });
    expect(computeBudget({ input: data, month: '2027-02', current: '2026-12' }).overspentEarlier).toBe(3000);
    expect(computeBudget({ input: data, month: '2027-01', current: '2026-12' }).overspentEarlier).toBe(0);

    const covered = { ...data, assignments: [...data.assignments, { month: '2026-12', categoryId: 'games', amount: 3000 }] };
    expect(computeBudget({ input: covered, month: '2026-12' }).readyToAssign).toBe(-3000);
    expect(computeBudget({ input: covered, month: '2027-01' })).toMatchObject({ readyToAssign: -3000, overspentLastMonth: 0 });
  });

  it('does not count future income in earlier months', () => {
    const data = input({ transactions: [salary('2027-01-01', 10_000)] });
    expect(computeBudget({ input: data, month: '2026-12' }).readyToAssign).toBe(0);
    expect(computeBudget({ input: data, month: '2027-01' }).readyToAssign).toBe(10_000);
  });

  it('ignores unknown categories, and counts uncategorised transactions and transfers', () => {
    const month = computeBudget({
      input: input({
        transactions: [
          { date: '2026-12-01', amount: -5000, categoryId: TRANSFER_CATEGORY_ID },
          spend({ date: '2026-12-02', categoryId: 'deleted-category', amount: 1000 }),
          spend({ date: '2026-12-03', categoryId: null, amount: 1000 }),
          spend({ date: '2026-12-04', categoryId: null, amount: 2000 }),
          spend({ date: '2026-11-04', categoryId: null, amount: 2000 }),
        ],
        assignments: [{ month: '2026-12', categoryId: 'deleted-category', amount: 500 }],
      }),
      month: '2026-12',
    });
    expect(month.activity).toBe(0);
    expect(month.assigned).toBe(0);
    expect(month.uncategorised).toBe(2);

    expect(month.readyToAssign).toBe(-10_000);
  });

  it('counts uncategorised money in and out against Ready to Assign until it has a category', () => {
    const before = computeBudget({
      input: input({
        transactions: [
          salary('2026-12-01', 10_000),
          spend({ date: '2026-12-02', categoryId: null, amount: 3000 }),
          { date: '2026-12-03', amount: 500, categoryId: null },
        ],
      }),
      month: '2026-12',
    });
    expect(before.readyToAssign).toBe(7500);
    expect(before.income).toBe(10_000);
    const after = computeBudget({
      input: input({
        transactions: [
          salary('2026-12-01', 10_000),
          spend({ date: '2026-12-02', categoryId: 'games', amount: 3000 }),
          salary('2026-12-03', 500),
        ],
      }),
      month: '2026-12',
    });

    expect(after.readyToAssign).toBe(10_500);
    const transactions = [salary('2026-12-01', 10_000), spend({ date: '2026-12-02', categoryId: 'games', amount: 3000 })];
    expect(computeBudget({ input: input({ transactions }), month: '2027-01' }).readyToAssign).toBe(7000);
  });

  it('supports negative assignments (moving money back)', () => {
    const month = computeBudget({
      input: input({
        transactions: [salary('2026-10-01', 10_000)],
        assignments: [
          { month: '2026-10', categoryId: 'rent', amount: 8000 },
          { month: '2026-11', categoryId: 'rent', amount: -3000 },
        ],
      }),
      month: '2026-11',
    });
    expect(month.groups[0]?.categories[0]?.available).toBe(5000);
    expect(month.readyToAssign).toBe(5000);
  });
});

describe('the budget', () => {
  it('lists categories in their order, then by name, whatever order they come in', () => {
    const categories = [category('c', 2), category('b', 1), category('a', 2), category('d', 0)];
    const [group] = computeBudget({ input: simpleBudget({ categories }), month: '2026-12' }).groups;
    expect(group?.categories.map((line) => line.id)).toEqual(['d', 'b', 'a', 'c']);
  });
});

describe('a month with others after it', () => {
  it('takes only the month before’s overspending, not a later month’s', () => {
    const overspent = input({
      transactions: [
        spend({ date: '2026-12-05', categoryId: 'rent', amount: 5000 }),
        spend({ date: '2027-01-05', categoryId: 'power', amount: 100 }),
      ],
    });
    expect(computeBudget({ input: overspent, month: '2026-11' }).overspentLastMonth).toBe(0);
    expect(computeBudget({ input: overspent, month: '2027-01' }).overspentLastMonth).toBe(5000);
  });

  it('has nothing to snooze in a category whose target has ended', () => {
    const ended = input({
      targets: [
        { categoryId: 'rent', month: '2026-10', amount: 1000 },
        { categoryId: 'rent', month: '2026-12', amount: null },
      ],
      snoozes: [
        { categoryId: 'rent', month: '2026-11' },
        { categoryId: 'rent', month: '2026-12' },
      ],
    });
    const rentIn = (month: string) =>
      computeBudget({ input: ended, month })
        .groups.flatMap((group) => group.categories)
        .find(({ id }) => id === 'rent');
    expect([rentIn('2026-11')?.targetSnoozed, rentIn('2026-12')?.targetSnoozed]).toEqual([true, false]);
  });
});
