import { describe, expect, it } from 'vitest';
import { billsShort, fitSplits, isPaid, isLeftoverCounted, payPeriod, computeBudget, targetDates, type CategoryTarget } from './index.ts';
import { budget, schedule, today } from './test/fixtures.ts';

const asks = ({ target, assigned, month }: { target: Partial<CategoryTarget>; assigned: Record<string, number>; month: string }) => {
  const input = budget({
    targets: [{ categoryId: 'fun', month: '2025-01', amount: 1000, kind: 'custom', mode: 'add', repeat: true, ...target }],
    assignments: Object.entries(assigned).map(([each, amount]) => ({ month: each, categoryId: 'fun', amount })),
  });
  return computeBudget({ input, month }).groups[0]?.categories.find(({ id }) => id === 'fun')?.target;
};

const parts = (...amounts: number[]) => amounts.map((amount, index) => ({ categoryId: `c${String(index)}`, amount }));

describe('pay, bills and targets', () => {
  it('goes by your pay alone for the pay period, the latest of it', () => {
    const bill = schedule('Bill', { amount: -100, anchorDate: '2026-12-10' });
    expect(payPeriod([bill], today)).toEqual({ from: '2026-12-01', to: '2026-12-31', fromPay: false });
    const pays = ['2026-12-11', '2026-12-04'].map((anchorDate) => schedule(anchorDate, { isSalary: true, frequency: 'once', anchorDate }));
    expect(payPeriod(pays, today).from).toBe('2026-12-11');
  });

  it('is never short with nothing left to pay, even overspent', () => {
    expect(billsShort({ scheduled: [], available: -500 })).toBe(0);
    expect(billsShort({ scheduled: [{ recurringId: 'a', name: 'a', date: today, amount: -300, status: 'due' }], available: -500 })).toBe(
      800,
    );
  });

  it('settles a payment on the last of its days of grace, and one that ends on the day asked for', () => {
    const monthly = schedule('Bill', { anchorDate: '2026-12-10', amount: -100 });
    expect(isPaid({ schedule: monthly, due: '2026-12-10', paid: ['2026-12-17'] })).toBe(true);
    expect(isPaid({ schedule: monthly, due: '2026-12-10', paid: ['2026-12-18'] })).toBe(false);
  });

  it('refuses to fit a split whose first part would come to nothing, or turn round', () => {
    expect(fitSplits(parts(-300, -200), -250)).toEqual(parts(-50, -200));
    expect(fitSplits(parts(-300, -200), -200)).toBeNull();
    expect(fitSplits(parts(-300, -200), -100)).toBeNull();
    expect(fitSplits(parts(300, 200), 200)).toBeNull();
    expect(fitSplits(parts(300, 200), 100)).toBeNull();
  });

  it('counts back from a target’s date to before it', () => {
    const rule = { kind: 'monthly' as const, dueDate: '2030-06-10', repeat: true, every: 1, unit: 'month' as const };
    expect(targetDates({ rule, start: '2026-01-01', to: '2026-02-28' })).toEqual(['2026-01-10', '2026-02-10']);
  });

  it('saves for each time a longer target comes round from when it last did', () => {
    const weeks = { dueDate: '2026-10-07', every: 10, unit: 'week' as const };
    expect(asks({ target: weeks, assigned: { '2026-11': 500, '2026-12': 500 }, month: '2027-01' })).toBe(500);
    expect(asks({ target: weeks, assigned: { '2027-01': 400 }, month: '2027-02' })).toBe(600);
    const days = { dueDate: '2026-10-07', every: 70, unit: 'day' as const };
    expect(asks({ target: days, assigned: { '2026-11': 500, '2026-12': 500 }, month: '2027-01' })).toBe(500);

    const months = { dueDate: '2025-03-10', every: 3, unit: 'month' as const };
    expect(asks({ target: months, assigned: { '2026-08': 900 }, month: '2026-11' })).toBe(500);
    expect(asks({ target: months, assigned: { '2026-10': 400 }, month: '2026-11' })).toBe(300);
  });

  it('counts next month’s leftover only for a daily or weekly refill nothing was spent from', () => {
    const weekly = { amount: 1, kind: 'weekly', dueDate: '2026-12-17', repeat: true, every: 1, unit: 'week' } as const;
    const isCounted = ({ mode, month, spent = false }: { mode: 'refill' | 'add'; month: string; spent?: boolean }) =>
      isLeftoverCounted({ rule: { ...weekly, mode }, month, current: '2026-12', spent });
    expect([
      isCounted({ mode: 'refill', month: '2027-01' }),
      isCounted({ mode: 'refill', month: '2027-01', spent: true }),
      isCounted({ mode: 'refill', month: '2027-02' }),
      isCounted({ mode: 'add', month: '2027-01' }),
    ]).toEqual([true, false, false, false]);
  });
});
