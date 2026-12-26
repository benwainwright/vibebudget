import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { RowActions } from './RowActions.tsx';
import { PickCell } from './PickCell.tsx';
import type { Transaction } from '@budget/core';
import type { RowContext } from './row-context.ts';
import type { DialogChoice } from '#src/components/TransactionDialog/TransactionDialog.tsx';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { CATEGORY_CELL } from './category-cell-selector.ts';

import { DateCells } from './DateCells.tsx';
import { PayeeCell } from './PayeeCell/PayeeCell.tsx';
import { CategoryCell } from './CategoryCell/CategoryCell.tsx';
import { AmountCells } from './AmountCells.tsx';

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
      className={inGroup ? styles['txInGroup'] : undefined}
      {...pressableRow((isRange) => {
        context.onPick(transaction.id, { isOn: !isPicked, isRange });
      }, CATEGORY_CELL)}
    >
      <PickCell transaction={transaction} context={context} isPicked={isPicked} />
      <DateCells date={transaction.date} accountId={transaction.accountId} context={context} />
      <PayeeCell transaction={transaction} context={context} />
      <CategoryCell transaction={transaction} context={context} />
      <AmountCells amount={transaction.amount} balance={transaction.balance} context={context} />
      <RowActions transaction={transaction} open={open} />
    </tr>
  );
}
