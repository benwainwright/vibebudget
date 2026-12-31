import type { PayeeSummary } from '@budget/core';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { useCategoryActivityPanel } from '#src/components/features/budget/CategoryActivity/useCategoryActivityPanel.ts';
import { useDeleteButton } from '#src/components/core/DeleteButton/useDeleteButton.ts';
import { useMoreMenu } from '#src/components/core/MoreMenu/useMoreMenu.ts';
import { buildSavingOf } from '#src/components/core/SavedNote/saving.ts';
import { buildDrawerPlace } from '#src/components/core/SlideIn/drawer-place.ts';
import { getLeftTone } from '#src/lib/left-tone.ts';
import { findPositiveAmount } from '#src/lib/positive-amount.ts';
import { arrangePayees } from '#src/pages/PayeesPage/Payees/arrange-payees.ts';
import { usePayeeSearch } from '#src/pages/PayeesPage/Payees/usePayeeSearch.ts';

describe('useMoreMenu', () => {
  it('does what an item does, or asks first', () => {
    const onChoose = vi.fn();
    const ask = { warning: 'Sure?', onConfirm: vi.fn() };
    const { result } = renderHook(() =>
      useMoreMenu([
        { key: 'edit', icon: null, label: 'Edit', onChoose },
        { key: 'delete', icon: null, label: 'Delete', ask },
      ]),
    );
    act(() => result.current.menuItems[0]?.onClick());
    expect(onChoose).toHaveBeenCalledOnce();
    expect(result.current.asked).toBeNull();
    act(() => result.current.menuItems[1]?.onClick());
    expect(result.current.asked).toBe(ask);
    act(() => {
      result.current.closeBubble(true);
    });
    expect(result.current.asked).toBe(ask);
    act(() => {
      result.current.closeBubble(false);
    });
    expect(result.current.asked).toBeNull();
  });
});

describe('useDeleteButton', () => {
  it('opens once pressed, or straight away when asked to', () => {
    const { result } = renderHook(() => useDeleteButton(false));
    expect(result.current).toMatchObject({ isOpen: false, isUsed: false });
    act(() => {
      result.current.open();
    });
    expect(result.current).toMatchObject({ isOpen: true, isUsed: true });
    act(() => {
      result.current.close();
    });
    expect(result.current).toMatchObject({ isOpen: false, isUsed: true });
    expect(renderHook(() => useDeleteButton(true)).result.current).toMatchObject({ isOpen: true, isUsed: true });
  });
});

describe('useCategoryActivityPanel', () => {
  it('opens and closes', () => {
    const { result } = renderHook(useCategoryActivityPanel);
    act(() => {
      result.current.open();
    });
    expect(result.current.isOpen).toBe(true);
    act(() => {
      result.current.close();
    });
    expect(result.current.isOpen).toBe(false);
  });
});

describe('usePayeeSearch', () => {
  it('starts at the payee linked to, and knows once something else was typed', () => {
    const { result } = renderHook(() => usePayeeSearch('Cafe'));
    expect(result.current).toMatchObject({ search: 'Cafe', isSearched: false });
    act(() => {
      result.current.searchFor('tesco');
    });
    expect(result.current).toMatchObject({ search: 'tesco', isSearched: true });
  });
});

interface Settings {
  early?: number;
  late?: number;
}

describe('savingOf', () => {
  it('says something was saved only for the setting that was sent', () => {
    const saved = { isSuccess: true, submittedAt: 5, variables: { early: 3 } as Settings };
    expect(buildSavingOf(saved, 'early')).toEqual({ isSuccess: true, submittedAt: 5 });
    expect(buildSavingOf(saved, 'late')).toEqual({ isSuccess: false, submittedAt: 5 });
    expect(buildSavingOf<Settings>({ ...saved, variables: undefined }, 'early').isSuccess).toBe(false);
    expect(buildSavingOf({ ...saved, isSuccess: false }, 'early').isSuccess).toBe(false);
  });
});

describe('drawerPlace', () => {
  it('slides up on a phone, and in from the side on a computer, wider for lists', () => {
    expect(buildDrawerPlace({ isNarrow: true })).toEqual({ placement: 'bottom', size: '85%' });
    expect(buildDrawerPlace({ isNarrow: true, short: true })).toEqual({ placement: 'bottom', size: 'auto' });
    expect(buildDrawerPlace({ isNarrow: false })).toEqual({ placement: 'right', size: '26.25rem' });
    expect(buildDrawerPlace({ isNarrow: false, isWide: true })).toEqual({ placement: 'right', size: '35rem' });
    expect(buildDrawerPlace({ isNarrow: false, isWide: true, width: '90%' })).toEqual({ placement: 'right', size: '90%' });
  });
});

describe('inPayeeOrder', () => {
  it('sorts by any column, both ways', () => {
    const payees = [
      { name: 'b', count: 1, lastDate: '2026-12-03' },
      { name: 'a', count: 3, lastDate: '2026-12-01' },
      { name: 'c', count: 2, lastDate: '2026-12-02' },
    ] as unknown as PayeeSummary[];
    const names = (key: 'name' | 'count' | 'lastDate', order: 'ascend' | 'descend') =>
      arrangePayees(payees, { key, order })
        .map(({ name }) => name)
        .join('');
    expect([names('name', 'ascend'), names('name', 'descend')]).toEqual(['abc', 'cba']);
    expect([names('count', 'ascend'), names('count', 'descend')]).toEqual(['bca', 'acb']);
    expect([names('lastDate', 'ascend'), names('lastDate', 'descend')]).toEqual(['acb', 'bca']);
  });
});

describe('what amounts mean', () => {
  it('colours what is left by whether it is enough', () => {
    expect([getLeftTone(-1, 0), getLeftTone(5, 3), getLeftTone(5, 0), getLeftTone(0, 0)]).toEqual([
      'danger',
      'warning',
      'success',
      'secondary',
    ]);
  });

  it('takes only amounts above nothing', () => {
    expect(['12.50', '0', '-3', 'x', ''].map((text) => findPositiveAmount(text))).toEqual([1250, null, null, null, null]);
  });
});
