import type { Transaction } from '@budget/core';
import { SplitEditor } from '#src/components/SplitEditor/SplitEditor.tsx';
import { transferTargets } from '#src/components/TransactionRow/transfer-targets.ts';
import type { TransactionDialogProperties } from './TransactionDialog.tsx';

interface SplitDialogProperties extends Pick<TransactionDialogProperties, 'groups' | 'categories' | 'accounts' | 'onSplit' | 'onClose'> {
  readonly transaction: Transaction;
}

export function SplitDialog({ transaction, groups, categories, accounts, onSplit, onClose }: SplitDialogProperties) {
  return (
    <SplitEditor
      transaction={transaction}
      groups={groups}
      categories={categories}
      transferAccounts={transferTargets(accounts, transaction.accountId)}
      onCancel={onClose}
      onSave={(splits) => {
        onSplit(transaction.id, splits);
        onClose();
      }}
    />
  );
}
