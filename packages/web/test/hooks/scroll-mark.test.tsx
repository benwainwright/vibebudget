import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { ScrollMark } from '#src/components/core/ScrollMark/ScrollMark.tsx';
import { mockApi, renderApp } from '#test/support/harness.tsx';
import { useScrollMark } from '#src/components/core/ScrollMark/useScrollMark.ts';

function pageOf({ height, scrolledTo }: { height: number; scrolledTo: number }) {
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(height);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(500);
  vi.spyOn(document.documentElement, 'scrollTop', 'get').mockReturnValue(scrolledTo);
}

const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const scrollPage = (query: RegExp) => {
  vi.useRealTimers();
  pageOf({ height: 1000, scrolledTo: 500 });
  vi.stubGlobal('matchMedia', (asked: string) => Object.assign(new EventTarget(), { matches: query.test(asked), media: asked }));
  mockApi({});
  const { container } = renderApp('/settings');
  fireEvent.scroll(document);
  return container.querySelector('[data-scroll-mark]');
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useScrollMark', () => {
  it('shows where the page is while it scrolls, and hides soon after it stops', () => {
    pageOf({ height: 2000, scrolledTo: 750 });
    const { result } = renderHook(useScrollMark);
    expect(result.current).toEqual({ place: undefined, isScrolling: false });
    fireEvent.scroll(document);
    const place = { top: '50%', height: '25%' };
    expect(result.current).toEqual({ place, isScrolling: true });
    wait(600);
    fireEvent.scroll(document);
    wait(600);
    expect(result.current.isScrolling).toBe(true);
    wait(600);
    expect(result.current).toEqual({ place, isScrolling: false });
  });

  it('has nothing to show on a page that fits', () => {
    pageOf({ height: 500, scrolledTo: 0 });
    const { result } = renderHook(useScrollMark);
    fireEvent.scroll(document);
    expect(result.current.place).toBeUndefined();
  });

  it('stops listening when it goes', () => {
    const { unmount } = renderHook(useScrollMark);
    fireEvent.scroll(document);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.scroll(document);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('ScrollMark', () => {
  it('draws the mark as far down as the page is, out of screen readers’ way', () => {
    pageOf({ height: 1000, scrolledTo: 500 });
    const { container } = render(<ScrollMark />);
    expect(container).toBeEmptyDOMElement();
    fireEvent.scroll(document);
    const track = container.firstElementChild;
    expect(track).toHaveAttribute('aria-hidden', 'true');
    expect(track).toHaveAttribute('data-scroll-mark', 'shown');
    expect(track?.firstElementChild).toHaveStyle({ top: '100%', height: '50%' });
    wait(1000);
    expect(track).toHaveAttribute('data-scroll-mark', 'hidden');
  });
});

describe('the app', () => {
  it('marks the place when it’s installed', () => {
    expect(scrollPage(/min-width|display-mode/)).toBeInTheDocument();
  });

  it('leaves that to the browser’s own scrollbar otherwise', () => {
    expect(scrollPage(/min-width/)).not.toBeInTheDocument();
  });
});
