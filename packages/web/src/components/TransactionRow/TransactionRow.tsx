import { RowActions } from './RowActions/RowActions.tsx';
import { PickCell } from './PickCell/PickCell.tsx';
import type { Transaction } from '@budget/core';
import type { RowContext } from './row-context.ts';
import type { DialogChoice } from '../TransactionDialog/TransactionDialog.tsx';
import { pressableRow } from '../../lib/pressable-row.ts';
import { CATEGORY_CELL } from './category-cell-class.ts';

import { DateCells } from './DateCells/DateCells.tsx';
import { PayeeCell } from './PayeeCell/PayeeCell.tsx';
import { CategoryCell } from './CategoryCell/CategoryCell.tsx';
import { AmountCells } from './AmountCells/AmountCells.tsx';

export interface TransactionRowProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
  readonly inGroup?: boolean;
}

export function TransactionRow({ transaction, context, inGroup = false }: TransactionRowProperties) {
  const open = (kind: NonNullable<DialogChoice>['kind']) => () => {
    context.onDialog({ kind, transaction });
  };
  const isPicked = context.picked.has(transaction.id);
  return (
    <tr
      data-testid={`transaction-${transaction.payee}`}
      className={inGroup ? 'tx-in-group' : undefined}
      {...pressableRow(() => {
        context.onPick(transaction.id, !isPicked);
      }, CATEGORY_CELL)}
    >
      <PickCell transaction={transaction} context={context} isPicked={isPicked} />
      <DateCells date={transaction.date} accountId={transaction.accountId} context={context} />
      <PayeeCell transaction={transaction} context={context} />
      <CategoryCell transaction={transaction} context={context} />
      <AmountCells amount={transaction.amount} balance={transaction.balance} context={context} />
      <RowActions transaction={transaction} context={context} open={open} />
    </tr>
  );
}
