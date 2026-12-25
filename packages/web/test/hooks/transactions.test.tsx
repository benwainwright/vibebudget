import { act, renderHook } from '@testing-library/react';
import type { SubmitEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { RowContext } from '../../src/components/TransactionRow/row-context.ts';
import { useSplitEditor } from '../../src/components/SplitEditor/useSplitEditor.ts';
import { useTransfersRow } from '../../src/components/TransfersRow/useTransfersRow.ts';
import { transaction } from '../harness.tsx';

const submitted = () => ({ preventDefault: vi.fn() }) as unknown as SubmitEvent;

function contextWith(picked: string[]) {
  const onPick = vi.fn();
  const context = { picked: new Set(picked), accountName: new Map([['savings', 'Savings']]), onPick } as unknown as RowContext;
  return { context, onPick };
}

describe('useSplitEditor', () => {
  it('keeps the parts of money coming in positive', () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useSplitEditor({ transaction: transaction({ amount: 1000 }), onSave }));
    expect(result.current.isValid).toBe(false);
    act(() => {
      result.current.setLines([
        { choice: 'food', amount: '6.00', payee: ' Ann ' },
        { choice: 'fun', amount: '4.00', payee: '' },
      ]);
    });
    expect(result.current).toMatchObject({ left: 0, isValid: true });
    act(() => {
      result.current.submit(submitted());
    });
    expect(onSave).toHaveBeenCalledWith([
      { categoryId: 'food', transferAccountId: null, amount: 600, payee: 'Ann' },
      { categoryId: 'fun', transferAccountId: null, amount: 400, payee: '' },
    ]);
  });

  it('changes one line and leaves the others', () => {
    const { result } = renderHook(() => useSplitEditor({ transaction: transaction({ amount: -1000 }), onSave: vi.fn() }));
    act(() => {
      result.current.change(1, { amount: 'nonsense' });
    });
    expect(result.current.lines.map((line) => line.amount)).toEqual(['10.00', 'nonsense']);
    expect(result.current).toMatchObject({ left: 0, isValid: false });
  });
});

describe('useTransfersRow', () => {
  const transfers = [
    transaction({ id: 'one', amount: -500, transferAccountId: 'savings' }),
    transaction({ id: 'two', amount: 200, transferAccountId: null }),
    transaction({ id: 'three', amount: 100, transferAccountId: 'gone' }),
  ];

  it('totals the transfers and names the accounts it knows', () => {
    const { context } = contextWith(['one']);
    const { result } = renderHook(() => useTransfersRow({ transfers, context }));
    expect(result.current).toMatchObject({ label: '3 transfers', total: -200, others: 'Savings', chosen: 1, isAllChosen: false });
  });

  it('chooses them all, then none', () => {
    const some = contextWith(['one']);
    renderHook(() => useTransfersRow({ transfers, context: some.context })).result.current.toggleAll();
    expect(some.onPick.mock.calls).toEqual([
      ['one', true],
      ['two', true],
      ['three', true],
    ]);
    const all = contextWith(['one', 'two', 'three']);
    renderHook(() => useTransfersRow({ transfers, context: all.context })).result.current.toggleAll();
    expect(all.onPick).toHaveBeenCalledWith('two', false);
  });
});
