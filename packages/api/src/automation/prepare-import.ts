import { automate } from '@budget/core';
import type { ImportedTransaction } from '../repository/index.ts';
import type { Automations } from './link-saved.ts';

/** Names, categorises and links a bank transaction about to be imported, by rules and recurring transactions. */
export function prepareImport<T extends ImportedTransaction>(accountId: string, original: T, { rules, recurring, names }: Automations): T {
  const result = automate({ ...original, accountId }, rules, recurring, names);
  const categoryId = original.categoryId ?? null;
  const isFromRules = categoryId === null && result.categoryId !== null;
  return {
    ...original,
    // A rule's new name is used for everything after, the payee's last category included.
    payee: result.payee ?? original.payee,
    memo: result.memo ?? original.memo,
    categoryId: categoryId ?? result.categoryId,
    recurringId: result.recurringId,
    transferAccountId: isFromRules ? result.transferAccountId : null,
  };
}

/** Payees of transactions still without a category. */
export const payeesToLookUp = (transactions: readonly ImportedTransaction[]): string[] =>
  transactions.filter((transaction) => transaction.categoryId === null).map((transaction) => transaction.payee);

/** Fills any gap with the category last used for the payee. */
export function withPayeeCategory<T extends ImportedTransaction>(transaction: T, lastUsed: ReadonlyMap<string, string>): T {
  if (transaction.categoryId !== null) return transaction;
  return { ...transaction, categoryId: lastUsed.get(transaction.payee.toLowerCase()) ?? null };
}
