import { withShownPayee, type BulkEditInput, type Transaction, definedOnly } from '@budget/core';

export function withBulkChanges(transaction: Transaction, input: BulkEditInput): Transaction {
  const { ids, addTags = [], removeTags = [], ...changes } = input;
  if (!ids.includes(transaction.id)) {
    return transaction;
  }
  const kept = transaction.tags.filter((tag) => !removeTags.includes(tag));
  return withShownPayee({
    ...transaction,
    ...definedOnly(changes),
    tags: [...new Set([...kept, ...addTags])],
  });
}
