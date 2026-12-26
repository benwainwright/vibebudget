import { clsx } from 'clsx';
import styles from '#src/components/TransactionTable/TransactionTable.module.css';
import type { Transaction } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { Amount } from '#src/components/Amount.tsx';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { TransactionRow } from '#src/components/TransactionRow/TransactionRow.tsx';
import { PickTransfers } from './PickTransfers.tsx';
import { ToggleTransfers } from './ToggleTransfers.tsx';
import { useTransfersRow } from './useTransfersRow.ts';

export interface TransfersRowProperties {
  readonly date: string;
  readonly transfers: Transaction[];
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly context: RowContext;
}

export function TransfersRow({ date, transfers, open, onToggle, context }: TransfersRowProperties) {
  const { toggleAll, others, total, ...picking } = useTransfersRow({ transfers, context });
  return (
    <>
      <tr data-testid={`transfers-${date}`} className={styles['txTransfers']} {...pressableRow(toggleAll)}>
        <PickTransfers date={date} {...picking} />
        <td className={styles['cDate']} style={{ whiteSpace: 'nowrap' }}>
          {formatDate(date)}
        </td>
        {context.showAccount && <td className={styles['cAccount']} />}
        <td className={styles['cPayee']}>
          <ToggleTransfers date={date} open={open} onToggle={onToggle} label={picking.label} />
        </td>
        <td className={clsx(styles['cCat'], styles['cOthers'])}>{others}</td>
        <td className={clsx('num', styles['cAmt'])}>
          <Amount value={total} />
        </td>
        {context.showBalance && <td className={styles['cBal']} />}
        <td className={styles['cAct']} />
      </tr>
      {open && transfers.map((transfer) => <TransactionRow key={transfer.id} transaction={transfer} context={context} inGroup />)}
    </>
  );
}
