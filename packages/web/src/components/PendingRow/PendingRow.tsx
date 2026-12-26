import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { SettleNow } from './SettleNow.tsx';
import { PendingCategory } from './PendingCategory.tsx';
import { PendingPayee } from './PendingPayee.tsx';
import { type PendingTransaction } from '@budget/core';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { CATEGORY_CELL } from '#src/components/TransactionRow/category-cell-selector.ts';
import { DateCells } from '#src/components/TransactionRow/DateCells.tsx';

import { AmountCells } from '#src/components/TransactionRow/AmountCells.tsx';

export interface PendingRowProperties {
  readonly payment: PendingTransaction;
  readonly balance?: number | undefined;
  readonly context: RowContext;
}

export function PendingRow({ payment, balance, context }: PendingRowProperties) {
  return (
    <tr
      data-testid={`pending-${payment.payee}`}
      className="app-table-muted"
      {...(payment.payee &&
        pressableRow(() => {
          context.onPayee(payment.payee);
        }, `${CATEGORY_CELL}, .c-act`))}
    >
      <td className={styles['cPick']} />
      <DateCells date={payment.date} accountId={payment.accountId} context={context} />
      <PendingPayee payment={payment} context={context} />
      <PendingCategory payment={payment} context={context} />
      <AmountCells amount={payment.amount} balance={balance} context={context} />
      <SettleNow payment={payment} context={context} />
    </tr>
  );
}
