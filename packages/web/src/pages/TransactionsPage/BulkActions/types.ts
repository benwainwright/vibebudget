import type { Transaction } from '@budget/core';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';

export interface BulkProperties {
  readonly selected: Transaction[];
  readonly context: Pick<RowContext, 'accounts'>;
  readonly onClear: () => void;
}
