import { describe, expect, it } from 'vitest';
import { categoryName } from '../src/lib/labels.ts';
import { firstProblem } from '../src/lib/first-problem.ts';
import { ruleSchema } from '@budget/core';

describe('labels and forms', () => {
  it('names categories, including the reserved ones', () => {
    const categories = [{ id: 'rent', groupId: 'g', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];
    expect(categoryName({ categoryId: null, categories })).toBe('No category');
    expect(categoryName({ categoryId: 'income', categories })).toBe('Ready to Assign');
    expect(categoryName({ categoryId: 'transfer:cash', categories, accounts: [{ id: 'cash', name: 'Cash' } as never] })).toBe(
      'Transfer: Cash',
    );
    expect(categoryName({ categoryId: 'transfer:gone', categories })).toBe('Transfer: another account');
    expect(categoryName({ categoryId: 'transfer', categories })).toBe('Transfer between accounts');
    expect(categoryName({ categoryId: 'rent', categories })).toBe('Rent');
    expect(categoryName({ categoryId: 'gone', categories })).toBe('Unknown category');
  });

  it('reports the first schema problem', () => {
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', query: '', categoryId: 'c' }))).toBe('Enter a query to match transactions with');
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', query: 'account = a', categoryId: 'c' }))).toBeNull();
  });
});
