import { describe, expect, it } from 'bun:test';
import { formatBoundedQuery, findDateBounds } from '#src/index.ts';

describe('the dates in a query', () => {
  it('reads the dates a query is limited to, and adds them', () => {
    expect(findDateBounds('payee ~ gym and date >= 2026-01-01 and date < 2026-07-01')).toEqual({ from: '2026-01-01', to: '2026-06-30' });
    expect(
      findDateBounds('date > 2026-01-01 and date <= 2026-03-01 and date <= 2026-02-01 and date > 2025-01-01 and date < 2026-05-01'),
    ).toEqual({
      from: '2026-01-02',
      to: '2026-02-01',
    });
    expect(findDateBounds('date = 2026-05-05 and date != 2026-05-06 and amount > 3')).toEqual({ from: '2026-05-05', to: '2026-05-05' });

    expect(findDateBounds('payee ~ a or date >= 2026-01-01')).toEqual({ from: null, to: null });
    expect(findDateBounds('not date >= 2026-01-01')).toEqual({ from: null, to: null });
    expect(findDateBounds('payee =')).toEqual({ from: null, to: null });
    expect(findDateBounds('')).toEqual({ from: null, to: null });
    expect(formatBoundedQuery({ query: 'payee ~ a', from: '2026-01-01', to: '2026-02-01' })).toBe(
      'payee ~ a and date >= 2026-01-01 and date <= 2026-02-01',
    );
    expect(formatBoundedQuery({ query: 'payee ~ a or payee ~ b', from: null, to: '2026-02-01' })).toBe(
      '(payee ~ a or payee ~ b) and date <= 2026-02-01',
    );

    expect(formatBoundedQuery({ query: 'payee ~ a order by amount desc', from: null, to: '2026-02-01' })).toBe(
      'payee ~ a and date <= 2026-02-01',
    );
    expect(formatBoundedQuery({ query: 'order by amount', from: null, to: '2026-02-01' })).toBe('date <= 2026-02-01');
    expect(formatBoundedQuery({ query: 'payee =', from: '2026-01-01', to: null })).toBe('(payee =) and date >= 2026-01-01');
    expect(formatBoundedQuery({ query: '', from: '2026-01-01', to: null })).toBe('date >= 2026-01-01');
    expect(formatBoundedQuery({ query: 'payee ~ a', from: null, to: null })).toBe('payee ~ a');
  });
});
