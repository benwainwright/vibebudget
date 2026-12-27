import { valueFor, type SortOrder, type TransactionSort } from '@budget/core';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { SortArrows } from '#src/components/core/SortArrows.tsx';
import { COLUMN_LABELS } from './columns.ts';

export interface Sorting {
  readonly sort: TransactionSort;
  readonly order: SortOrder;
  readonly onSort: (column: TransactionSort) => void;
}

interface SortButtonProperties extends Sorting {
  readonly column: TransactionSort;
}

const ARROWS = { asc: 'up', desc: 'down' } as const;

export function SortButton({ column, sort, order, onSort }: SortButtonProperties) {
  const label = valueFor(COLUMN_LABELS, column);
  return (
    <PlainButton
      onClick={() => {
        onSort(column);
      }}
      aria-label={`Sort by ${label.toLowerCase()}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 'inherit' }}
    >
      {label}
      <SortArrows direction={column === sort ? valueFor(ARROWS, order) : null} />
    </PlainButton>
  );
}
