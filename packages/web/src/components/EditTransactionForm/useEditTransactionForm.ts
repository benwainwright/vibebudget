import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, hasText } from '@budget/core';
import type { SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { notifyError } from '#src/notify/notify.ts';
import { useTags } from '#src/queries/use-queries.ts';
import type { EditTransactionFormProperties } from './EditTransactionForm.tsx';
import { transactionChanges } from './transaction-changes.ts';
import { useSaveTransaction } from './useSaveTransaction.ts';
import { useTransactionFields } from './useTransactionFields.ts';

type EditInput = Pick<EditTransactionFormProperties, 'transaction' | 'accounts' | 'onDone'>;

export function useEditTransactionForm({ transaction, accounts, onDone }: EditInput) {
  const fields = useTransactionFields(transaction);
  const known = useTags();
  const save = useSaveTransaction(transaction);
  const { categoryId, transferAccountId } = transaction;
  const other = hasText(transferAccountId) ? accounts.find((account) => account.id === transferAccountId) : undefined;
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const parsed = parseMoneyInput(fields.amount);
    if (parsed === null || parsed === 0) {
      notifyError(new Error('Enter an amount, like 12.50'));
      return;
    }
    save.mutate(transactionChanges({ transaction, fields, size: Math.abs(parsed) }));
    onDone();
  };
  return { ...fields, known, isSplit: categoryId === SPLIT_CATEGORY_ID, isTransfer: categoryId === TRANSFER_CATEGORY_ID, other, submit };
}
