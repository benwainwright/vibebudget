import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { useSearchBar } from '#src/pages/TransactionsPage/useSearchBar.ts';

function Page({ isEmpty = false }: { readonly isEmpty?: boolean }) {
  const { page, bar } = useSearchBar();
  return <div ref={page}>{!isEmpty && <div ref={bar} />}</div>;
}

const observing = () => {
  const [resized, observe, disconnect] = [vi.fn(), vi.fn(), vi.fn()];
  class FakeObserver {
    public observe = observe;
    public disconnect = disconnect;
    public constructor(callback: () => void) {
      resized.mockImplementation(callback);
    }
  }
  vi.stubGlobal('ResizeObserver', FakeObserver);
  return { resized, observe, disconnect };
};

describe('useSearchBar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tells the page how tall the bar is each time that changes', () => {
    const { resized, observe, disconnect } = observing();
    const { container, unmount } = render(<Page />);
    const page = container.firstElementChild as HTMLElement;
    const bar = page.firstElementChild as HTMLElement;
    expect(observe).toHaveBeenCalledWith(bar);
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ height: 70 } as DOMRect);
    resized();
    expect(page.style.getPropertyValue('--search-bar-height')).toBe('70px');
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('watches nothing without a bar', () => {
    const { observe } = observing();
    render(<Page isEmpty />);
    expect(observe).not.toHaveBeenCalled();
  });
});
