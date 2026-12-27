import {
  required,
  groupBy,
  type SortOrder,
  type Transaction,
  TRANSFER_CATEGORY_ID,
} from '@budget/core';

interface Transfers {
  kind: 'transfers';
  date: string;
  transfers: Transaction[];
  balance: number | undefined;
}

export type Entry = Transfers | { kind: 'transaction'; transaction: Transaction };

const isTransfer = (transaction: Transaction) => transaction.categoryId === TRANSFER_CATEGORY_ID;

export function collapseTransfers(transactions: Transaction[], order: SortOrder): Entry[] {
  const transfersOnly = transactions.filter((transaction) => isTransfer(transaction));
  const byDate = groupBy(transfersOnly, (transfer) => transfer.date);
  return transactions.flatMap((transaction): Entry[] => {
    const transfers = isTransfer(transaction) ? required(byDate.get(transaction.date)) : [];
    if (transfers.length < 2) {
      return [{ kind: 'transaction', transaction }];
    }
    const latest = required(transfers.at(order === 'desc' ? 0 : -1));
    return transfers[0] === transaction
      ? [{ kind: 'transfers', date: transaction.date, transfers, balance: latest.balance }]
      : [];
  });
}

export const entryTransactions = (entry: Entry): Transaction[] =>
  entry.kind === 'transfers' ? entry.transfers : [entry.transaction];
