import type { SortOrder, TransactionSort } from '@budget/core';
import { CaretDownOutlined, CaretUpOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { PlainButton } from '../../ui.tsx';

/** Column widths in pixels; the payee takes what's left, at least PAYEE_MIN. */
const COLUMN_WIDTHS = { pick: 40, date: 120, account: 150, category: 260, amount: 120, balance: 120, actions: 56 };
const PAYEE_MIN = 200;
const tableWidth = (withAccount: boolean, withBalance: boolean) =>
  COLUMN_WIDTHS.pick +
  COLUMN_WIDTHS.date +
  PAYEE_MIN +
  COLUMN_WIDTHS.category +
  COLUMN_WIDTHS.amount +
  COLUMN_WIDTHS.actions +
  (withAccount ? COLUMN_WIDTHS.account : 0) +
  (withBalance ? COLUMN_WIDTHS.balance : 0);

interface Sorting {
  sort: TransactionSort;
  order: SortOrder;
  onSort: (column: TransactionSort) => void;
}

/** A column heading that sorts by its column, and the other way when pressed again. */
function Sortable({ column, label, sort, order, onSort, align }: Sorting & { column: TransactionSort; label: string; align?: 'right' }) {
  const active = column === sort;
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
        ...(align === 'right' ? { width: '100%', justifyContent: 'flex-end' } : {}),
      }}
    >
      {label}
      <span style={{ display: 'inline-flex', flexDirection: 'column', fontSize: 10, lineHeight: 0.8 }}>
        <CaretUpOutlined aria-hidden style={{ opacity: active && order === 'asc' ? 1 : 0.3 }} />
        <CaretDownOutlined aria-hidden style={{ opacity: active && order === 'desc' ? 1 : 0.3 }} />
      </span>
    </PlainButton>
  );
}

/** The transactions table, its headings sorting by their columns, around its rows. */
export function TransactionTable({
  showAccount,
  showBalance,
  children,
  pickAll,
  ...sorting
}: Sorting & { showAccount: boolean; showBalance: boolean; children: ReactNode; /** Chooses every row shown. */ pickAll: ReactNode }) {
  const { sort, order } = sorting;
  const ariaSort = (column: TransactionSort) => (column === sort ? (order === 'asc' ? 'ascending' : 'descending') : undefined);
  const heading = (column: TransactionSort, label: string, className: string, align?: 'right') => (
    <th className={className} aria-sort={ariaSort(column)}>
      <Sortable column={column} label={label} align={align} {...sorting} />
    </th>
  );
  return (
    // On a phone the table scrolls sideways by itself, rather than the whole page.
    <div className="app-table-wrap">
      {/* Fixed column widths, so loading more rows never moves the columns. */}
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
            {heading('date', 'Date', 'c-date')}
            {showAccount && heading('account', 'Account', 'hide-narrow')}
            {heading('payee', 'Payee', 'c-payee')}
            {heading('category', 'Category', 'c-cat')}
            {heading('amount', 'Amount', 'num c-amt', 'right')}
            {showBalance && <th className="num c-bal">Balance</th>}
            <th className="c-act" />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
