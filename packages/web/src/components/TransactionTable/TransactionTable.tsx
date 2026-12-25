import { clsx } from 'clsx';
import styles from './TransactionTable.module.css';
import type { ReactNode } from 'react';
import { SortableHeading, type Sorting } from './SortableHeading.tsx';
import { tableWidth } from './table-width.ts';
import { TableColumns } from './TableColumns.tsx';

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
      <table className={clsx('app-table', styles['txTable'])} style={{ minWidth: tableWidth(showAccount, showBalance) }}>
        <TableColumns showAccount={showAccount} showBalance={showBalance} />
        <thead>
          <tr>
            <th className={styles['cPick']}>{pickAll}</th>
            <SortableHeading column="date" label="Date" className={styles['cDate']} {...sorting} />
            {showAccount && <SortableHeading column="account" label="Account" className="hide-narrow" {...sorting} />}
            <SortableHeading column="payee" label="Payee" className={styles['cPayee']} {...sorting} />
            <SortableHeading column="category" label="Category" className={styles['cCat']} {...sorting} />
            <SortableHeading column="amount" label="Amount" className={clsx('num', styles['cAmt'])} align="right" {...sorting} />
            {showBalance && <th className={clsx('num', styles['cBal'])}>Balance</th>}
            <th className={styles['cAct']} />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
