import type { Transaction } from '@budget/core';
import { SplitEditor } from '#src/components/domain/transactions/SplitEditor/SplitEditor.tsx';
import { transferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import type { TransactionDialogProperties } from './TransactionDialog.tsx';

interface SplitDialogProperties extends Pick<
  TransactionDialogProperties,
  'accounts' | 'onSplit' | 'onClose'
> {
  readonly transaction: Transaction;
}

export function SplitDialog({ transaction, accounts, onSplit, onClose }: SplitDialogProperties) {
  return (
    <SplitEditor
      transaction={transaction}
      transferAccounts={transferTargets(accounts, transaction.accountId)}
      onCancel={onClose}
      onSave={(splits) => {
        onSplit(transaction.id, splits);
        onClose();
        if (splits.length === 0) {
          notifyUndoable(`Removed the split from ${transaction.payee}`, () => {
            onSplit(transaction.id, transaction.splits);
          });
        }
      }}
    />
  );
}
