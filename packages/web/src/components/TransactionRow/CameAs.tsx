import { hasText, type Transaction, type PendingTransaction } from '@budget/core';
import type { RowContext } from './row-context.ts';
import { Muted } from '#src/components/Muted.tsx';

interface CameAsProperties {
  readonly item: Transaction | PendingTransaction;
  readonly context: RowContext;
}

export function CameAs({ item, context }: CameAsProperties) {
  const name = item.originalPayee;
  const accounts = [item.accountId, item.transferAccountId].map((id) => hasText(id) && context.accountName.get(id));
  if (!hasText(name) || name === item.payee || accounts.includes(name)) {
    return null;
  }
  return (
    <div>
      <Muted small>{name}</Muted>
    </div>
  );
}
