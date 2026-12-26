import { valueFor, type TransactionColumn } from '@budget/core';
import type { ReactNode } from 'react';
import { cellClass } from './cell-classes.ts';

interface ColumnCellsProperties {
  readonly columns: readonly TransactionColumn[];
  readonly cells: Partial<Record<TransactionColumn, ReactNode>>;
}

export function ColumnCells({ columns, cells }: ColumnCellsProperties) {
  return columns.map((column) => (
    <td key={column} className={cellClass(column)} data-category-cell={column === 'category' ? true : undefined}>
      {valueFor(cells, column)}
    </td>
  ));
}
