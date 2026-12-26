import type { PendingTransaction } from '@budget/core';
import { opensMenu } from '#src/components/RowMenu/opens-menu.ts';
import { SettleButton } from '#src/components/SettleButton.tsx';
import { CATEGORY_CELL } from '#src/components/TransactionRow/category-cell-selector.ts';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { sharedCells } from '#src/components/TransactionRow/shared-cells.tsx';
import { ColumnCells } from '#src/components/TransactionTable/ColumnCells.tsx';
import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { PendingCategory } from './PendingCategory.tsx';
import { pendingMenu } from './pending-menu.tsx';
import { PendingPayee } from './PendingPayee.tsx';

export interface PendingRowProperties {
  readonly payment: PendingTransaction;
  readonly balance?: number | undefined;
  readonly context: RowContext;
}

export function PendingRow({ payment, balance, context }: PendingRowProperties) {
  const cells = {
    ...sharedCells({ item: payment, balance, context }),
    payee: <PendingPayee payment={payment} context={context} />,
    category: <PendingCategory payment={payment} context={context} />,
  };
  const showPayee = () => {
    context.onPayee(payment.payee);
  };
  return (
    <tr
      data-testid={`pending-${payment.payee}`}
      className="app-table-muted"
      {...(payment.payee && pressableRow(showPayee, CATEGORY_CELL))}
      {...opensMenu({ items: pendingMenu({ payment, context }), context })}
    >
      <td className={styles['cPick']} />
      <ColumnCells columns={context.columns} cells={cells} />
      {!context.hasMouse && (
        <td className={styles['cAct']}>
          <SettleButton payment={payment} onSettle={context.actions.settle} />
        </td>
      )}
    </tr>
  );
}
