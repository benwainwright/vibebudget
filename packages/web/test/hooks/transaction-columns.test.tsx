import type { ColumnWidths } from '#src/components/domain/transactions/TransactionTable/column-widths.ts';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { tokenStore } from '#src/api/token-store.ts';
import { useRowMenu } from '#src/components/core/RowMenu/useRowMenu.ts';
import { useColumnChoice } from '#src/components/domain/transactions/TransactionTable/useColumnChoice.ts';
import { useColumnHandle } from '#src/components/domain/transactions/TransactionTable/useColumnHandle.ts';
import { useListLayout } from '#src/components/domain/transactions/TransactionTable/useListLayout.ts';
import { useTransactionTable } from '#src/components/domain/transactions/TransactionTable/useTransactionTable.ts';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import { useIsMedia } from '#src/lib/useIsMedia.ts';
import { onPhone } from '#test/support/harness.tsx';

const signInAs = (sub: string) => {
  tokenStore.set(`header.${btoa(JSON.stringify({ sub }))}.signature`);
};

const screenMatching = (isMatch: (query: string) => boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: isMatch(query),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useColumnChoice', () => {
  it('remembers each person’s columns apart', () => {
    signInAs('ben');
    const first = renderHook(useColumnChoice);
    expect(first.result.current).toMatchObject({ hidden: [], widths: {} });
    act(() => {
      first.result.current.show('memo', false);
    });
    act(() => {
      first.result.current.show('note', false);
    });
    act(() => {
      first.result.current.resize({ payee: 300 });
    });
    act(() => {
      first.result.current.show('memo', true);
    });
    const kept = { hidden: ['note'], widths: { payee: 300 } };
    expect(first.result.current).toMatchObject(kept);
    signInAs('sam');
    expect(renderHook(useColumnChoice).result.current).toMatchObject({ hidden: [], widths: {} });
    signInAs('ben');
    expect(renderHook(useColumnChoice).result.current).toMatchObject(kept);
  });

  it('goes back to how they came, also when what’s saved makes no sense', () => {
    signInAs('ben');
    localStorage.setItem('budget.transaction-columns.ben', JSON.stringify({ hidden: ['nonsense'], widths: {} }));
    const { result } = renderHook(useColumnChoice);
    expect(result.current.hidden).toEqual([]);
    act(() => {
      result.current.show('date', false);
    });
    act(() => {
      result.current.reset();
    });
    expect(result.current).toMatchObject({ hidden: [], widths: {} });
  });
});

describe('useTransactionTable', () => {
  it('shows a drag as it goes, and keeps it only once it’s done', () => {
    const onResize = vi.fn();
    const { result } = renderHook(() => useTransactionTable({ widths: { payee: 100 }, onResize }));
    act(() => {
      result.current.onDrag({ payee: 150 });
    });
    expect(result.current.widths).toEqual({ payee: 150 });
    expect(onResize).not.toHaveBeenCalled();
    act(() => {
      result.current.onDone({ payee: 160 });
    });
    expect(onResize).toHaveBeenCalledWith({ payee: 160 });
    expect(result.current.widths).toEqual({ payee: 100 });
  });

  it('goes back to how it was when a drag is cancelled', () => {
    const onResize = vi.fn();
    const { result } = renderHook(() => useTransactionTable({ widths: { payee: 100 }, onResize }));
    act(() => {
      result.current.onDrag({ payee: 150 });
    });
    act(() => {
      result.current.onCancel();
    });
    expect(result.current.widths).toEqual({ payee: 100 });
    expect(onResize).not.toHaveBeenCalled();
  });
});

const point = (type: string, clientX: number) => {
  fireEvent(screen.getAllByRole('slider')[0]!, Object.assign(new MouseEvent(type, { clientX, bubbles: true }), { pointerId: 1 }));
};

