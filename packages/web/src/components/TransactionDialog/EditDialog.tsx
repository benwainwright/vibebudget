import type { Transaction } from '@budget/core';
import { EditTransactionForm } from '#src/components/EditTransactionForm/EditTransactionForm.tsx';
import type { TransactionDialogProperties } from './TransactionDialog.tsx';

interface EditDialogProperties extends Pick<TransactionDialogProperties, 'accounts' | 'groups' | 'categories' | 'onDialog' | 'onClose'> {
  readonly transaction: Transaction;
}

export function EditDialog({ transaction, accounts = [], groups, categories, onDialog, onClose }: EditDialogProperties) {
  return (
    <EditTransactionForm
      transaction={transaction}
      accounts={accounts}
      groups={groups}
      categories={categories}
      onSplit={() => {
        onDialog({ kind: 'split', transaction });
      }}
      onDone={onClose}
    />
  );
}
