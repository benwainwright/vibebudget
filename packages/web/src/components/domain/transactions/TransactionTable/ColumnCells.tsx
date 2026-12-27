import { valueFor, type TransactionColumn } from '@budget/core';
import type { ReactNode } from 'react';
import { cellClass } from './cell-classes.ts';

interface ColumnCellsProperties {
  readonly columns: readonly TransactionColumn[];
  readonly cells: Partial<Record<TransactionColumn, ReactNode>>;
}

export function ColumnCells({ columns, cells }: ColumnCellsProperties) {
  return columns.map((column) =>
    column === 'payee' ? (
      <th key={column} scope="row" className={cellClass(column)}>
        {valueFor(cells, column)}
      </th>
    ) : (
      <td
        key={column}
        className={cellClass(column)}
        data-category-cell={column === 'category' ? true : undefined}
      >
        {valueFor(cells, column)}
      </td>
    ),
  );
}
