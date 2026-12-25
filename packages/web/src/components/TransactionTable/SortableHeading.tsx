import { CaretDownOutlined, CaretUpOutlined } from '@ant-design/icons';
import { valueFor, type SortOrder, type TransactionSort } from '@budget/core';
import { PlainButton } from '#src/components/PlainButton.tsx';

export interface Sorting {
  readonly sort: TransactionSort;
  readonly order: SortOrder;
  readonly onSort: (column: TransactionSort) => void;
}

interface SortableHeadingProperties extends Sorting {
  readonly column: TransactionSort;
  readonly label: string;
  readonly className: string | undefined;
  readonly align?: 'right';
}

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;
const FAINT = 0.3;

export function SortableHeading({ column, label, className, align, sort, order, onSort }: SortableHeadingProperties) {
  const direction = column === sort ? order : undefined;
  return (
    <th className={className} aria-sort={direction && valueFor(ARIA_SORT, direction)}>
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
          <CaretUpOutlined aria-hidden style={{ opacity: direction === 'asc' ? 1 : FAINT }} />
          <CaretDownOutlined aria-hidden style={{ opacity: direction === 'desc' ? 1 : FAINT }} />
        </span>
      </PlainButton>
    </th>
  );
}
