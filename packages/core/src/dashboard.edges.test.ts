import { describe, expect, it } from 'vitest';
import { billsDue, computeBudget, type RecurringTransaction } from './index.ts';
import { budget, schedule, today } from './testing/fixtures.ts';

describe('bills due this pay period', () => {
  const lines = (available: Record<string, number>, month: string) => {
    const assignments = Object.entries(available).map(([categoryId, amount]) => ({ month, categoryId, amount }));
    return computeBudget(budget({ assignments }), month);
  };
  const bill = (id: string, anchorDate: string, fields: Partial<RecurringTransaction> = {}) =>
    schedule(id, { categoryId: 'bills', amount: -10000, anchorDate, frequency: 'once', ...fields });
  const due = (recurring: RecurringTransaction[], later: number, on = today) =>
    billsDue(
      lines({ bills: 0 }, '2026-12'),
      recurring,
      [],
      { from: '2026-12-01', to: '2027-01-20', fromPay: true },
      on,
      lines({ bills: later }, '2027-01'),
    ).map(({ needed, payments }) => [needed, ...payments.map(({ name, amount, status }) => `${name} ${String(amount)} ${status}`)]);

  it('spends a later month’s own money on its bills once, soonest first, and not on this month’s last day', () => {
    const recurring = [bill('A', '2026-12-31'), bill('B', '2027-01-01'), bill('C', '2027-01-02')];
    expect(due(recurring, 15000)).toEqual([[15000, 'A -10000 due', 'C -5000 due']]);
    expect(due([bill('B', '2027-01-01')], 10000)).toEqual([]);
  });

  it('calls one late only once its days of grace are over, and leaves out ones that need nothing', () => {
    expect(due([bill('A', '2026-12-09')], 0)).toEqual([[10000, 'A -10000 due']]);
    expect(due([bill('A', '2026-12-08')], 0)).toEqual([[10000, 'A -10000 late']]);
    const nothing = [
      bill('Free', '2026-12-20', { amount: 0 }),
      bill('Refund', '2026-12-20', { amount: 500 }),
      bill('Any', '2026-12-20', { amount: null }),
      bill('Nobody’s', '2026-12-20', { categoryId: null }),
    ];
    expect(due(nothing, 0)).toEqual([]);
  });
});
