import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'bun:test';
import { useDatePanel } from '#src/components/core/DatePanel/useDatePanel.ts';
import { useFocusOnceOpen } from '#src/components/core/FocusOnceOpen/useFocusOnceOpen.ts';
import { focusInView } from '#src/lib/focus-in-view.ts';
import * as notify from '#src/notify/notify.ts';
import { useMoneyInput } from '#src/components/domain/money/MoneyInput/useMoneyInput.ts';
import { useNumberField } from '#src/components/core/NumberField/useNumberField.ts';
import { Settled } from '#src/components/core/SlideIn/useSettled.ts';

describe('useDatePanel', () => {
  it('shows the month of what’s typed, once it’s a date', () => {
    const { result, rerender } = renderHook((typed: string) => useDatePanel({ typed, onPick: vi.fn() }), { initialProps: '2026-03-04' });
    expect(result.current.shown.format('YYYY-MM')).toBe('2026-03');
    rerender('2026-0');
    expect(result.current.shown.format('YYYY-MM')).toBe('2026-03');
    rerender('2026-05-01');
    expect(result.current.shown.format('YYYY-MM')).toBe('2026-05');
  });

  it('picks a date, but not when only the month changes', () => {
    const onPick = vi.fn();
    const { result } = renderHook(() => useDatePanel({ typed: '2026-03-04', onPick }));
    const later = result.current.shown.add(1, 'month');
    act(() => {
      result.current.select(later, { source: 'month' });
    });
    expect(onPick).not.toHaveBeenCalled();
    act(() => {
      result.current.select(later, { source: 'date' });
    });
    expect(onPick).toHaveBeenCalledWith('2026-04-04');
  });
});

describe('useFocusOnceOpen', () => {
  it('waits for the panel to settle, then focuses the first field', () => {
    const box = document.createElement('div');
    box.append(document.createElement('input'));
    document.body.append(box);
    const Holder = ({ children }: { readonly children: React.ReactNode }) => <Settled value={state.isSettled}>{children}</Settled>;
    const state = { isSettled: false };
    const { result, rerender } = renderHook(() => useFocusOnceOpen(true), { wrapper: Holder });
    result.current.field.current = box;
    expect(document.body).toHaveFocus();
    state.isSettled = true;
    rerender();
    expect(box.querySelector('input')).toHaveFocus();
    box.remove();
  });
});

const typing = (text: string) => {
  const onCommit = vi.fn();
  const hook = renderHook((value: number) => useMoneyInput({ label: 'Fun', value, onCommit }), { initialProps: 1000 });
  act(() => {
    hook.result.current.setText(text);
  });
  act(() => {
    hook.result.current.commit();
  });
  return { ...hook, onCommit };
};

describe('useMoneyInput', () => {
  it.each([
    { text: '12.5', shown: '12.50', saved: [[1250]] },
    { text: '+5', shown: '15.00', saved: [[1500]] },
    { text: 'nonsense', shown: '10.00', saved: [] },
    { text: '10', shown: '10.00', saved: [] },
    { text: '10.00', shown: '10.00', saved: [] },
  ])('reads “$text” as $shown', ({ text, shown, saved }) => {
    const { result, onCommit } = typing(text);
    expect(result.current.text).toBe(shown);
    expect(onCommit.mock.calls).toEqual<unknown>(saved);
  });

  it('says when what was typed isn’t an amount', () => {
    const say = vi.spyOn(notify, 'notifyInfo');
    typing('12.5');
    expect(say).not.toHaveBeenCalled();
    typing('lots');
    expect(say).toHaveBeenCalledExactlyOnceWith('“lots” isn’t an amount, so “Fun” is still £10.00');
  });

  it('follows the value when it changes elsewhere', () => {
    const { result, rerender } = typing('12.5');
    rerender(300);
    expect(result.current.text).toBe('3.00');
  });

  it('leaves the field on Enter and starts again on Escape', () => {
    const { result } = typing('10.00');
    const blur = vi.fn();
    const press = (key: string) => {
      act(() => {
        result.current.onKeyDown({ key, currentTarget: { blur, closest: () => null }, preventDefault: vi.fn() } as never);
      });
    };
    act(() => {
      result.current.setText('99');
    });
    press('a');
    expect(blur).not.toHaveBeenCalled();
    press('Enter');
    expect(blur).toHaveBeenCalledOnce();
    press('Escape');
    expect(result.current.text).toBe('10.00');
  });
});

describe('focusInView', () => {
  it('moves the page no further than it has to', () => {
    const field = document.createElement('input');
    document.body.append(field);
    const [focus, scroll] = [vi.spyOn(field, 'focus'), vi.spyOn(field, 'scrollIntoView')];
    focusInView(field);
    expect(field).toHaveFocus();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(scroll.mock.calls).toEqual([[{ block: 'nearest', inline: 'nearest' }]]);
    field.remove();
  });
});

describe('useNumberField', () => {
  it('keeps what’s typed', () => {
    const { result } = renderHook(useNumberField);
    expect(result.current.typed).toBeNull();
    act(() => {
      result.current.setTyped(4);
    });
    expect(result.current.typed).toBe(4);
  });
});
