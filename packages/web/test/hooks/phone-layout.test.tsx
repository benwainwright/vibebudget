import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { TitleSlot } from '#src/components/core/PageHeader/title-slot.ts';
import { useTitleSlot } from '#src/components/core/PageHeader/useTitleSlot.ts';
import { ReportScroll } from '#src/components/features/reports/ReportTable/ReportScroll.tsx';
import { useNewestInView } from '#src/components/features/reports/ReportTable/useNewestInView.ts';
import { useEditing } from '#src/pages/BudgetPage/useEditing.ts';

const report = (months: string[]) => (
  <ReportScroll months={months}>
    <table>
      <thead>
        <tr>
          <th className="sticky-left">Category</th>
          <th data-newest>{months.at(-1)}</th>
        </tr>
      </thead>
    </table>
  </ReportScroll>
);

describe('useTitleSlot', () => {
  it('gives where the page’s title goes, if not on the page itself', () => {
    expect(renderHook(useTitleSlot).result.current).toBeNull();
    const slot = document.createElement('div');
    const { result } = renderHook(useTitleSlot, { wrapper: ({ children }) => <TitleSlot value={slot}>{children}</TitleSlot> });
    expect(result.current).toBe(slot);
  });
});

describe('useNewestInView', () => {
  it('waits for a table', () => {
    expect(renderHook(() => useNewestInView(['2026-12'])).result.current.current).toBeNull();
  });

  it('scrolls to the newest month, past the names, again when the months change', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(130);
    const { rerender } = render(report(['2026-11', '2026-12']));
    const wrap = screen.getByRole('table').parentElement as HTMLElement;
    expect(wrap.scrollLeft).toBe(770);
    wrap.scrollLeft = 10;
    rerender(report(['2026-11', '2026-12']));
    expect(wrap.scrollLeft).toBe(10);
    rerender(report(['2026-10', '2026-11']));
    expect(wrap.scrollLeft).toBe(770);
    vi.restoreAllMocks();
  });
});

describe('useEditing', () => {
  it('starts with nothing being edited or arranged, and says when something is being added', () => {
    const onAdd = vi.fn();
    const { result } = renderHook(() => useEditing({ onAdd }));
    expect(result.current).toMatchObject({ editing: null, isArranging: false });
    act(() => {
      result.current.setEditing({ kind: 'hidden' });
    });
    expect(onAdd).not.toHaveBeenCalled();
    act(() => {
      result.current.setEditing({ kind: 'new-group' });
      result.current.setIsArranging(true);
    });
    expect(result.current).toMatchObject({ editing: { kind: 'new-group' }, isArranging: true });
    expect(onAdd).toHaveBeenCalledOnce();
  });
});
