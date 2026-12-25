import { type BudgetInput, INCOME_CATEGORY_ID, newlyOverfunded } from '../index.ts';
import { describe, it, expect } from 'vitest';
import { target, budget, schedule, spent } from '../test/auto-budget.ts';

const assigned = (amount: number) => [{ month: '2026-12', categoryId: 'phone', amount }];

const DUE = ['2026-12-15'];

const from = (transactions: BudgetInput['transactions'], paid: string[] = []) => ({ transactions, paid: new Map([['Bill', paid]]) });

describe('newlyOverfunded', () => {
  const income = { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID };
  const bill = schedule('Bill', { frequency: 'once', categoryId: 'phone', amount: -3500, anchorDate: '2026-12-15' });
  const newly = ({
    amount,
    before = from([income]),
    after,
  }: {
    amount: number;
    before?: ReturnType<typeof from>;
    after: ReturnType<typeof from>;
  }) =>
    newlyOverfunded(
      {
        budget: budget({
          targets: [target({ categoryId: 'phone', amount: 2000 })],
          assignments: assigned(amount),
          transactions: after.transactions,
        }),
        paid: after.paid,
        schedules: [bill],
        today: '2026-12-15',
      },
      before,
    );

  it('finds one whose bill came to less than was set aside for it', () => {
    const cheaper = from([income, spent(3000)], DUE);
    const exact = from([income, spent(3500)], DUE);
    expect(newly({ amount: 3500, after: cheaper })).toEqual([{ categoryId: 'phone', amount: 500 }]);
    expect(newly({ amount: 3500, after: exact })).toEqual([]);
  });

  it('finds one that got a refund', () => {
    const before = from([income, spent(3500)], DUE);
    const after = from([...before.transactions, spent(-1000)], DUE);
    expect(newly({ amount: 3500, before, after })).toEqual([{ categoryId: 'phone', amount: 1000 }]);
  });

  it('leaves out one that already was, as when you gave it more yourself', () => {
    const after = from([income, spent(3000)], DUE);
    expect(newly({ amount: 9000, after })).toEqual([]);
  });
});
