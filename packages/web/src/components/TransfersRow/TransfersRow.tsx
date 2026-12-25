import { PickTransfers } from './PickTransfers/PickTransfers.tsx';
import type { Transaction } from '@budget/core';
import type { RowContext } from '../TransactionRow/row-context.ts';
import { pressableRow } from '../../lib/pressable-row.ts';

import { formatDate } from '../../lib/format.ts';
import { PlainButton } from '../PlainButton/PlainButton.tsx';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { Amount } from '../Amount/Amount.tsx';
import { TransactionRow } from '../TransactionRow/TransactionRow.tsx';

export interface TransfersRowProperties {
  readonly date: string;
  readonly transfers: Transaction[];
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly context: RowContext;
}

export function TransfersRow({ date, transfers, open, onToggle, context }: TransfersRowProperties) {
  const label = `${String(transfers.length)} transfers`;
  const chosen = transfers.filter((transfer) => context.picked.has(transfer.id)).length;
  const isAllChosen = chosen === transfers.length;
  const choose = (isOn: boolean) => {
    for (const transfer of transfers) {
      context.onPick(transfer.id, isOn);
    }
  };
  const others = new Set(transfers.map((transfer) => transfer.transferAccountId && context.accountName.get(transfer.transferAccountId)));
  return (
    <>
      <tr
        data-testid={`transfers-${date}`}
        className="tx-transfers"
        {...pressableRow(() => {
          choose(!isAllChosen);
        })}
      >
        <PickTransfers date={date} label={label} isAllChosen={isAllChosen} chosen={chosen} choose={choose} />
        <td className="c-date" style={{ whiteSpace: 'nowrap' }}>
          {formatDate(date)}
        </td>
        {context.showAccount && <td className="hide-narrow" />}
        <td className="c-payee">
          <PlainButton aria-expanded={open} aria-label={`${label} on ${formatDate(date)}`} onClick={onToggle}>
            {open ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />} {label}
          </PlainButton>
        </td>
        <td className="c-cat hide-narrow">{[...others].filter(Boolean).join(', ')}</td>
        <td className="num c-amt">
          <Amount value={transfers.reduce((total, transfer) => total + transfer.amount, 0)} />
        </td>
        {context.showBalance && <td className="c-bal" />}
        <td className="c-act" />
      </tr>
      {open && transfers.map((transfer) => <TransactionRow key={transfer.id} transaction={transfer} context={context} inGroup />)}
    </>
  );
}
