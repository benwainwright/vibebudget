import { BANK_SETS_AMOUNT_AND_DATE } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type AmountNoteProperties = Readonly<Pick<ReturnType<typeof useEditTransactionForm>, 'isKeptByBank' | 'isSplit' | 'other'>>;

export function AmountNote({ isKeptByBank, isSplit, other }: AmountNoteProperties) {
  if (isKeptByBank) {
    return <Muted small>{BANK_SETS_AMOUNT_AND_DATE}</Muted>;
  }
  return (
    <>
      {isSplit && <Muted small>Undo the split to change the amount, so the parts still add up.</Muted>}
      {other && (
        <Muted small>Money moved between accounts: its other side in {other.name} changes to match, unless it came from the bank.</Muted>
      )}
    </>
  );
}
