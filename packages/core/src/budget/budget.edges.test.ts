import { describe, expect, it } from 'vitest';
import { computeBudget } from '../index.ts';
import { budget, category } from '../testing/fixtures.ts';

/*
 * Edges that mutation testing found nothing checked: a day either side of a
 * limit, nothing at all, and lists that arrive in another order.
 */

describe('the budget', () => {
  it('lists categories in their order, then by name, whatever order they come in', () => {
    const categories = [category('c', 2), category('b', 1), category('a', 2), category('d', 0)];
    const [group] = computeBudget(budget({ categories }), '2026-12').groups;
    expect(group?.categories.map((line) => line.id)).toEqual(['d', 'b', 'a', 'c']);
  });
});
