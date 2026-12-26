import { required, groupBy, type Transaction, TRANSFER_CATEGORY_ID } from '@budget/core';

export type Entry = { kind: 'transaction'; transaction: Transaction } | { kind: 'transfers'; date: string; transfers: Transaction[] };

const isTransfer = (transaction: Transaction) => transaction.categoryId === TRANSFER_CATEGORY_ID;

export function collapseTransfers(transactions: Transaction[]): Entry[] {
  const transfersOnly = transactions.filter((transaction) => isTransfer(transaction));
  const byDate = groupBy(transfersOnly, (transfer) => transfer.date);
  return transactions.flatMap((transaction): Entry[] => {
    const transfers = isTransfer(transaction) ? required(byDate.get(transaction.date)) : [];
    if (transfers.length < 2) {
      return [{ kind: 'transaction', transaction }];
    }
    return transfers[0] === transaction ? [{ kind: 'transfers', date: transaction.date, transfers }] : [];
  });
}

export const entryTransactions = (entry: Entry): Transaction[] => (entry.kind === 'transfers' ? entry.transfers : [entry.transaction]);
