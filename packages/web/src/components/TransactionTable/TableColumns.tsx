import type { TransactionColumn } from '@budget/core';
import { columnStyles, MENU_WIDTH, PICK_WIDTH, type ColumnWidths } from './column-widths.ts';

interface TableColumnsProperties {
  readonly columns: readonly TransactionColumn[];
  readonly widths: ColumnWidths;
  readonly hasMenu: boolean;
}

export function TableColumns({ columns, widths, hasMenu }: TableColumnsProperties) {
  return (
    <colgroup>
      <col style={{ width: PICK_WIDTH }} />
      {columnStyles({ columns, widths, hasMenu }).map(({ column, width }) => (
        <col key={column} style={{ width }} />
      ))}
      {hasMenu && <col style={{ width: MENU_WIDTH }} />}
    </colgroup>
  );
}
