import type { Transaction } from '@budget/core';
import { EditTransactionForm } from '#src/components/domain/transactions/EditTransactionForm/EditTransactionForm.tsx';
import type { TransactionDialogProperties } from './TransactionDialog.tsx';

interface EditDialogProperties extends Pick<TransactionDialogProperties, 'accounts' | 'categories' | 'onDialog' | 'onClose'> {
  readonly transaction: Transaction;
}

const NO_ACCOUNTS: NonNullable<TransactionDialogProperties['accounts']> = [];

export function EditDialog({ transaction, accounts = NO_ACCOUNTS, categories, onDialog, onClose }: EditDialogProperties) {
  return (
    <EditTransactionForm
      transaction={transaction}
      accounts={accounts}
      categories={categories}
      onSplit={() => {
        onDialog({ kind: 'split', transaction });
      }}
      onDelete={() => {
        onDialog({ kind: 'delete', transaction });
      }}
      onDone={onClose}
    />
  );
}
