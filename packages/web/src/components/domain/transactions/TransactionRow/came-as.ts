import { hasText, type PendingTransaction, type Transaction } from '@budget/core';
import type { RowContext } from './row-context.ts';

export function cameAs(
  item: Transaction | PendingTransaction,
  { accountName }: Pick<RowContext, 'accountName'>,
): string {
  const name = item.originalPayee;
  const accounts = [item.accountId, item.transferAccountId].map(
    (id) => hasText(id) && accountName.get(id),
  );
  return !hasText(name) || name === item.payee || accounts.includes(name) ? '' : name;
}
