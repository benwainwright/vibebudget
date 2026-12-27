import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, hasText } from '@budget/core';
import type { SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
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
  const other = hasText(transferAccountId)
    ? accounts.find((account) => account.id === transferAccountId)
    : undefined;
  const size = Math.abs(parseMoneyInput(fields.amount) ?? 0);
  const { problems, show, isRight } = useProblems({
    amount: size === 0 ? ENTER_AMOUNT : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    save.mutate(transactionChanges({ transaction, fields, size }));
    onDone();
  };
  return {
    ...fields,
    problems,
    show,
    known,
    isSplit: categoryId === SPLIT_CATEGORY_ID,
    isTransfer: categoryId === TRANSFER_CATEGORY_ID,
    other,
    submit,
  };
}
