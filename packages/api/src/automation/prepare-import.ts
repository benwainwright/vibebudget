import { automate } from '@budget/core';
import type { ImportedTransaction } from '../repository/index.ts';
import type { Automations } from './link-saved.ts';

export function prepareImport<T extends ImportedTransaction>(accountId: string, original: T, { rules, recurring, names }: Automations): T {
  const result = automate({ ...original, accountId }, rules, recurring, names);
  const categoryId = original.categoryId ?? null;
  const isFromRules = categoryId === null && result.categoryId !== null;
  return {
    ...original,
    payee: result.payee ?? original.payee,
    memo: result.memo ?? original.memo,
    categoryId: categoryId ?? result.categoryId,
    recurringId: result.recurringId,
    transferAccountId: isFromRules ? result.transferAccountId : null,
  };
}

export const payeesToLookUp = (transactions: readonly ImportedTransaction[]): string[] =>
  transactions.filter((transaction) => transaction.categoryId === null).map((transaction) => transaction.payee);

export function withPayeeCategory<T extends ImportedTransaction>(transaction: T, lastUsed: ReadonlyMap<string, string>): T {
  if (transaction.categoryId !== null) return transaction;
  return { ...transaction, categoryId: lastUsed.get(transaction.payee.toLowerCase()) ?? null };
}
