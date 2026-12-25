import { required, type RecurringSummary } from '@budget/core';
import type { TableProps } from 'antd';
import type { SorterResult } from 'antd/es/table/interface';
import { useState } from 'react';
import type { Sorted, SortKey } from './sorting.ts';

const SORTER = 2;
const UNSORTED: Sorted = { key: 'order', order: 'ascend' };
const DIRECTIONS: ('ascend' | 'descend')[] = ['ascend', 'descend'];

export function useScheduleSorting() {
  const [sorted, setSorted] = useState(UNSORTED);
  const sortable = (key: SortKey) => ({ sorter: true, sortOrder: sorted.key === key ? sorted.order : null, sortDirections: DIRECTIONS });
  const onChange: NonNullable<TableProps<RecurringSummary>['onChange']> = (...change) => {
    const { columnKey, order } = required([change.at(SORTER)].flat()[0]) as SorterResult<RecurringSummary>;
    setSorted(order ? { key: columnKey as SortKey, order } : UNSORTED);
  };
  return { sorted, sortable, onChange };
}
