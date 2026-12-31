import { DASHBOARD_SECTIONS } from '@budget/core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useArrangedOrder } from '#src/pages/DashboardPage/DashboardSections/useArrangedOrder.ts';
import { useShownSections } from '#src/pages/DashboardPage/DashboardSections/useShownSections.ts';
import { onPhone } from '#test/support/harness.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useIsAtLeast', () => {
  it('knows the width from the start, follows it as it changes, and stops when it goes', () => {
    const screen = Object.assign(new EventTarget(), { matches: false });
    const stop = vi.spyOn(screen, 'removeEventListener');
    const matchMedia = vi.fn(() => screen);
    vi.stubGlobal('matchMedia', matchMedia);
    const widths: boolean[] = [];
    const { unmount } = renderHook(() => {
      widths.push(useIsAtLeast('md'));
    });
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 48em)');
    expect(widths).toEqual([false]);
    act(() => {
      screen.matches = true;
      screen.dispatchEvent(new Event('change'));
    });
    expect(widths.at(-1)).toBe(true);
    stop.mockClear();
    unmount();
    expect(stop).toHaveBeenCalledOnce();
  });
});

function drawn() {
  const counts: number[] = [];
  renderHook(() => {
    counts.push(useShownSections({ order: ['accounts', 'forecast', 'overspent', 'summary', 'upcoming'], hidden: ['forecast'] }).length);
  });
  return [...new Set(counts)];
}

describe('useArrangedOrder', () => {
  it('starts with what’s recent on a computer, and keeps the usual order on a phone', () => {
    const { result, unmount } = renderHook(() => useArrangedOrder(DASHBOARD_SECTIONS));
    expect(result.current[0]).toBe('uncategorised');
    unmount();
    onPhone();
    expect(renderHook(() => useArrangedOrder(DASHBOARD_SECTIONS)).result.current).toEqual(DASHBOARD_SECTIONS);
  });
});

describe('useShownSections', () => {
  it('leaves out what’s hidden, and draws both columns at once', () => {
    expect(drawn()).toEqual([4]);
  });

  it('draws every card at once on a phone', () => {
    onPhone();
    expect(drawn()).toEqual([4]);
  });
});
