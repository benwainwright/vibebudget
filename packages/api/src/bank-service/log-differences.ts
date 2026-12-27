import type { IsoDate, Minor } from '@budget/core';
import { logEvent } from '#src/log.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';

interface BankReading {
  booked: readonly ImportedTransaction[];
  balance: Minor;
}

type LedgerRow = Awaited<ReturnType<Repository['transactions']['ledgerSince']>>[number];

function differencesBetween(ledger: readonly LedgerRow[], booked: readonly ImportedTransaction[]) {
  const bank = new Map<string | null, ImportedTransaction>(
    booked.map((transaction) => [transaction.importId, transaction]),
  );
  const kept = new Set(ledger.map((row) => row.importId));
  const inLedger = ledger
    .filter((row) => row.importId === null || bank.get(row.importId)?.amount !== row.amount)
    .map(({ importId, date, amount, payee }) => {
      return {
        in: 'ledger',
        importId,
        date,
        amount,
        payee,
        bank: bank.get(importId)?.amount ?? null,
      };
    });
  const inBank = [...bank]
    .map(([, transaction]) => transaction)
    .filter((transaction) => !kept.has(transaction.importId))
    .map(({ importId, date, amount, payee }) => ({ in: 'bank', importId, date, amount, payee }));
  return [...inLedger, ...inBank];
}

interface LogDifferencesInput {
  repository: Repository;
  accountId: string;
  since: IsoDate;
  bankReading: BankReading;
}

export async function logDifferences({
  repository,
  accountId,
  since,
  bankReading: { booked, balance: bankBalance },
}: LogDifferencesInput): Promise<void> {
  const ledger = await repository.transactions.ledgerSince(accountId, since);
  const differences = differencesBetween(
    ledger,
    booked.filter((transaction) => transaction.date >= since),
  );
  const { balance } = await repository.accounts.getAccount(accountId);
  logEvent({
    area: 'sync',
    message: 'Ledger and bank since',
    details: { accountId, since, balance, bankBalance, differences },
  });
}
