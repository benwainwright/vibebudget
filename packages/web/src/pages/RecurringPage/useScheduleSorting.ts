import { required, type RecurringSummary, narrowed, isAnyOf } from '@budget/core';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { SORT_KEYS, type Sorted, type SortKey } from './sorting.ts';

const UNSORTED: Sorted = { key: 'order', order: 'ascend' };
const DIRECTIONS: ('ascend' | 'descend')[] = ['ascend', 'descend'];

const isSortKey = (key: unknown): key is SortKey => isAnyOf(SORT_KEYS, key);

export function useScheduleSorting() {
  const [sorted, setSorted] = useState(UNSORTED);
  const sortable = (key: SortKey) => ({ sorter: true, sortOrder: sorted.key === key ? sorted.order : null, sortDirections: DIRECTIONS });
  const onChange: NonNullable<TableProps<RecurringSummary>['onChange']> = (_pages, ...[, sorter]) => {
    const { columnKey, order } = required([sorter].flat()[0]);
    setSorted(order ? { key: narrowed(columnKey, isSortKey), order } : UNSORTED);
  };
  return { sorted, sortable, onChange };
}
