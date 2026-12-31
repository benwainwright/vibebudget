import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { useAnnouncedText } from '#src/components/core/Announced/useAnnouncedText.ts';
import { Announcer } from '#src/components/core/Announcer/Announcer.tsx';
import { useKeptFocus } from '#src/components/features/frame/Layout/useKeptFocus.ts';
import { SearchBox } from '#src/components/core/SearchBox.tsx';
import { buildPausable } from '#src/lib/pausable.ts';
import { useNoticeButtons } from '#src/notify/NoticeButtons/useNoticeButtons.ts';
import { useNoticeKey } from '#src/notify/NotificationHolder/useNoticeKey.ts';
import { notifyUndoable, UNDO_MS } from '#src/notify/notify.ts';

const SETTLED_MS = 1000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('pausable', () => {
  it('waits only while it isn’t paused, however often it’s asked to', () => {
    const then = vi.fn();
    const timer = buildPausable(then, 100);
    vi.advanceTimersByTime(60);
    timer.pause();
    timer.pause();
    vi.advanceTimersByTime(500);
    timer.resume();
    timer.resume();
    vi.advanceTimersByTime(39);
    expect(then).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(then).toHaveBeenCalledOnce();
  });

  it('never starts again once stopped', () => {
    const then = vi.fn();
    const timer = buildPausable(then, 100);
    timer.stop();
    timer.resume();
    vi.advanceTimersByTime(500);
    expect(then).not.toHaveBeenCalled();
  });
});

function Page() {
  useKeptFocus();
  return <button type="button">On the page</button>;
}

async function undoable() {
  const undo = vi.fn();
  render(
    <Providers env="test">
      <Page />
    </Providers>,
  );
  const onPage = screen.getByRole('button', { name: 'On the page' });
  act(() => {
    onPage.focus();
    notifyUndoable('Deleted Rent', undo);
  });
  await wait(SETTLED_MS);
  return { undo, onPage };
}

const undoButton = () => screen.queryByRole('button', { name: 'Undo' });

describe('a notice with a button', () => {
  it('goes by itself after a while', async () => {
    await undoable();
    expect(undoButton()).toBeInTheDocument();
    await wait(UNDO_MS + SETTLED_MS);
    expect(undoButton()).not.toBeInTheDocument();
  });

  it('lets each of two alike be undone, and gives the second its full time', async () => {
    const { undo } = await undoable();
    await wait(UNDO_MS - 2 * SETTLED_MS);
    const undoSecond = vi.fn();
    act(() => {
      notifyUndoable('Deleted Rent', undoSecond);
    });
    await wait(SETTLED_MS / 2);
    expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(2);
    await wait(2 * SETTLED_MS);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undoSecond).toHaveBeenCalledOnce();
    expect(undo).not.toHaveBeenCalled();
  });

  it('is reached with F8, stays while the focus is in it, and gives it back', async () => {
    const { undo, onPage } = await undoable();
    fireEvent.keyDown(document, { key: 'F7' });
    expect(onPage).toHaveFocus();
    fireEvent.keyDown(document, { key: 'F8' });
    expect(undoButton()).toHaveFocus();
    await wait(UNDO_MS * 2);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledOnce();
    await wait(SETTLED_MS);
    expect(undoButton()).not.toBeInTheDocument();
    expect(onPage).toHaveFocus();
  });

  it('remembers where you were when you go between things in it', async () => {
    const { onPage } = await undoable();
    fireEvent.keyDown(document, { key: 'F8' });
    act(() => {
      screen.getByRole('button', { name: /close/i }).focus();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await wait(SETTLED_MS);
    expect(onPage).toHaveFocus();
  });

  it('stays while the pointer is on it', async () => {
    await undoable();
    const notice = screen.getByRole('button', { name: 'Undo' }).closest('.ant-notification-notice') as Element;
    fireEvent(notice, new Event('pointerenter'));
    fireEvent(notice, new Event('focusin'));
    fireEvent(notice, new Event('focusout'));
    await wait(UNDO_MS * 2);
    expect(undoButton()).toBeInTheDocument();
    fireEvent(notice, new Event('pointerleave'));
    await wait(UNDO_MS + SETTLED_MS);
    expect(undoButton()).not.toBeInTheDocument();
  });
});

describe('useNoticeButtons', () => {
  it('starts the clock again when the notice goes', () => {
    const timer = { pause: vi.fn(), resume: vi.fn(), stop: vi.fn() };
    const { result, unmount } = renderHook(() => useNoticeButtons(timer));
    expect(result.current.hasMouse).toBe(true);
    unmount();
    expect(timer.resume).toHaveBeenCalledOnce();
  });
});

describe('useNoticeKey', () => {
  it('does nothing with no notice to go to', () => {
    renderHook(useNoticeKey);
    fireEvent.keyDown(document, { key: 'F8' });
    expect(document.body).toHaveFocus();
  });
});

const spoken = () => screen.getAllByTestId('announcer').map(({ textContent }) => textContent);

describe('Announced', () => {
  it('says what’s new only in the newest announcer, at once when asked to', async () => {
    render(
      <>
        <Announcer />
        <Announcer />
        <Announced text="1 chosen" />
      </>,
    );
    await wait(SETTLED_MS);
    expect(spoken()).toEqual(['', '']);
    renderHook(() => {
      useAnnouncedText({ text: 'No payees match “x”.', atOnce: true });
    });
    await wait(SETTLED_MS);
    expect(spoken()).toEqual(['', 'No payees match “x”.']);
  });
});

const box = (value: string, found: number) => (
  <>
    <Announcer />
    <SearchBox what="payees" value={value} found={found} onChange={vi.fn()} />
  </>
);

describe('SearchBox', () => {
  it('says how many it found, once there’s a search', async () => {
    const { rerender } = render(box('', 9));
    for (const { value, found, said } of [
      { value: ' ', found: 8, said: '' },
      { value: 'te', found: 3, said: 'Showing 3 payees' },
      { value: 'tex', found: 0, said: 'Showing 3 payees' },
    ]) {
      rerender(box(value, found));
      await wait(SETTLED_MS);
      expect(spoken()).toEqual([said]);
    }
  });
});
