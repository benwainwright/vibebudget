import { describe, expect, it } from 'vitest';
import { billsAtRisk, payPeriod, type BudgetMonth, type RecurringTransaction } from '../src/index.ts';

const schedule = (fields: Partial<RecurringTransaction> & { id: string }): RecurringTransaction => ({
  name: fields.id,
  nextDate: null,
  matchFrom: null,
  endDate: null,
  frequency: 'monthly',
  categoryId: null,
  conditions: [],
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...fields,
});
const pay = schedule({ id: 'pay', isSalary: true, amount: 300000, anchorDate: '2026-11-25' });

describe('payPeriod', () => {
  it('runs from the last pay day to the day before the next', () => {
    expect(payPeriod([pay], '2026-12-16')).toEqual({ from: '2026-11-25', to: '2026-12-24', fromPay: true });
    expect(payPeriod([pay], '2026-12-25')).toEqual({ from: '2026-12-25', to: '2027-01-24', fromPay: true });
  });

  it('falls back to the calendar month without pay, or at either end', () => {
    expect(payPeriod([], '2026-12-16')).toEqual({ from: '2026-12-01', to: '2026-12-31', fromPay: false });
    const first = schedule({ id: 'first', isSalary: true, frequency: 'once', anchorDate: '2026-12-20' });
    expect(payPeriod([first], '2026-12-16')).toEqual({ from: '2026-12-01', to: '2026-12-19', fromPay: true });
    const last = { ...first, anchorDate: '2026-12-10' };
    expect(payPeriod([last], '2026-12-16')).toEqual({ from: '2026-12-10', to: '2026-12-31', fromPay: true });
  });
});

describe('billsAtRisk', () => {
  const line = (id: string, available: number) => ({ id, name: id, available }) as BudgetMonth['groups'][number]['categories'][number];
  const budget = {
    groups: [{ categories: [line('rent', 50000), line('gym', 5000), line('phone', -1000), line('fun', 0)] }],
  } as unknown as BudgetMonth;
  const period = { from: '2026-11-25', to: '2026-12-24', fromPay: true };

  it('lists categories that cannot cover the bills still to pay this period', () => {
    const recurring = [
      schedule({ id: 'Rent', categoryId: 'rent', amount: -100000, anchorDate: '2026-12-20' }),
      schedule({ id: 'Gym', categoryId: 'gym', amount: -3500, anchorDate: '2026-12-03' }),
      schedule({ id: 'Phone', categoryId: 'phone', amount: -2000, anchorDate: '2026-12-01' }),
      schedule({ id: 'Paid', categoryId: 'phone', amount: -2000, anchorDate: '2026-12-02' }),
      schedule({ id: 'Refund', categoryId: 'fun', amount: 500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Unknown', categoryId: null, amount: -500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Gone', categoryId: 'deleted', amount: -500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Vague', categoryId: 'fun', amount: null, anchorDate: '2026-12-10' }),
    ];
    const risks = billsAtRisk(budget, recurring, [{ recurringId: 'Paid', date: '2026-12-02' }], period, '2026-12-16');
    expect(risks).toEqual([
      {
        categoryId: 'phone',
        name: 'phone',
        available: -1000,
        needed: 2000,
        short: 2000,
        payments: [{ recurringId: 'Phone', name: 'Phone', date: '2026-12-01', amount: -2000, status: 'late' }],
      },
      {
        categoryId: 'rent',
        name: 'rent',
        available: 50000,
        needed: 100000,
        short: 50000,
        payments: [{ recurringId: 'Rent', name: 'Rent', date: '2026-12-20', amount: -100000, status: 'due' }],
      },
    ]);
  });

  it('orders payments in a category, and categories with the same first date by name', () => {
    const recurring = [
      schedule({ id: 'B', categoryId: 'fun', amount: -100, anchorDate: '2026-12-20' }),
      schedule({ id: 'A', categoryId: 'fun', amount: -100, anchorDate: '2026-12-20' }),
      schedule({ id: 'C', categoryId: 'fun', amount: -100, anchorDate: '2026-12-18' }),
      schedule({ id: 'D', categoryId: 'phone', amount: -100, anchorDate: '2026-12-18' }),
      schedule({ id: 'E', categoryId: 'gym', amount: -100, anchorDate: '2026-12-18', frequency: 'weekly' }),
      schedule({ id: 'F', categoryId: 'rent', amount: -60000, anchorDate: '2026-12-18' }),
    ];
    const risks = billsAtRisk(budget, recurring, [], period, '2026-12-16');
    expect(risks.map((risk) => [risk.name, risk.payments.map((payment) => payment.name)])).toEqual([
      ['fun', ['C', 'A', 'B']],
      ['phone', ['D']],
      ['rent', ['F']],
    ]);
  });
});
