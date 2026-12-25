import type { Transaction } from '@budget/core';
import { formatDate } from '../../lib/format.ts';
import { pressableRow } from '../../lib/pressable-row.ts';
import { Amount } from '../Amount.tsx';
import type { RowContext } from '../TransactionRow/row-context.ts';
import { TransactionRow } from '../TransactionRow/TransactionRow.tsx';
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
      <tr data-testid={`transfers-${date}`} className="tx-transfers" {...pressableRow(toggleAll)}>
        <PickTransfers date={date} {...picking} />
        <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
          {formatDate(date)}
        </td>
        {context.showAccount && <td className="hide-narrow" />}
        <td className="c-payee">
          <ToggleTransfers date={date} open={open} onToggle={onToggle} label={picking.label} />
        </td>
        <td className="c-cat hide-narrow">{others}</td>
        <td className="num c-amt">
          <Amount value={total} />
        </td>
        {context.showBalance && <td className="c-bal" />}
        <td className="c-act" />
      </tr>
      {open && transfers.map((transfer) => <TransactionRow key={transfer.id} transaction={transfer} context={context} inGroup />)}
    </>
  );
}
