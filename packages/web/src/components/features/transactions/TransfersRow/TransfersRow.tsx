import type { Transaction } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { opensMenu } from '#src/components/core/RowMenu/opens-menu.ts';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import { TransactionRow } from '#src/components/domain/transactions/TransactionRow/TransactionRow.tsx';
import { runningBalance } from '#src/components/domain/transactions/TransactionRow/shared-cells.tsx';
import { ColumnCells } from '#src/components/domain/transactions/TransactionTable/ColumnCells.tsx';
import styles from '#src/components/domain/transactions/TransactionTable/TransactionTable.module.css';
import { formatDate } from '#src/lib/format.ts';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { PickTransfers } from './PickTransfers.tsx';
import { ToggleTransfers } from './ToggleTransfers.tsx';
import { TransferPlaces } from './TransferPlaces.tsx';
import { transferPlaces } from './transfer-places.ts';
import { transfersMenu } from './transfers-menu.tsx';
import { useTransfersRow } from './useTransfersRow.ts';

export interface TransfersRowProperties {
  readonly date: string;
  readonly transfers: Transaction[];
  readonly balance: number | undefined;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly context: RowContext;
}

export function TransfersRow({
  date,
  transfers,
  balance,
  open,
  onToggle,
  context,
}: TransfersRowProperties) {
  const { toggleAll, total, ...picking } = useTransfersRow({ transfers, context });
  const cells = {
    date: formatDate(date),
    payee: <ToggleTransfers date={date} open={open} onToggle={onToggle} label={picking.label} />,
    category: <TransferPlaces places={transferPlaces(transfers, context.accountName)} />,
    amount: <Amount value={total} />,
    balance: runningBalance(balance),
  };
  const items = transfersMenu({
    transfers,
    open,
    onToggle,
    isAllChosen: picking.isAllChosen,
    toggleAll,
  });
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
      {open &&
        transfers.map((transfer) => (
          <TransactionRow key={transfer.id} transaction={transfer} context={context} inGroup />
        ))}
    </>
  );
}
