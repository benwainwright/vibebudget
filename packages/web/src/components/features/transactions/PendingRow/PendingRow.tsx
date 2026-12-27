import type { PendingTransaction } from '@budget/core';
import { clsx } from 'clsx';
import { opensMenu } from '#src/components/core/RowMenu/opens-menu.ts';
import { SettleButton } from '#src/components/domain/transactions/SettleButton.tsx';
import { CATEGORY_CELL } from '#src/components/domain/transactions/TransactionRow/category-cell-selector.ts';
import { KeyboardMenu } from '#src/components/domain/transactions/TransactionRow/KeyboardMenu/KeyboardMenu.tsx';
import pickStyles from '#src/components/domain/transactions/TransactionRow/PickCell/PickCell.module.css';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { sharedCells } from '#src/components/domain/transactions/TransactionRow/shared-cells.tsx';
import { ColumnCells } from '#src/components/domain/transactions/TransactionTable/ColumnCells.tsx';
import styles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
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
  const items = pendingMenu({ payment, context });
  const showPayee = () => {
    context.onPayee(payment.payee);
  };
  return (
    <tr
      data-testid={`pending-${payment.payee}`}
      {...(payment.payee && pressableRow(showPayee, CATEGORY_CELL))}
      {...opensMenu({ items, context })}
    >
      <td className={clsx(styles['cPick'], pickStyles['pick'])}>
        <KeyboardMenu payee={payment.payee || 'pending payment'} items={items} context={context} />
      </td>
      <ColumnCells columns={context.columns} cells={cells} />
      {!context.hasMouse && (
        <td className={styles['cAct']}>
          <SettleButton payment={payment} onSettle={context.actions.settle} />
        </td>
      )}
    </tr>
  );
}
