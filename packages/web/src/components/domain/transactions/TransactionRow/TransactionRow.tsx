import type { Transaction } from '@budget/core';
import { buildOpensMenu } from '#src/components/core/RowMenu/opens-menu.ts';
import { ColumnCells } from '#src/components/domain/transactions/TransactionTable/ColumnCells.tsx';
import styles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
import { buildPressableRow } from '#src/lib/pressable-row.ts';
import { CATEGORY_CELL } from './category-cell-selector.ts';
import { CategoryCell } from './CategoryCell/CategoryCell.tsx';
import { MenuButton } from './MenuButton.tsx';
import { PayeeCell } from './PayeeCell/PayeeCell.tsx';
import { PickCell } from './PickCell/PickCell.tsx';
import { QuietText } from './QuietText.tsx';
import type { RowContext } from './row-context.ts';
import { buildSharedCells } from './shared-cells.tsx';
import { listTransactionMenu } from './transaction-menu.tsx';

export interface TransactionRowProperties {
  readonly transaction: Transaction;
  readonly context: RowContext;
  readonly inGroup?: boolean;
}

export function TransactionRow({ transaction, context, inGroup = false }: TransactionRowProperties) {
  const isPicked = context.picked.has(transaction.id);
  const items = listTransactionMenu(transaction, context);
  const cells = {
    ...buildSharedCells({ item: transaction, balance: transaction.balance, context }),
    payee: <PayeeCell transaction={transaction} context={context} />,
    category: <CategoryCell transaction={transaction} context={context} />,
    note: <QuietText kind="note" text={transaction.note} />,
  };
  const pick = (isRange: boolean) => {
    context.onPick(transaction.id, { isOn: !isPicked, isRange });
  };
  return (
    <tr
      data-testid={`transaction-${transaction.payee}`}
      className={inGroup ? styles['txInGroup'] : undefined}
      {...buildPressableRow(pick, CATEGORY_CELL)}
      {...buildOpensMenu({ items, context })}
    >
      <PickCell items={items} transaction={transaction} context={context} isPicked={isPicked} />
      <ColumnCells columns={context.columns} cells={cells} />
      {!context.hasMouse && (
        <td className={styles['cAct']}>
          <MenuButton payee={transaction.payee} items={items} context={context} />
        </td>
      )}
    </tr>
  );
}
