import { TRANSFER_CATEGORY_ID, type Minor, type Transaction } from '@budget/core';
import { fromChoice, toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { tidyTags } from '#src/components/domain/transactions/TagsField/tidy-tags.ts';
import type { TransactionChanges } from './useSaveTransaction.ts';
import type { useTransactionFields } from './useTransactionFields.ts';

interface ChangesInput {
  transaction: Transaction;
  fields: ReturnType<typeof useTransactionFields>;
  size: Minor;
  isKeptByBank: boolean;
}

export function transactionChanges({ transaction, fields, size, isKeptByBank }: ChangesInput): TransactionChanges {
  const { date, payee, memo, note, tags, direction, choice } = fields;
  const chosen = choice === toChoice(transaction.categoryId, transaction.transferAccountId) ? null : fromChoice(choice);
  const isTransfer = [transaction.categoryId, chosen?.categoryId].includes(TRANSFER_CATEGORY_ID);
  return {
    date,
    ...(!isTransfer && { payee: payee.trim() }),
    memo: memo.trim(),
    note: note.trim(),
    tags: tidyTags(tags),
    ...(!isKeptByBank && { amount: direction === 'outflow' ? -size : size }),
    ...chosen,
  };
}
