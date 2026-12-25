import { Grid, type TableProps } from 'antd';
import { useRecurring, useCategories } from '../../queries/use-queries.ts';
import { useSearchParams } from 'react-router';
import { useState } from 'react';
import { type RecurringSummary, toIsoDate } from '@budget/core';
import { type Sorted, endedToday, isInactive, COMPARE, type SortKey } from './sorting.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateList, inOrder } from '../../cache/lists.ts';
import { updateTransactions } from '../../cache/transaction-lists.ts';
import { type SorterResult } from 'antd/es/table/interface';

export function useRecurringPage() {
  const isNarrow = Grid.useBreakpoint().sm === false;
  const recurring = useRecurring();
  const categories = useCategories();
  const [parameters, setParameters] = useSearchParams();
  const [chosen, setEditing] = useState<RecurringSummary | 'new' | null>(null);
  const editId = parameters.get('edit');
  const editing = chosen ?? recurring.data?.find((series) => series.id === editId) ?? null;
  const closeEditor = () => {
    setEditing(null);
    if (editId) setParameters({}, { replace: true });
  };
  const [finding, setFinding] = useState(false);
  const [sorted, setSorted] = useState<Sorted>({ key: 'order', order: 'ascend' });
  const [showInactive, setShowInactive] = useState(false);
  const cancel = useOptimistic({
    mutationFn: (series: RecurringSummary) =>
      unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: { query: endedToday(series.query) } })),
    affects: [['recurring'], ['budget'], ['dashboard'], ['transactions']],
    update: (queryClient, cancelled) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) =>
          list.map((series) => (series.id === cancelled.id ? { ...series, query: endedToday(series.query), nextDue: null } : series)),
      });
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.recurring[':id'].$delete({ param: { id } })),
    affects: [['recurring'], ['transactions'], ['budget']],
    update: (queryClient, id) => {
      updateList<RecurringSummary>({ queryClient, queryKey: ['recurring'], change: (list) => list.filter((series) => series.id !== id) });
      updateTransactions(queryClient, (transaction) =>
        transaction.recurringId === id ? { ...transaction, recurringId: null } : transaction,
      );
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.recurring.order.$put({ json: { ids } })),
    affects: [['recurring']],
    update: (queryClient, ids) => {
      updateList<RecurringSummary>({ queryClient, queryKey: ['recurring'], change: (list) => inOrder(list, ids) });
    },
  });
  const all = recurring.data ?? [];
  const today = toIsoDate(new Date());
  const shown = showInactive ? all : all.filter((series) => !isInactive(series, today));
  const list =
    sorted.key === 'order'
      ? shown
      : shown.toSorted(
          (first, second) =>
            COMPARE[sorted.key as Exclude<SortKey, 'order'>](first, second, sorted.order) * (sorted.order === 'ascend' ? 1 : -1),
        );
  const sortable = (key: SortKey) => ({
    sorter: true,
    sortOrder: sorted.key === key ? sorted.order : null,
    sortDirections: ['ascend', 'descend'] as ('ascend' | 'descend')[],
  });
  const onChange: TableProps<RecurringSummary>['onChange'] = (_item, __, sorter) => {
    const { columnKey, order } = sorter as SorterResult<RecurringSummary>;
    setSorted(order ? { key: columnKey as SortKey, order } : { key: 'order', order: 'ascend' });
  };
  const isInOrderView = sorted.key === 'order' && (showInactive || all.every((series) => !isInactive(series, today)));
  const ids = list.map((series) => series.id);
  return {
    isNarrow,
    recurring,
    categories,
    setEditing,
    editing,
    closeEditor,
    finding,
    setFinding,
    showInactive,
    setShowInactive,
    cancel,
    remove,
    reorder,
    today,
    list,
    sortable,
    onChange,
    isInOrderView,
    ids,
  };
}
