import { describe, expect, it } from 'vitest';
import { computeBudget, withScheduled, type BudgetInput, type RecurringTransaction } from './index.ts';
import { budget, schedule, today } from './test/fixtures.ts';

const month = ({
  recurring,
  fields = {},
  shown = '2026-12',
  matches = [],
}: {
  recurring: RecurringTransaction[];
  fields?: Partial<BudgetInput>;
  shown?: string;
  matches?: { recurringId: string; date: string }[];
}) => {
  const input = computeBudget({ input: budget(fields), month: shown });
  const pay = { from: '2026-12-01', to: '2027-01-20', fromPay: true };
  return withScheduled({ budget: input, recurring, matches, today, period: pay }).groups[0]?.categories[0];
};

const bill = ({ id, anchorDate, fields = {} }: { id: string; anchorDate: string; fields?: Partial<RecurringTransaction> }) =>
  schedule(id, { categoryId: 'bills', amount: -10_000, anchorDate, frequency: 'once', ...fields });

describe('a month with its scheduled payments', () => {
  it('stops at the last day of the month, for the list and what’s short', () => {
    const line = month({
      recurring: [
        bill({ id: 'Last', anchorDate: '2026-12-31' }),
        bill({ id: 'First', anchorDate: '2027-01-01' }),
        bill({ id: 'Other', anchorDate: '2026-12-20', fields: { categoryId: null } }),
      ],
    });
    expect(line?.scheduled.map(({ name }) => name)).toEqual(['Last']);
    expect(line?.billsShort).toBe(10_000);
  });

  it('is late only once its days of grace are over, and never short in a month that’s gone', () => {
    const status = (date: string) => month({ recurring: [bill({ id: 'A', anchorDate: date })] })?.scheduled[0]?.status;
    expect(status('2026-12-09')).toBe('due');
    expect(status('2026-12-08')).toBe('late');
    expect(month({ recurring: [bill({ id: 'Old', anchorDate: '2026-11-20' })], fields: {}, shown: '2026-11' })).toMatchObject({
      billsShort: 0,
      scheduled: [{ status: 'late' }],
    });
  });

  it('counts only a schedule’s own payments as settling what’s owed before a later month', () => {
    const matches = [{ recurringId: 'Someone else’s', date: '2026-12-20' }];
    expect(month({ recurring: [bill({ id: 'A', anchorDate: '2026-12-20' })], fields: {}, shown: '2027-01', matches })?.owedBefore).toBe(
      10_000,
    );
    expect(
      month({
        recurring: [bill({ id: 'A', anchorDate: '2026-12-20' })],
        fields: {},
        shown: '2027-01',
        matches: [{ recurringId: 'A', date: '2026-12-20' }],
      })?.owedBefore,
    ).toBe(0);

    expect(
      month({
        recurring: [bill({ id: 'A', anchorDate: '2027-01-01' }), bill({ id: 'In', anchorDate: '2026-12-20', fields: { amount: 500 } })],
        fields: {},
        shown: '2027-01',
      })?.owedBefore,
    ).toBe(0);
  });

  it('puts what was left over, not what this month added or spent, on earlier payments', () => {
    const fields = {
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 7000 },
        { month: '2027-01', categoryId: 'bills', amount: 4000 },
      ],
      transactions: [{ date: '2027-01-02', amount: -1000, categoryId: 'bills' }],
    };
    expect(month({ recurring: [bill({ id: 'A', anchorDate: '2026-12-20' })], fields, shown: '2027-01' })).toMatchObject({
      owedBefore: 10_000,
      leftoverNotCounted: 7000,
    });
  });
});
