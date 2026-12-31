import type { Account, Category } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { readChanges } from '#src/pages/TransactionsPage/SearchAndSet/read-changes.ts';

const categories: Category[] = [{ id: 'food', groupId: 'g', name: 'Food', sortOrder: 1, hidden: false, potId: null }];
const accounts = [{ id: 'savings', name: 'Savings', closed: false } as Account];

const read = (text: string) => {
  const found = readChanges({ text, categories, accounts });
  return found.ok ? found.wanted.changes : found.message;
};

describe('reading the changes in a set statement', () => {
  it('changes only what’s set', () => {
    expect(read('set category = food where x')).toEqual({ categoryId: 'food', transferAccountId: null });
    expect(read('set category = None where x')).toEqual({ categoryId: null, transferAccountId: null });
    expect(read('set transfer = Savings where x')).toEqual({ categoryId: 'transfer', transferAccountId: 'savings' });
    expect(read('set payee = " Shop " where x')).toEqual({ payee: 'Shop' });
    expect(read('set memo = "" where x')).toEqual({ memo: '' });
  });

  it('says what can’t be done', () => {
    expect(read('set payee = Shop')).toBe('Expected and, or where and the transactions it applies to');
    expect(read('set category = Nowhere where x')).toBe('There’s no category called Nowhere');
    expect(read('set transfer = Nowhere where x')).toBe('There’s no open account called Nowhere');
    expect(read('set payee = "" where x')).toBe('Give the payee a name');
    expect(read('set transfer = Savings and payee = Shop where x')).toContain('is the payee of every transfer');
  });
});
