import { SpokenHead } from '#src/components/core/SpokenHead/SpokenHead.tsx';
import { COLUMN_LABELS } from './columns.ts';
import { valueFor, type TransactionColumn } from '@budget/core';
import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import type { ColumnWidths } from './column-widths.ts';
import { ColumnHeadings } from './ColumnHeadings.tsx';
import type { ListLayout } from './columns.ts';
import type { Sorting } from './SortButton.tsx';
import { TableColumns } from './TableColumns.tsx';
import styles from './TransactionTable.module.css';
import { useTransactionTable } from './useTransactionTable.ts';

interface TransactionTableProperties {
  readonly layout: ListLayout;
  readonly columns: readonly TransactionColumn[];
  readonly hasMenu: boolean;
  readonly widths: ColumnWidths;
  readonly onResize: (widths: ColumnWidths) => void;
  readonly sorting: Sorting;
  readonly pickAll: ReactNode;
  readonly children: ReactNode;
}

const LAYOUT_CLASSES = {
  table: styles['asTable'],
  'two-line': styles['asTwoLines'],
  phone: styles['onPhone'],
};

export function TransactionTable({
  layout,
  children,
  widths,
  onResize,
  ...headings
}: TransactionTableProperties) {
  const { columns, hasMenu } = headings;
  const resizing = useTransactionTable({ widths, onResize });
  const isTable = layout === 'table';
  return (
    <div className={clsx('app-table-wrap app-table-page', styles['around'])}>
      <table
        aria-label="Transactions"
        className={clsx('app-table', styles['txTable'], valueFor(LAYOUT_CLASSES, layout))}
      >
        {isTable && <TableColumns columns={columns} widths={resizing.widths} hasMenu={hasMenu} />}
        {layout === 'phone' ? (
          <SpokenHead
            columns={[
              'Choose',
              ...columns.map((column) => valueFor(COLUMN_LABELS, column)),
              'Actions',
            ]}
          />
        ) : (
          <ColumnHeadings
            {...headings}
            isResizable={isTable}
            onDrag={resizing.onDrag}
            onDone={resizing.onDone}
          />
        )}
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
