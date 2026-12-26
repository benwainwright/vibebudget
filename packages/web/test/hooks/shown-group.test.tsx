import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GroupRowsProperties } from '#src/pages/BudgetPage/GroupRows/GroupRows.tsx';
import { useScreenWatch } from '#src/pages/BudgetPage/GroupRows/useScreenWatch.ts';
import { useShownGroup } from '#src/pages/BudgetPage/GroupRows/useShownGroup.ts';
import { FakeObserver, watchers } from '#test/support/fake-observer.ts';

const drawn: string[] = [];

function Group({ month }: { readonly month: string }) {
  const { watch, shown } = useShownGroup({ month } as GroupRowsProperties);
  drawn.push(shown.month);
  return <div ref={watch}>{shown.month}</div>;
}

function Watched() {
  const { isOnScreen, watch } = useScreenWatch();
  return <div ref={watch}>{isOnScreen ? 'seen' : 'unseen'}</div>;
}

beforeEach(() => {
  watchers.length = 0;
  drawn.length = 0;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const report = (isIntersecting: boolean) => {
  act(() => {
    watchers.at(-1)?.report([{ isIntersecting: !isIntersecting }, { isIntersecting }]);
  });
};

describe('useScreenWatch', () => {
  it('follows whether it can be seen, and stops when it goes', () => {
    const { container, unmount } = render(<Watched />);
    expect(watchers[0]?.watched).toEqual([container.firstElementChild]);
    expect(container.textContent).toBe('seen');
    report(false);
    expect(container.textContent).toBe('unseen');
    report(true);
    expect(container.textContent).toBe('seen');
    unmount();
    expect(watchers[0]?.isStopped).toBe(true);
  });

  it('takes it as seen when the browser can’t say', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    expect(render(<Watched />).container.textContent).toBe('seen');
    expect(watchers).toEqual([]);
  });
});

describe('useShownGroup', () => {
  it('changes at once on screen, and just after off it', () => {
    const { container, rerender } = render(<Group month="2026-12" />);
    drawn.length = 0;
    rerender(<Group month="2027-01" />);
    expect(drawn[0]).toBe('2027-01');
    report(false);
    drawn.length = 0;
    rerender(<Group month="2027-02" />);
    expect(drawn).toEqual(['2027-01', '2027-02']);
    expect(container.textContent).toBe('2027-02');
  });
});
