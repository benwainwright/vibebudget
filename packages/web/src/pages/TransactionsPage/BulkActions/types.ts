import type { Transaction } from '@budget/core';
import type { RowContext } from '../../../components/TransactionRow/row-context.ts';

export interface BulkProperties {
  readonly selected: Transaction[];
  readonly context: Pick<RowContext, 'groups' | 'categories' | 'accounts'>;
  readonly onClear: () => void;
}
