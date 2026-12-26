import { isAnyOf, TRANSACTION_SORTS, valueFor, type TransactionColumn } from '@budget/core';
import type { ReactNode } from 'react';
import { cellClass } from './cell-classes.ts';
import { COLUMN_LABELS } from './columns.ts';
import { SortButton, type Sorting } from './SortButton.tsx';

interface ColumnHeadingProperties {
  readonly column: TransactionColumn;
  readonly sorting: Sorting;
  readonly children: ReactNode;
}

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

export function ColumnHeading({ column, sorting, children }: ColumnHeadingProperties) {
  const label = valueFor(COLUMN_LABELS, column);
  const direction = column === sorting.sort ? valueFor(ARIA_SORT, sorting.order) : undefined;
  return (
    <th className={cellClass(column)} aria-sort={direction} data-column={column}>
      {isAnyOf(TRANSACTION_SORTS, column) ? <SortButton column={column} {...sorting} /> : label}
      {children}
    </th>
  );
}
