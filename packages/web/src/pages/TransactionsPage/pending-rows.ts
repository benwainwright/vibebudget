import {
  isQueryMatch,
  parseQuery,
  sum,
  type Minor,
  type PendingTransaction,
  type QueryNames,
} from '@budget/core';

interface PendingRowsInput {
  payments: readonly PendingTransaction[];
  settled: Minor | undefined;
  queryText: string;
  names: QueryNames;
}

export function pendingRows({ payments, settled, queryText, names }: PendingRowsInput) {
  const parsed = parseQuery(queryText);
  const balanceAfter = (index: number) =>
    settled === undefined
      ? undefined
      : settled + sum(payments.slice(index).map((payment) => payment.amount));
  return payments
    .map((payment, index) => ({ payment, balance: balanceAfter(index) }))
    .filter(
      ({ payment }) =>
        !parsed.ok ||
        isQueryMatch({ query: parsed.query, item: { ...payment, pending: true }, names }),
    );
}
