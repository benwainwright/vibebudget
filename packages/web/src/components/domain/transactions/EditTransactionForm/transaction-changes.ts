import { TRANSFER_CATEGORY_ID, type Minor, type Transaction } from '@budget/core';
import { buildFromChoice, toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { tidyTags } from '#src/components/domain/transactions/TagsField/tidy-tags.ts';
import type { TransactionChanges } from './useSaveTransaction.ts';
import type { useTransactionFields } from './useTransactionFields.ts';

interface ChangesInput {
  transaction: Transaction;
  fields: ReturnType<typeof useTransactionFields>;
  size: Minor;
  isKeptByBank: boolean;
}

export function buildTransactionChanges({ transaction, fields, size, isKeptByBank }: ChangesInput): TransactionChanges {
  const { date, payee, memo, note, tags, direction, choice } = fields;
  const chosen = choice === toChoice(transaction.categoryId, transaction.transferAccountId) ? null : buildFromChoice(choice);
  const isTransfer = [transaction.categoryId, chosen?.categoryId].includes(TRANSFER_CATEGORY_ID);
  return {
    ...(!isKeptByBank && { date, amount: direction === 'outflow' ? -size : size }),
    ...(!isTransfer && { payee: payee.trim() }),
    memo: memo.trim(),
    note: note.trim(),
    tags: tidyTags(tags),
    ...chosen,
  };
}
