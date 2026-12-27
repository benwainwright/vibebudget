import { CaretDownOutlined, CaretUpOutlined } from '@ant-design/icons';
import { valueFor, type SortOrder, type TransactionSort } from '@budget/core';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { COLUMN_LABELS } from './columns.ts';

export interface Sorting {
  readonly sort: TransactionSort;
  readonly order: SortOrder;
  readonly onSort: (column: TransactionSort) => void;
}

interface SortButtonProperties extends Sorting {
  readonly column: TransactionSort;
}

const FAINT = 0.5;

export function SortButton({ column, sort, order, onSort }: SortButtonProperties) {
  const direction = column === sort ? order : undefined;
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
      <span
        style={{
          display: 'inline-flex',
          flexDirection: 'column',
          fontSize: '0.625rem',
          lineHeight: 0.8,
        }}
      >
        <CaretUpOutlined aria-hidden style={{ opacity: direction === 'asc' ? 1 : FAINT }} />
        <CaretDownOutlined aria-hidden style={{ opacity: direction === 'desc' ? 1 : FAINT }} />
      </span>
    </PlainButton>
  );
}
