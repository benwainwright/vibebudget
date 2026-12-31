import { requirePresent, compareText, TRANSFER_CATEGORY_ID, type PayeeSummary, type Transaction } from '@budget/core';

export interface Merge {
  readonly names: readonly string[];
  readonly name: string;
}

export function listMergedPayees(payees: readonly PayeeSummary[], { names, name }: Merge): PayeeSummary[] {
  const isMerged = (payee: PayeeSummary) => payee.name === name || names.includes(payee.name);
  const merged = payees.filter((payee) => isMerged(payee));
  const total: PayeeSummary = {
    name,
    count: merged.reduce((count, payee) => count + payee.count, 0),
    lastDate: requirePresent(
      merged
        .map((payee) => payee.lastDate)
        .toSorted(compareText)
        .at(-1),
    ),
    renamedFrom: merged.reduce((count, payee) => count + payee.renamedFrom, 0),
    tags: [...new Set(merged.flatMap((payee) => payee.tags))].toSorted(compareText),
  };
  const position = payees.findIndex((payee) => isMerged(payee));
  return payees.filter((payee) => !isMerged(payee)).toSpliced(position, 0, total);
}

export const withMergedPayee = (transaction: Transaction, { names, name }: Merge): Transaction =>
  transaction.categoryId !== TRANSFER_CATEGORY_ID && names.includes(transaction.payee) ? { ...transaction, payee: name } : transaction;
