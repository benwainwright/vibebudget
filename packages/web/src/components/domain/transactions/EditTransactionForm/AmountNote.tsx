import { Muted } from '#src/components/core/Muted.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type AmountNoteProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'isSplit' | 'other'>
>;

export function AmountNote({ isSplit, other }: AmountNoteProperties) {
  return (
    <>
      {isSplit && (
        <Muted small>Undo the split to change the amount, so the parts still add up.</Muted>
      )}
      {other && (
        <Muted small>
          Money moved between accounts: its other side in {other.name} changes to match, unless it
          came from the bank.
        </Muted>
      )}
    </>
  );
}
