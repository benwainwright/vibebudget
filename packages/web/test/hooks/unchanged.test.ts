import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUnchanged } from '#src/lib/useUnchanged.ts';

describe('useUnchanged', () => {
  it('gives the same list until what is in it changes', () => {
    const first = ['rent'];
    const { result, rerender } = renderHook(({ list }) => useUnchanged(list), {
      initialProps: { list: first },
    });
    rerender({ list: ['rent'] });
    expect(result.current).toBe(first);
    const next = ['rent', 'power'];
    rerender({ list: next });
    expect(result.current).toBe(next);
  });
});
