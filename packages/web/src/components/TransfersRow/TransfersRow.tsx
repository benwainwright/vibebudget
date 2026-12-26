import type { Transaction } from '@budget/core';
import { Amount } from '#src/components/Amount.tsx';
import { opensMenu } from '#src/components/RowMenu/opens-menu.ts';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { TransactionRow } from '#src/components/TransactionRow/TransactionRow.tsx';
import { ColumnCells } from '#src/components/TransactionTable/ColumnCells.tsx';
import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import { formatDate, shortDate } from '#src/lib/format.ts';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { PickTransfers } from './PickTransfers.tsx';
import { ToggleTransfers } from './ToggleTransfers.tsx';
import { transfersMenu } from './transfers-menu.tsx';
import { useTransfersRow } from './useTransfersRow.ts';

export interface TransfersRowProperties {
  readonly date: string;
  readonly transfers: Transaction[];
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly context: RowContext;
}

export function TransfersRow({ date, transfers, open, onToggle, context }: TransfersRowProperties) {
  const { toggleAll, total, ...picking } = useTransfersRow({ transfers, context });
  const cells = {
    date: context.layout === 'phone' ? shortDate(date) : formatDate(date),
    payee: <ToggleTransfers date={date} open={open} onToggle={onToggle} label={picking.label} />,
    amount: <Amount value={total} />,
  };
  const items = transfersMenu({ transfers, open, onToggle, isAllChosen: picking.isAllChosen, toggleAll });
  return (
    <>
      <tr
        data-testid={`transfers-${date}`}
        className={styles['txTransfers']}
        {...pressableRow(toggleAll)}
        {...opensMenu({ items, context })}
      >
        <PickTransfers date={date} {...picking} />
        <ColumnCells columns={context.columns} cells={cells} />
        {!context.hasMouse && <td className={styles['cAct']} />}
      </tr>
      {open && transfers.map((transfer) => <TransactionRow key={transfer.id} transaction={transfer} context={context} inGroup />)}
    </>
  );
}
