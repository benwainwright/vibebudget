import type { Transaction, PendingTransaction } from '@budget/core';
import type { RowContext } from '../row-context.ts';
import { Muted } from '../../Muted/Muted.tsx';

export function CameAs({ item, context }: { item: Transaction | PendingTransaction; context: RowContext }) {
  const name = item.originalPayee;
  const accounts = [item.accountId, item.transferAccountId].map((id) => id && context.accountName.get(id));
  if (!name || name === item.payee || accounts.includes(name)) return null;
  return (
    <div>
      <Muted small>{name}</Muted>
    </div>
  );
}
