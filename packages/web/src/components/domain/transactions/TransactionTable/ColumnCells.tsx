import { getValue, type TransactionColumn } from '@budget/core';
import type { ReactNode } from 'react';
import { findCellClass } from './cell-classes.ts';

interface ColumnCellsProperties {
  readonly columns: readonly TransactionColumn[];
  readonly cells: Partial<Record<TransactionColumn, ReactNode>>;
}

export function ColumnCells({ columns, cells }: ColumnCellsProperties) {
  return columns.map((column) =>
    column === 'payee' ? (
      <th key={column} scope="row" className={findCellClass(column)}>
        {getValue(cells, column)}
      </th>
    ) : (
      <td key={column} className={findCellClass(column)} data-category-cell={column === 'category' ? true : undefined}>
        {getValue(cells, column)}
      </td>
    ),
  );
}
