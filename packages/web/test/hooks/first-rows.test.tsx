import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { useIsReturning } from '#src/app/AppRoutes/useIsReturning.ts';
import { listFirstRows } from '#src/components/core/FirstRows/first-rows.ts';
import { Returning } from '#src/components/core/FirstRows/returning-context.ts';
import { useFirstRows } from '#src/components/core/FirstRows/useFirstRows.ts';
import { useIsAllDrawn } from '#src/components/core/FirstRows/useIsAllDrawn.ts';
import { useStartAtTop } from '#src/components/features/frame/Layout/useStartAtTop.ts';

const items = ['a', 'b', 'c', 'd'];

const Back = ({ children }: { readonly children: ReactNode }) => <Returning.Provider value>{children}</Returning.Provider>;

const Router = ({ children }: { readonly children: ReactNode }) => <MemoryRouter initialEntries={['/']}>{children}</MemoryRouter>;

const setScreenHeight = (height: number) => {
  Reflect.set(globalThis, 'innerHeight', height);
};

const TALL_ITEM_ROWS = 12;

function drawnBy({ wrapper, rowsIn = () => TALL_ITEM_ROWS }: { wrapper?: typeof Back; rowsIn?: () => number } = {}) {
  const drawn: string[] = [];
  renderHook(
    () => {
      drawn.push(useFirstRows({ items, rowsIn }).join(''));
    },
    { wrapper },
  );
  return [...new Set(drawn)];
}

describe('firstRows', () => {
  it('takes as many as fill the screen', () => {
    expect(listFirstRows({ items, count: 3 })).toEqual(['a', 'b', 'c']);
    expect(listFirstRows({ items, count: 10 })).toEqual(items);
    expect(listFirstRows({ items, count: 5, rowsIn: () => 3 })).toEqual(['a', 'b']);
  });
});

describe('useFirstRows', () => {
  const usualHeight = window.innerHeight;

  beforeEach(() => {
    setScreenHeight(768);
  });

  afterEach(() => {
    setScreenHeight(usualHeight);
  });

  it('draws the first screen, then the rest', () => {
    expect(drawnBy()).toEqual(['ab', 'abcd']);
  });

  it('draws all that a taller screen shows at once', () => {
    setScreenHeight(1440);
    expect(drawnBy()).toEqual(['abcd']);
  });

  it('draws everything at once when it all fits', () => {
    expect(drawnBy({ rowsIn: () => 1 })).toEqual(['abcd']);
  });

  it('draws everything at once on going back, so the page can return to its place', () => {
    expect(drawnBy({ wrapper: Back })).toEqual(['abcd']);
  });
});

describe('useIsReturning', () => {
  it('tells going back from opening a page', async () => {
    const { result } = renderHook(() => ({ isReturning: useIsReturning(), navigate: useNavigate() }), { wrapper: Router });
    expect(result.current.isReturning).toBe(false);
    await act(() => result.current.navigate('/rules'));
    expect(result.current.isReturning).toBe(false);
    await act(() => result.current.navigate(-1));
    expect(result.current.isReturning).toBe(true);
  });
});

describe('useStartAtTop', () => {
  const page = document.documentElement;

  function visit({ from, to, wrapper }: { from: string; to: string; wrapper?: typeof Back }) {
    const { rerender } = renderHook(
      (path) => {
        useStartAtTop(path);
      },
      { initialProps: from, wrapper },
    );
    page.scrollTop = 300;
    rerender(to);
    return page.scrollTop;
  }

  afterEach(() => {
    page.scrollTop = 0;
  });

  it('opens a new page at the top', () => {
    expect(visit({ from: '/', to: '/rules' })).toBe(0);
  });

  it('stays put from one month to the next', () => {
    expect(visit({ from: '/budget/2026-12', to: '/budget/2027-01' })).toBe(300);
  });

  it('leaves the place alone on going back', () => {
    expect(visit({ from: '/', to: '/rules', wrapper: Back })).toBe(300);
  });
});

describe('useIsAllDrawn', () => {
  it('waits for the first screen', () => {
    const drawn: boolean[] = [];
    renderHook(() => {
      drawn.push(useIsAllDrawn());
    });
    expect([...new Set(drawn)]).toEqual([false, true]);
  });
});
