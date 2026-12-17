import { describe, expect, it } from 'vitest';
import { categoryName } from '../src/labels.ts';
import { firstProblem, moved } from '../src/forms.ts';
import { ruleSchema } from '@budget/core';

describe('conditions', () => {
  it('names categories, including the reserved ones', () => {
    const categories = [{ id: 'rent', groupId: 'g', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];
    expect(categoryName(null, categories)).toBe('No category');
    expect(categoryName('income', categories)).toBe('Ready to Assign');
    expect(categoryName('transfer:cash', categories, [{ id: 'cash', name: 'Cash' } as never])).toBe('Transfer: Cash');
    expect(categoryName('transfer:gone', categories)).toBe('Transfer: another account');
    expect(categoryName('transfer', categories)).toBe('Transfer between accounts');
    expect(categoryName('rent', categories)).toBe('Rent');
    expect(categoryName('gone', categories)).toBe('Unknown category');
  });

  it('moves items and reports the first schema problem', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', query: '', categoryId: 'c' }))).toBe('Enter a query to match transactions with');
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', query: 'account = a', categoryId: 'c' }))).toBeNull();
  });
});
