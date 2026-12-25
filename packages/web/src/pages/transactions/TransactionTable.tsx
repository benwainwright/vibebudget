import type { SortOrder, TransactionSort } from '@budget/core';
import { CaretDownOutlined, CaretUpOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { PlainButton } from '../../ui.tsx';

const COLUMN_WIDTHS = { pick: 40, date: 120, account: 150, category: 260, amount: 120, balance: 120, actions: 56 };
const PAYEE_MIN = 200;
const tableWidth = (hasAccount: boolean, hasBalance: boolean) =>
  COLUMN_WIDTHS.pick +
  COLUMN_WIDTHS.date +
  PAYEE_MIN +
  COLUMN_WIDTHS.category +
  COLUMN_WIDTHS.amount +
  COLUMN_WIDTHS.actions +
  (hasAccount ? COLUMN_WIDTHS.account : 0) +
  (hasBalance ? COLUMN_WIDTHS.balance : 0);

interface Sorting {
  sort: TransactionSort;
  order: SortOrder;
  onSort: (column: TransactionSort) => void;
}

function Sortable({
  column,
  label,
  sort,
  order,
  onSort,
  align,
}: Sorting & { column: TransactionSort; label: string; align?: 'right' | undefined }) {
  const isActive = column === sort;
  return (
    <PlainButton
      onClick={() => {
        onSort(column);
      }}
      aria-label={`Sort by ${label.toLowerCase()}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontWeight: 'inherit',
        ...(align === 'right' && { width: '100%', justifyContent: 'flex-end' }),
      }}
    >
      {label}
      <span style={{ display: 'inline-flex', flexDirection: 'column', fontSize: 10, lineHeight: 0.8 }}>
        <CaretUpOutlined aria-hidden style={{ opacity: isActive && order === 'asc' ? 1 : 0.3 }} />
        <CaretDownOutlined aria-hidden style={{ opacity: isActive && order === 'desc' ? 1 : 0.3 }} />
      </span>
    </PlainButton>
  );
}

interface HeadingInput {
  column: TransactionSort;
  label: string;
  className: string;
  align?: 'right';
}

export function TransactionTable({
  showAccount,
  showBalance,
  children,
  pickAll,
  ...sorting
}: Sorting & { showAccount: boolean; showBalance: boolean; children: ReactNode; pickAll: ReactNode }) {
  const { sort, order } = sorting;
  const ariaSort = (column: TransactionSort) => (column === sort ? (order === 'asc' ? 'ascending' : 'descending') : undefined);
  const heading = ({ column, label, className, align }: HeadingInput) => (
    <th className={className} aria-sort={ariaSort(column)}>
      <Sortable column={column} label={label} align={align} {...sorting} />
    </th>
  );
  return (
    <div className="app-table-wrap">
      <table className="app-table tx-table" style={{ minWidth: tableWidth(showAccount, showBalance) }}>
        <colgroup>
          <col style={{ width: COLUMN_WIDTHS.pick }} />
          <col style={{ width: COLUMN_WIDTHS.date }} />
          {showAccount && <col style={{ width: COLUMN_WIDTHS.account }} />}
          <col />
          <col style={{ width: COLUMN_WIDTHS.category }} />
          <col style={{ width: COLUMN_WIDTHS.amount }} />
          {showBalance && <col style={{ width: COLUMN_WIDTHS.balance }} />}
          <col style={{ width: COLUMN_WIDTHS.actions }} />
        </colgroup>
        <thead>
          <tr>
            <th className="c-pick">{pickAll}</th>
            {heading({ column: 'date', label: 'Date', className: 'c-date' })}
            {showAccount && heading({ column: 'account', label: 'Account', className: 'hide-narrow' })}
            {heading({ column: 'payee', label: 'Payee', className: 'c-payee' })}
            {heading({ column: 'category', label: 'Category', className: 'c-cat' })}
            {heading({ column: 'amount', label: 'Amount', className: 'num c-amt', align: 'right' })}
            {showBalance && <th className="num c-bal">Balance</th>}
            <th className="c-act" />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
