import type { TransactionSort, SortOrder } from '@budget/core';
import { PlainButton } from '../../PlainButton/PlainButton.tsx';
import { CaretUpOutlined, CaretDownOutlined } from '@ant-design/icons';

export interface Sorting {
  sort: TransactionSort;
  order: SortOrder;
  onSort: (column: TransactionSort) => void;
}

export function Sortable({
  column,
  label,
  sort,
  order,
  onSort,
  align,
}: Sorting & { column: TransactionSort; label: string; align?: 'right' | undefined }) {
  const isActive = column === sort;
  return (
    <PlainButton
      onClick={() => {
        onSort(column);
      }}
      aria-label={`Sort by ${label.toLowerCase()}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontWeight: 'inherit',
        ...(align === 'right' && { width: '100%', justifyContent: 'flex-end' }),
      }}
    >
      {label}
      <span style={{ display: 'inline-flex', flexDirection: 'column', fontSize: 10, lineHeight: 0.8 }}>
        <CaretUpOutlined aria-hidden style={{ opacity: isActive && order === 'asc' ? 1 : 0.3 }} />
        <CaretDownOutlined aria-hidden style={{ opacity: isActive && order === 'desc' ? 1 : 0.3 }} />
      </span>
    </PlainButton>
  );
}

export interface HeadingInput {
  column: TransactionSort;
  label: string;
  className: string;
  align?: 'right';
}
