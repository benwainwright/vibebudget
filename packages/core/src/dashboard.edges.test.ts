import { describe, expect, it } from 'vitest';
import { billsDue, computeBudget, type RecurringTransaction } from './index.ts';
import { budget, schedule, today } from './test/fixtures.ts';

const lines = (available: Record<string, number>, month: string) => {
  const assignments = Object.entries(available).map(([categoryId, amount]) => ({ month, categoryId, amount }));
  return computeBudget({ input: budget({ assignments }), month });
};

const bill = ({ id, anchorDate, fields = {} }: { id: string; anchorDate: string; fields?: Partial<RecurringTransaction> }) =>
  schedule(id, { categoryId: 'bills', amount: -10_000, anchorDate, frequency: 'once', ...fields });

const due = ({ recurring, later }: { recurring: RecurringTransaction[]; later: number }) =>
  billsDue({
    budget: lines({ bills: 0 }, '2026-12'),
    recurring,
    matches: [],
    period: { from: '2026-12-01', to: '2027-01-20', fromPay: true },
    today,
    later: lines({ bills: later }, '2027-01'),
  }).map(({ needed, payments }) => [needed, ...payments.map(({ name, amount, status }) => `${name} ${String(amount)} ${status}`)]);

describe('bills due this pay period', () => {
  it('spends a later month’s own money on its bills once, soonest first, and not on this month’s last day', () => {
    const recurring = [
      bill({ id: 'A', anchorDate: '2026-12-31' }),
      bill({ id: 'B', anchorDate: '2027-01-01' }),
      bill({ id: 'C', anchorDate: '2027-01-02' }),
    ];
    expect(due({ recurring, later: 15_000 })).toEqual([[15_000, 'A -10000 due', 'C -5000 due']]);
    expect(due({ recurring: [bill({ id: 'B', anchorDate: '2027-01-01' })], later: 10_000 })).toEqual([]);
  });

  it('calls one late only once its days of grace are over, and leaves out ones that need nothing', () => {
    expect(due({ recurring: [bill({ id: 'A', anchorDate: '2026-12-09' })], later: 0 })).toEqual([[10_000, 'A -10000 due']]);
    expect(due({ recurring: [bill({ id: 'A', anchorDate: '2026-12-08' })], later: 0 })).toEqual([[10_000, 'A -10000 late']]);
    const nothing = [
      bill({ id: 'Free', anchorDate: '2026-12-20', fields: { amount: 0 } }),
      bill({ id: 'Refund', anchorDate: '2026-12-20', fields: { amount: 500 } }),
      bill({ id: 'Any', anchorDate: '2026-12-20', fields: { amount: null } }),
      bill({ id: 'Nobody’s', anchorDate: '2026-12-20', fields: { categoryId: null } }),
    ];
    expect(due({ recurring: nothing, later: 0 })).toEqual([]);
  });
});
