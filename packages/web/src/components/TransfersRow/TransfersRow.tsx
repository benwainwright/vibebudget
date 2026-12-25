import type { Transaction } from '@budget/core';
import type { RowContext } from '../TransactionRow/row-context.ts';
import { pressableRow } from '../../lib/pressable-row.ts';
import { Checkbox } from 'antd';
import { formatDate } from '../../lib/format.ts';
import { PlainButton } from '../PlainButton/PlainButton.tsx';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { Amount } from '../Amount/Amount.tsx';
import { TransactionRow } from '../TransactionRow/TransactionRow.tsx';

export function TransfersRow({
  date,
  transfers,
  open,
  onToggle,
  context,
}: {
  date: string;
  transfers: Transaction[];
  open: boolean;
  onToggle: () => void;
  context: RowContext;
}) {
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
        <td className="c-pick">
          <Checkbox
            aria-label={`Choose ${label} on ${formatDate(date)}`}
            checked={isAllChosen}
            indeterminate={chosen > 0 && !isAllChosen}
            onChange={(event) => {
              choose(event.target.checked);
            }}
          />
        </td>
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
