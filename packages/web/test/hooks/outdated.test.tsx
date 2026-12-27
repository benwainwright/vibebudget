import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLastSettled } from '#src/components/core/Outdated/useLastSettled.ts';
import { useRowsSearch } from '#src/pages/TransactionsPage/useRowsSearch.ts';

const search = (shown: Parameters<typeof useRowsSearch>[0]) => shown;

describe('useLastSettled', () => {
  it('keeps the last value until the next has settled', () => {
    const { result, rerender } = renderHook(
      ({ value, isSettled }) => useLastSettled(value, isSettled),
      {
        initialProps: { value: 'all', isSettled: true },
      },
    );
    rerender({ value: 'pots', isSettled: false });
    expect(result.current).toBe('all');
    rerender({ value: 'pots', isSettled: true });
    expect(result.current).toBe('pots');
    rerender({ value: 'auto', isSettled: false });
    expect(result.current).toBe('pots');
  });
});

describe('useRowsSearch', () => {
  it('goes with the rows on screen, not the ones on their way', () => {
    const before = search({ queryText: '', sort: 'date', order: 'desc' });
    const next = search({ queryText: 'tea', sort: 'payee', order: 'asc' });
    const { result, rerender } = renderHook(
      ({ asked, isSettled }) => useRowsSearch(asked, isSettled),
      {
        initialProps: { asked: before, isSettled: true },
      },
    );
    rerender({ asked: next, isSettled: false });
    expect(result.current).toEqual(before);
    rerender({ asked: next, isSettled: true });
    expect(result.current).toEqual(next);
  });
});
