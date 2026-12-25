import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MoreRowsProperties } from '../../src/components/MoreRows/MoreRows.tsx';
import { useLoadWhenNear } from '../../src/components/MoreRows/useLoadWhenNear.ts';

type Report = (entries: { isIntersecting: boolean }[]) => void;

const watchers: { report: Report; watched: Element[]; isStopped: boolean }[] = [];

class FakeObserver {
  private readonly watcher;

  public constructor(report: Report) {
    this.watcher = { report, watched: [] as Element[], isStopped: false };
    watchers.push(this.watcher);
  }

  public observe(element: Element) {
    this.watcher.watched.push(element);
  }

  public disconnect() {
    this.watcher.isStopped = true;
  }
}

function EndOfList(properties: MoreRowsProperties) {
  return <div ref={useLoadWhenNear(properties)} data-testid="end" />;
}

beforeEach(() => {
  watchers.length = 0;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useLoadWhenNear', () => {
  it('asks for more only once the end of the list comes near', () => {
    const onMore = vi.fn();
    const { getByTestId, unmount } = render(<EndOfList more onMore={onMore} />);
    const [watcher] = watchers;
    expect(watcher?.watched).toEqual([getByTestId('end')]);
    watcher?.report([{ isIntersecting: false }]);
    expect(onMore).not.toHaveBeenCalled();
    watcher?.report([{ isIntersecting: false }, { isIntersecting: true }]);
    expect(onMore).toHaveBeenCalledOnce();
    unmount();
    expect(watcher?.isStopped).toBe(true);
  });

  it('stops watching while more is loading', () => {
    const onMore = vi.fn();
    const { rerender } = render(<EndOfList more onMore={onMore} />);
    rerender(<EndOfList more loading onMore={onMore} />);
    expect(watchers.map(({ isStopped }) => isStopped)).toEqual([true]);
  });

  it('doesn’t watch when there’s nothing more, or the browser can’t', () => {
    render(<EndOfList more={false} onMore={vi.fn()} />);
    vi.stubGlobal('IntersectionObserver', undefined);
    render(<EndOfList more onMore={vi.fn()} />);
    expect(watchers).toEqual([]);
  });
});
