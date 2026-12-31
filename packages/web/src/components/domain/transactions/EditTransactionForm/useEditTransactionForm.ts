import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, hasText } from '@budget/core';
import type { SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import type { EditTransactionFormProperties } from './EditTransactionForm.tsx';
import { isKeptByBank as isKeptByBankIn } from '#src/components/domain/transactions/is-kept-by-bank.ts';
import { buildTransactionChanges } from './transaction-changes.ts';
import { useSaveTransaction } from './useSaveTransaction.ts';
import { useTransactionFields } from './useTransactionFields.ts';

type EditInput = Pick<EditTransactionFormProperties, 'transaction' | 'accounts' | 'onDone'>;

export function useEditTransactionForm({ transaction, accounts, onDone }: EditInput) {
  const fields = useTransactionFields(transaction);
  const save = useSaveTransaction(transaction);
  const { categoryId, transferAccountId } = transaction;
  const other = hasText(transferAccountId) ? accounts.find((account) => account.id === transferAccountId) : undefined;
  const isKeptByBank = isKeptByBankIn(transaction, accounts);
  const isSplit = categoryId === SPLIT_CATEGORY_ID;
  const size = Math.abs(parseMoneyInput(fields.amount) ?? 0);
  const { problems, show, isRight } = useProblems({ amount: size === 0 ? ENTER_AMOUNT : undefined });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    save.mutate(buildTransactionChanges({ transaction, fields, size, isKeptByBank }));
    onDone();
  };
  return {
    ...fields,
    problems,
    show,
    isKeptByBank,
    isSplit,
    isAmountFixed: isKeptByBank || isSplit,
    isTransfer: categoryId === TRANSFER_CATEGORY_ID,
    other,
    submit,
  };
}
