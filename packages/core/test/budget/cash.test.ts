import { describe, expect, it } from 'bun:test';
import { computeAutoBudget, type BudgetInput, computeBudget, INCOME_CATEGORY_ID, listLinesOf, TRANSFER_CATEGORY_ID } from '#src/index.ts';
import { input, spend } from '#test/support/budget.ts';

const paidIn = { date: '2026-11-28', amount: 100_000, categoryId: INCOME_CATEGORY_ID };
const withdrawal = spend({ date: '2026-12-03', categoryId: TRANSFER_CATEGORY_ID, amount: 5000 });
const intoWallet = { date: '2026-12-03', amount: 5000, categoryId: TRANSFER_CATEGORY_ID };

const withCash = ({ cash = [], ...overrides }: Partial<BudgetInput> = {}) =>
  input({ transactions: [paidIn, withdrawal], cash: [intoWallet, ...cash], ...overrides });

const december = (budget: BudgetInput) => computeBudget({ input: budget, month: '2026-12' });

const games = (budget: BudgetInput, month = '2026-12') =>
  listLinesOf(computeBudget({ input: budget, month })).find(({ id }) => id === 'games');

describe('cash in the budget', () => {
  it('takes what goes into a cash account out of Ready to Assign', () => {
    expect(december(withCash())).toMatchObject({ readyToAssign: 95_000, cashSetAside: 5000 });
  });

  it('pays for spending in cash from what was set aside, not from its category', () => {
    const paid = withCash({
      cash: [spend({ date: '2026-12-04', categoryId: 'games', amount: 2000 })],
      assignments: [{ month: '2026-12', categoryId: 'games', amount: 3000 }],
    });
    expect(december(paid)).toMatchObject({ readyToAssign: 92_000, cashSetAside: 3000, activity: 0, cashActivity: -2000, available: 3000 });
    expect(games(paid)).toMatchObject({ assigned: 3000, activity: 0, cashActivity: -2000, available: 3000 });
    expect(games(paid, '2027-01')).toMatchObject({ cashActivity: 0, available: 3000 });
  });

  it('counts what’s paid in cash towards a monthly target, and takes back what it no longer needs', () => {
    const budget = withCash({
      cash: [spend({ date: '2026-12-04', categoryId: 'games', amount: 2000 })],
      assignments: [{ month: '2026-12', categoryId: 'games', amount: 3000 }],
      targets: [{ categoryId: 'games', month: '2026-12', amount: 3000 }],
    });
    expect(games(budget)).toMatchObject({ target: 1000, targetFunded: 3000, targetGivenUp: 0, available: 3000 });
    const { steps } = computeAutoBudget({ budget, schedules: [], paid: new Map(), today: '2026-12-10' });
    expect(steps).toContainEqual<unknown>(expect.objectContaining({ categoryId: 'games', month: '2026-12', amount: -2000 }));
  });

  it('asks for no more when cash comes back to a category', () => {
    const refunded = withCash({
      cash: [{ date: '2026-12-04', categoryId: 'games', amount: 500 }],
      targets: [{ categoryId: 'games', month: '2026-12', amount: 3000 }],
    });
    expect(games(refunded)).toMatchObject({ target: 3000 });
  });

  it('sets aside money earned in cash, and still counts it as income', () => {
    const earned = withCash({ cash: [{ date: '2026-12-05', amount: 4500, categoryId: INCOME_CATEGORY_ID }] });
    expect(december(earned)).toMatchObject({ readyToAssign: 95_000, income: 4500, cashSetAside: 9500 });
  });

  it('asks for a category for payments in cash without one', () => {
    const [unsorted, several] = [1, 3].map((count) =>
      december(withCash({ cash: [{ ...spend({ date: '2026-12-05', categoryId: null, amount: 700 }), ...(count > 1 && { count }) }] })),
    );
    expect(unsorted).toMatchObject({ readyToAssign: 95_000, uncategorised: 1, cashSetAside: 4300 });
    expect(several).toMatchObject({ uncategorised: 3 });
  });

  it('shows what was set aside by the end of the month shown', () => {
    expect(computeBudget({ input: withCash(), month: '2026-11' }).cashSetAside).toBe(0);
    expect(computeBudget({ input: withCash(), month: '2027-02' }).cashSetAside).toBe(5000);
  });

  it('keeps auto budget from giving it out', () => {
    const target = { categoryId: 'games', month: '2026-12', amount: 100_000 };
    const { assigned } = computeAutoBudget({
      budget: withCash({ targets: [target] }),
      schedules: [],
      paid: new Map(),
      today: '2026-12-10',
    });
    expect(assigned).toBe(95_000);
  });
});
