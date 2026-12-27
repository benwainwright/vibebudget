import type { ToCategorise } from '@budget/core';

type Payment = Omit<ToCategorise, 'key' | 'importId'>;

const PENDING = 'pending:';

export const isPendingToCategorise = (key: string): boolean => key.startsWith(PENDING);

export const keyedToCategorise = (
  transactions: readonly (Payment & { id: string })[],
  pending: readonly (Payment & { importId: string })[],
): ToCategorise[] => [
  ...transactions.map(({ id, ...row }) => ({ key: id, importId: null, ...row })),
  ...pending.map((row) => ({ key: `${PENDING}${row.accountId}:${row.importId}`, ...row })),
];
