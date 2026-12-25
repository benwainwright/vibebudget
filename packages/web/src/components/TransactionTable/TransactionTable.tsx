import { type Sorting, type HeadingInput, Sortable } from './SortableHeading/SortableHeading.tsx';
import type { ReactNode } from 'react';
import type { TransactionSort } from '@budget/core';
import { tableWidth, COLUMN_WIDTHS } from './table-width.ts';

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
