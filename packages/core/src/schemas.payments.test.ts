import { describe, expect, it } from 'vitest';
import { paymentChangeSchema, type PaymentChange } from './index.ts';

const change = (fields: Partial<PaymentChange> = {}): PaymentChange => ({
  due: '2026-12-27',
  date: '2026-12-23',
  amount: 440000,
  splits: [
    { categoryId: 'income', amount: 300000 },
    { categoryId: 'expenses', amount: 140000 },
  ],
  ...fields,
});

describe('paymentChangeSchema', () => {
  const problem = (fields: Partial<PaymentChange>) => paymentChangeSchema.safeParse({ ...change(), ...fields }).error?.issues[0]?.message;
  it('wants parts that add up, all going the same way, and none a transfer', () => {
    expect(problem({})).toBeUndefined();
    expect(problem({ amount: null, splits: [] })).toBeUndefined();
    expect(problem({ amount: 1 })).toBe('The parts must add up to the amount');
    expect(problem({ amount: null })).toBe('The parts must add up to the amount');
    expect(problem({ splits: [{ categoryId: 'income', amount: 440000 }] })).toBe('Split across at least two categories');
    const parts = (...amounts: number[]) => amounts.map((amount) => ({ categoryId: 'income', amount }));
    expect(problem({ splits: parts(540000, -100000) })).toMatch(/^Each part needs an amount/);
    expect(problem({ splits: parts(440000, 0) })).toMatch(/^Each part needs an amount/);
    expect(problem({ splits: [...parts(300000), { categoryId: 'transfer', amount: 140000 }] })).toMatch(/can’t be a transfer$/);
  });
});
