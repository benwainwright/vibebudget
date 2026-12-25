import type { ReactNode } from 'react';
import { SortableHeading, type Sorting } from './SortableHeading/SortableHeading.tsx';
import { tableWidth } from './table-width.ts';
import { TableColumns } from './TableColumns/TableColumns.tsx';

interface TransactionTableProperties extends Sorting {
  readonly showAccount: boolean;
  readonly showBalance: boolean;
  readonly children: ReactNode;
  readonly pickAll: ReactNode;
}

export function TransactionTable({ showAccount, showBalance, children, pickAll, sort, order, onSort }: TransactionTableProperties) {
  const sorting = { sort, order, onSort };
  return (
    <div className="app-table-wrap">
      <table className="app-table tx-table" style={{ minWidth: tableWidth(showAccount, showBalance) }}>
        <TableColumns showAccount={showAccount} showBalance={showBalance} />
        <thead>
          <tr>
            <th className="c-pick">{pickAll}</th>
            <SortableHeading column="date" label="Date" className="c-date" {...sorting} />
            {showAccount && <SortableHeading column="account" label="Account" className="hide-narrow" {...sorting} />}
            <SortableHeading column="payee" label="Payee" className="c-payee" {...sorting} />
            <SortableHeading column="category" label="Category" className="c-cat" {...sorting} />
            <SortableHeading column="amount" label="Amount" className="num c-amt" align="right" {...sorting} />
            {showBalance && <th className="num c-bal">Balance</th>}
            <th className="c-act" />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
