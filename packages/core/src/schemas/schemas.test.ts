import { describe, expect, it } from 'vitest';
import { updateRecurringSchema } from './schedules.ts';
import { updateRuleSchema } from './rules.ts';
import { newAccountSchema, startBankLinkSchema } from './accounts.ts';
import { newTransactionSchema } from './transactions.ts';
import { isoDateSchema, monthSchema } from './fields.ts';
import { moveMoneySchema } from './categories.ts';
import { targetSchema } from './targets.ts';

const isAccepted = (target: Record<string, unknown>) => targetSchema.safeParse({ amount: 1000, ...target }).success;

describe('schemas', () => {
  it('validates months and dates', () => {
    expect(monthSchema.safeParse('2026-12').success).toBe(true);
    expect(monthSchema.safeParse('2026-1').success).toBe(false);
    expect(isoDateSchema.safeParse('2026-12-01').success).toBe(true);
    expect(isoDateSchema.safeParse('01/12/2026').success).toBe(false);
  });

  it('applies account defaults', () => {
    expect(newAccountSchema.parse({ name: ' Joint ', type: 'current' })).toEqual({
      name: 'Joint',
      type: 'current',
      onBudget: true,
      currency: 'GBP',
      startingBalance: 0,
    });
  });

  it('leaves out of changes what was left out', () => {
    expect(updateRuleSchema.parse({ name: 'Shop' })).toEqual({ name: 'Shop' });
    expect(updateRecurringSchema.parse({ name: 'Rent' })).toEqual({ name: 'Rent' });
  });

  it('applies transaction defaults', () => {
    expect(newTransactionSchema.parse({ accountId: 'a', date: '2026-12-01', amount: -100 })).toEqual({
      accountId: 'a',
      date: '2026-12-01',
      amount: -100,
      payee: '',
      memo: '',
      note: '',
      tags: [],
      categoryId: null,
      transferAccountId: null,
    });
    expect(newTransactionSchema.safeParse({ accountId: 'a', date: '2026-12-01', amount: 1.5 }).success).toBe(false);
  });

  it('wants to know when a target is due, but for a monthly one or one being removed', () => {
    expect(isAccepted({})).toBe(true);
    expect(isAccepted({ repeat: false })).toBe(false);
    for (const kind of ['weekly', 'yearly', 'custom']) {
      expect(isAccepted({ kind })).toBe(false);
      expect(isAccepted({ kind, dueDate: '2026-12-25' })).toBe(true);
      expect(isAccepted({ kind, amount: null })).toBe(true);
    }
  });

  it('rejects moving money to the same category', () => {
    expect(moveMoneySchema.safeParse({ fromCategoryId: 'a', toCategoryId: 'a', amount: 1 }).success).toBe(false);
    expect(moveMoneySchema.safeParse({ fromCategoryId: 'a', toCategoryId: 'b', amount: 0 }).success).toBe(false);
    expect(moveMoneySchema.safeParse({ fromCategoryId: 'a', toCategoryId: 'b', amount: 1 }).success).toBe(true);
  });

  it('requires a URL redirect origin for bank links', () => {
    expect(startBankLinkSchema.safeParse({ redirectOrigin: 'nope' }).success).toBe(false);
    expect(startBankLinkSchema.safeParse({ redirectOrigin: 'http://localhost:5173' }).success).toBe(true);
  });
});
