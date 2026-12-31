import { isAnyOf, TRANSACTION_SORTS, getValue, type TransactionColumn } from '@budget/core';
import type { ReactNode } from 'react';
import { findCellClass } from './cell-classes.ts';
import { COLUMN_LABELS } from './columns.ts';
import { SortButton, type Sorting } from './SortButton.tsx';

interface ColumnHeadingProperties {
  readonly column: TransactionColumn;
  readonly sorting: Sorting;
  readonly children: ReactNode;
}

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

export function ColumnHeading({ column, sorting, children }: ColumnHeadingProperties) {
  const label = getValue(COLUMN_LABELS, column);
  const direction = column === sorting.sort ? getValue(ARIA_SORT, sorting.order) : undefined;
  return (
    <th className={findCellClass(column)} aria-sort={direction} data-column={column}>
      {isAnyOf(TRANSACTION_SORTS, column) ? <SortButton column={column} {...sorting} /> : label}
      {children}
    </th>
  );
}