describe('useColumnHandle', () => {
  const [onDrag, onDone] = [vi.fn<(widths: ColumnWidths) => void>(), vi.fn<(widths: ColumnWidths) => void>()];
  const onCancel = vi.fn();

  function Handle() {
    const { width, ...handlers } = useColumnHandle({ before: 'payee', after: 'category', onDrag, onDone, onCancel });
    return <button type="button" role="slider" aria-valuenow={width} {...handlers} />;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 40));
    render(
      <table>
        <thead>
          <tr>
            <th data-column="payee">
              <Handle />
            </th>
            <th data-column="category">
              <Handle />
            </th>
            <th data-column="nonsense" />
          </tr>
        </thead>
      </table>,
    );
  });

  it('moves the boundary between two columns with the mouse', () => {
    point('pointermove', 50);
    point('pointerup', 50);
    expect(onDrag).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    point('pointerdown', 100);
    point('pointermove', 130);
    expect(onDrag).toHaveBeenCalledExactlyOnceWith({ payee: 230, category: 170 });
    point('pointerup', 80);
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ payee: 180, category: 220 });
    point('pointermove', 10);
    expect(onDrag).toHaveBeenCalledOnce();
  });

  it('stops when the browser takes the drag over, as for a scroll', () => {
    point('pointerdown', 100);
    point('pointermove', 130);
    point('pointercancel', 130);
    expect(onCancel).toHaveBeenCalledOnce();
    point('pointermove', 300);
    point('pointerup', 300);
    expect(onDrag).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('moves it with the arrow keys, and leaves other keys alone', () => {
    const handle = screen.getAllByRole('slider')[0]!;
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    fireEvent.keyDown(handle, { key: 'Enter' });
    expect(onDone.mock.calls).toEqual([[{ payee: 210, category: 190 }], [{ payee: 190, category: 210 }]]);
  });

  it('says how wide the column is, and goes between handles with the up and down arrows', () => {
    const [first, second] = screen.getAllByRole('slider') as [HTMLElement, HTMLElement];
    expect(first).toHaveAttribute('aria-valuenow', '230');
    act(() => {
      first.focus();
    });
    expect(first).toHaveAttribute('aria-valuenow', '200');
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(first).toHaveAttribute('aria-valuenow', '210');
    fireEvent.keyDown(first, { key: 'ArrowUp' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: 'ArrowDown' });
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: 'ArrowUp' });
    expect(first).toHaveFocus();
  });
});

describe('useListLayout', () => {
  it('is a table where there’s room, then two lines, then the phone’s', () => {
    expect(renderHook(useListLayout).result.current).toBe('table');
    screenMatching((query) => query === '(min-width: 48em)');
    expect(renderHook(useListLayout).result.current).toBe('two-line');
    onPhone();
    expect(renderHook(useListLayout).result.current).toBe('phone');
  });
});

describe('useIsMedia and useHasMouse', () => {
  it('ask the browser', () => {
    screenMatching((query) => query.includes('pointer: fine'));
    expect(renderHook(useHasMouse).result.current).toBe(true);
    expect(renderHook(() => useIsMedia('(min-width: 1px)')).result.current).toBe(false);
  });
});

describe('useRowMenu', () => {
  it('opens at a place, and gives the focus back without scrolling when it closes', () => {
    render(<button type="button">Opener</button>);
    const opener = screen.getByRole('button');
    opener.focus();
    const { result } = renderHook(useRowMenu);
    const place = { left: 5, top: 6 };
    act(() => {
      result.current.openMenu([], place);
    });
    expect(result.current.menu).toMatchObject({ items: [], place });
    opener.blur();
    const focus = vi.spyOn(opener, 'focus');
    act(() => {
      result.current.closeMenu();
    });
    expect(result.current.menu).toBeNull();
    expect(opener).toHaveFocus();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });

  it('rings its items only for the keyboard', () => {
    const { result } = renderHook(useRowMenu);
    act(() => {
      result.current.showRing();
    });
    expect(result.current.menu).toBeNull();
    act(() => {
      result.current.openMenu([], { left: 5, top: 6 });
    });
    expect(result.current.menu).toMatchObject({ isRinged: false });
    act(() => {
      result.current.showRing();
    });
    expect(result.current.menu).toMatchObject({ isRinged: true });
  });

  it('closes with nothing to give the focus back to', () => {
    const { result } = renderHook(useRowMenu);
    act(() => {
      result.current.closeMenu();
    });
    expect(result.current.menu).toBeNull();
  });
});
