import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'bun:test';
import { LeavingPanel } from '#src/components/core/SlideIn/leaving.ts';
import { useEntered } from '#src/components/core/SlideIn/useEntered.ts';
import { useLeaving } from '#src/components/core/SlideIn/useLeaving.ts';

describe('useLeaving', () => {
  it('leaves at once when nothing has changed', () => {
    const { result } = renderHook(useLeaving);
    const go = vi.fn();
    result.current.leaving.leave(go);
    expect(go).toHaveBeenCalledOnce();
    expect(result.current.isAsking).toBe(false);
  });

  it('asks first once something has, and goes only if you say so', () => {
    const { result } = renderHook(useLeaving);
    const go = vi.fn();
    const ask = () => {
      act(() => {
        result.current.leaving.leave(go);
      });
    };
    act(() => {
      result.current.leaving.report(true);
    });
    ask();
    expect(result.current.isAsking).toBe(true);
    act(() => {
      result.current.stay();
    });
    expect(result.current.isAsking).toBe(false);
    expect(go).not.toHaveBeenCalled();
    ask();
    act(() => {
      result.current.leaveAnyway();
    });
    expect(go).toHaveBeenCalledOnce();
    expect(result.current.isAsking).toBe(false);
  });
});

describe('useEntered', () => {
  it('tells the panel when what’s entered differs from the start, and when the form goes', () => {
    const report = vi.fn();
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <LeavingPanel value={{ report, leave: vi.fn() }}>{children}</LeavingPanel>
    );
    const { result, rerender, unmount } = renderHook((entered: unknown[]) => useEntered(entered), {
      wrapper,
      initialProps: ['Rent', { amount: 5 }],
    });
    expect(result.current.isChanged).toBe(false);
    rerender(['Rent', { amount: 6 }]);
    expect(result.current.isChanged).toBe(true);
    expect(report).toHaveBeenLastCalledWith(true);
    rerender(['Rent', { amount: 5 }]);
    expect(result.current.isChanged).toBe(false);
    unmount();
    expect(report).toHaveBeenLastCalledWith(false);
  });

  it('has nothing to ask outside a panel', () => {
    const go = vi.fn();
    const { result } = renderHook(() => useEntered(['a']));
    result.current.leave(go);
    expect(go).toHaveBeenCalledOnce();
  });
});
