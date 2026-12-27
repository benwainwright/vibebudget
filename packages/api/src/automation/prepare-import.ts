import { automate } from '@budget/core';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import type { Automations } from './link-saved.ts';

export function prepareImport<T extends ImportedTransaction>({
  accountId,
  original,
  automations: { rules, recurring, names },
}: {
  accountId: string;
  original: T;
  automations: Automations;
}): T {
  const result = automate({ transaction: { ...original, accountId }, rules, recurring, names });
  const categoryId = original.categoryId ?? null;
  const isFromRules = categoryId === null && result.categoryId !== null;
  return {
    ...original,
    payee: result.payee ?? original.payee,
    bankPayee: original.payee,
    memo: result.memo ?? original.memo,
    categoryId: categoryId ?? result.categoryId,
    recurringId: result.recurringId,
    transferAccountId: isFromRules ? result.transferAccountId : null,
  };
}

export const payeesToLookUp = (transactions: readonly ImportedTransaction[]): string[] =>
  transactions
    .filter((transaction) => transaction.categoryId === null)
    .map((transaction) => transaction.payee);

export function withPayeeCategory<T extends ImportedTransaction>(
  transaction: T,
  lastUsed: ReadonlyMap<string, string>,
): T {
  return transaction.categoryId === null
    ? { ...transaction, categoryId: lastUsed.get(transaction.payee.toLowerCase()) ?? null }
    : transaction;
}
