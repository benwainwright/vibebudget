import { describe, expect, it } from 'vitest';
import { boundedQuery, dateBounds } from '#src/index.ts';

describe('the dates in a query', () => {
  it('reads the dates a query is limited to, and adds them', () => {
    expect(dateBounds('payee ~ gym and date >= 2026-01-01 and date < 2026-07-01')).toEqual({
      from: '2026-01-01',
      to: '2026-06-30',
    });
    expect(
      dateBounds(
        'date > 2026-01-01 and date <= 2026-03-01 and date <= 2026-02-01 and date > 2025-01-01 and date < 2026-05-01',
      ),
    ).toEqual({
      from: '2026-01-02',
      to: '2026-02-01',
    });
    expect(dateBounds('date = 2026-05-05 and date != 2026-05-06 and amount > 3')).toEqual({
      from: '2026-05-05',
      to: '2026-05-05',
    });

    expect(dateBounds('payee ~ a or date >= 2026-01-01')).toEqual({ from: null, to: null });
    expect(dateBounds('not date >= 2026-01-01')).toEqual({ from: null, to: null });
    expect(dateBounds('payee =')).toEqual({ from: null, to: null });
    expect(dateBounds('')).toEqual({ from: null, to: null });
    expect(boundedQuery({ query: 'payee ~ a', from: '2026-01-01', to: '2026-02-01' })).toBe(
      'payee ~ a and date >= 2026-01-01 and date <= 2026-02-01',
    );
    expect(boundedQuery({ query: 'payee ~ a or payee ~ b', from: null, to: '2026-02-01' })).toBe(
      '(payee ~ a or payee ~ b) and date <= 2026-02-01',
    );

    expect(
      boundedQuery({ query: 'payee ~ a order by amount desc', from: null, to: '2026-02-01' }),
    ).toBe('payee ~ a and date <= 2026-02-01');
    expect(boundedQuery({ query: 'order by amount', from: null, to: '2026-02-01' })).toBe(
      'date <= 2026-02-01',
    );
    expect(boundedQuery({ query: 'payee =', from: '2026-01-01', to: null })).toBe(
      '(payee =) and date >= 2026-01-01',
    );
    expect(boundedQuery({ query: '', from: '2026-01-01', to: null })).toBe('date >= 2026-01-01');
    expect(boundedQuery({ query: 'payee ~ a', from: null, to: null })).toBe('payee ~ a');
  });
});
