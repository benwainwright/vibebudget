import { describe, expect, it } from 'vitest';
import { recurringSchema, RULE_DOES_NOTHING, ruleSchema } from '../index.ts';

describe('rule and schedule schemas', () => {
  it('needs a rule to do something, and clearing the memo is something', () => {
    expect(ruleSchema.safeParse({ name: 'x', query: 'a' }).error?.issues[0]?.message).toBe(RULE_DOES_NOTHING);
    expect(ruleSchema.parse({ name: 'x', query: 'a', memo: ' Lunch ' })).toMatchObject({ memo: 'Lunch', payee: null, categoryId: null });
    expect(ruleSchema.parse({ name: 'x', query: 'a', memo: '' }).memo).toBe('');
  });

  it('needs a query that reads, and fills in defaults', () => {
    expect(ruleSchema.safeParse({ name: 'x', query: ' ', categoryId: 'c' }).error?.issues[0]?.message).toBe(
      'Enter a query to match transactions with',
    );
    expect(ruleSchema.safeParse({ name: 'x', query: 'amount > lots', categoryId: 'c' }).error?.issues[0]?.message).toBe(
      'Expected an amount for amount, like 12.50',
    );
    expect(ruleSchema.parse({ name: 'x', query: ' account = a ', categoryId: 'c' })).toMatchObject({ enabled: true, query: 'account = a' });
    expect(
      recurringSchema.parse({ name: 'Rent', frequency: 'monthly', query: 'account = a', anchorDate: '2026-12-01' }).categoryId,
    ).toBeNull();
  });
});
