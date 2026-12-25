import { TRANSFER_CATEGORY_ID, type Transaction } from '@budget/core';
import { useState } from 'react';

const APART_KEY = 'budget.transfers-apart';

export function useCollapseTransfers(): [boolean, (shouldCollapse: boolean) => void] {
  const [collapse, setCollapse] = useState(() => localStorage.getItem(APART_KEY) === null);
  return [
    collapse,
    (value) => {
      if (value) localStorage.removeItem(APART_KEY);
      else localStorage.setItem(APART_KEY, 'true');
      setCollapse(value);
    },
  ];
}

export type Entry = { kind: 'transaction'; transaction: Transaction } | { kind: 'transfers'; date: string; transfers: Transaction[] };

const isTransfer = (transaction: Transaction) => transaction.categoryId === TRANSFER_CATEGORY_ID;

export function collapseTransfers(transactions: Transaction[]): Entry[] {
  const byDate = new Map<string, Transaction[]>();
  for (const transfer of transactions.filter((transaction) => isTransfer(transaction))) {
    byDate.set(transfer.date, [...(byDate.get(transfer.date) ?? []), transfer]);
  }
  return transactions.flatMap((transaction): Entry[] => {
    const transfers = isTransfer(transaction) ? (byDate.get(transaction.date) as Transaction[]) : [];
    if (transfers.length < 2) return [{ kind: 'transaction', transaction }];
    return transfers[0] === transaction ? [{ kind: 'transfers', date: transaction.date, transfers }] : [];
  });
}

export const entryTransactions = (entry: Entry): Transaction[] => (entry.kind === 'transfers' ? entry.transfers : [entry.transaction]);
