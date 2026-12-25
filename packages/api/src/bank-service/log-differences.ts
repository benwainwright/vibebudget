import type { IsoDate, Minor } from '@budget/core';
import { logEvent } from '../log.ts';
import type { ImportedTransaction, Repository } from '../repository/index.ts';

interface BankReading {
  booked: readonly ImportedTransaction[];
  balance: Minor;
}

type LedgerRow = Awaited<ReturnType<Repository['transactions']['ledgerSince']>>[number];

/** What's in the ledger or the bank's list and not the other, or for a different amount. */
function differencesBetween(ledger: readonly LedgerRow[], booked: readonly ImportedTransaction[]) {
  const bank = new Map(booked.map((transaction) => [transaction.importId, transaction]));
  const kept = new Set(ledger.map((row) => row.importId));
  const inLedger = ledger
    .filter((row) => row.importId === null || bank.get(row.importId)?.amount !== row.amount)
    .map(({ importId, date, amount, payee }) => {
      return { in: 'ledger', importId, date, amount, payee, bank: bank.get(importId as string)?.amount ?? null };
    });
  const inBank = [...bank.values()]
    .filter((transaction) => !kept.has(transaction.importId))
    .map(({ importId, date, amount, payee }) => ({ in: 'bank', importId, date, amount, payee }));
  return [...inLedger, ...inBank];
}

/** Logs where the ledger and the bank's list differ since a date, to find why their balances disagree. */
export async function logDifferences(
  repository: Repository,
  accountId: string,
  since: IsoDate,
  { booked, balance: bankBalance }: BankReading,
): Promise<void> {
  const ledger = await repository.transactions.ledgerSince(accountId, since);
  const differences = differencesBetween(
    ledger,
    booked.filter((transaction) => transaction.date >= since),
  );
  const { balance } = await repository.accounts.getAccount(accountId);
  logEvent('sync', 'Ledger and bank since', { accountId, since, balance, bankBalance, differences });
}
