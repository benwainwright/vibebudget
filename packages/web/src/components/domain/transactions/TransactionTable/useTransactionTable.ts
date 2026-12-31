import { useState } from 'react';
import type { ColumnWidths } from './column-widths.ts';

interface TransactionTableInput {
  readonly widths: ColumnWidths;
  readonly onResize: (widths: ColumnWidths) => void;
}

export function useTransactionTable({ widths, onResize }: TransactionTableInput) {
  const [dragged, setDragged] = useState<ColumnWidths | null>(null);
  return {
    widths: dragged ?? widths,
    onDrag: setDragged,
    onCancel: () => {
      setDragged(null);
    },
    onDone: (next: ColumnWidths) => {
      setDragged(null);
      onResize(next);
    },
  };
}
