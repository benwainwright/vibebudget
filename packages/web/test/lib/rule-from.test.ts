import { MAX_NAME_LENGTH } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { ruleFrom } from '#src/pages/TransactionsPage/SearchAndSet/rule-from.ts';

const nameOf = (set: Parameters<typeof ruleFrom>[0]['set'], where = 'cinema') => ruleFrom({ set, where, changes: {} }).name;

describe('the rule made from a set statement', () => {
  it('is named after what it sets and what it matches', () => {
    expect(nameOf({ category: ' Fun ', memo: 'Film' })).toBe('Fun: cinema');
    expect(nameOf({ transfer: 'Savings' })).toBe('Savings: cinema');
    expect(nameOf({ payee: 'Odeon' })).toBe('Odeon: cinema');
    expect(nameOf({ memo: '' })).toBe('Clear the memo: cinema');
    expect(nameOf({ memo: 'Film' }, 'x'.repeat(200))).toHaveLength(MAX_NAME_LENGTH);
  });
});
