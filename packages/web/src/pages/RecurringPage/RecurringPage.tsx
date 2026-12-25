import { Grid, type TableProps, Flex, Button, Popconfirm, Alert, Table, Typography, Tag } from 'antd';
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
import type { SorterResult } from 'antd/es/table/interface';
import { EditOutlined, StopOutlined, SearchOutlined, PlusOutlined } from '@ant-design/icons';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { DeleteButton } from '../../components/DeleteButton/DeleteButton.tsx';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { SwitchField } from '../../components/SwitchField/SwitchField.tsx';
import { SortableList } from '../../components/Sortable/SortableList/SortableList.tsx';
import { SortableRow } from '../../components/Sortable/SortableRow/SortableRow.tsx';
import { rowTestId } from '../../lib/row-test-id.ts';
import { DragHandle } from '../../components/Sortable/DragHandle/DragHandle.tsx';
import { frequencyLabel, categoryName } from '../../lib/labels.ts';
import { Amount } from '../../components/Amount/Amount.tsx';
import { QueryText } from '../../components/QueryText/QueryText.tsx';
import { LastSeen } from './LastSeen/LastSeen.tsx';
import { NextDue } from './NextDue/NextDue.tsx';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { RecurringForm } from '../../components/RecurringForm/RecurringForm.tsx';
import { FindSchedules } from '../../components/FindSchedules/FindSchedules.tsx';

export function RecurringPage() {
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
  const actions = (series: RecurringSummary) => (
    <Flex gap={4} justify="flex-end">
      <Button
        type="text"
        icon={<EditOutlined aria-hidden />}
        aria-label={`Edit ${series.name}`}
        disabled={isUnsaved(series.id)}
        onClick={() => {
          setEditing(series);
        }}
      />
      {!isInactive(series, today) && (
        <Popconfirm
          title={`Cancel ${series.name}?`}
          description="Its last payment becomes today, so nothing more is due."
          okText="Cancel it"
          cancelText="Keep it"
          onConfirm={() => {
            cancel.mutate(series);
          }}
        >
          <Button type="text" icon={<StopOutlined aria-hidden />} aria-label={`Cancel ${series.name}`} disabled={isUnsaved(series.id)} />
        </Popconfirm>
      )}
      <DeleteButton
        label={`Delete ${series.name}`}
        warning={`Delete ${series.name}? Its transactions stay, no longer linked to it.`}
        disabled={isUnsaved(series.id)}
        onConfirm={() => {
          remove.mutate(series.id);
        }}
      />
    </Flex>
  );

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Scheduled"
        extra={
          <>
            <Button
              icon={<SearchOutlined aria-hidden />}
              onClick={() => {
                setFinding(true);
              }}
            >
              Find possible schedules
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden />}
              onClick={() => {
                setEditing('new');
              }}
            >
              Add scheduled transaction
            </Button>
          </>
        }
      />
      <Muted>
        Bills, subscriptions, wages and one-off payments you expect. Transactions that match are linked to them, past ones included, and
        given their category if they have none. If two could match, the higher one wins. Auto budget funds the payments due before your next
        pay day.
      </Muted>
      {recurring.error && <Alert type="error" title={recurring.error.message} />}
      <SwitchField
        label="Show inactive"
        description="Schedules with nothing more due, such as ones that have ended."
        checked={showInactive}
        onChange={setShowInactive}
      />

      <SortableList
        ids={ids}
        onReorder={(order) => {
          reorder.mutate(order);
        }}
      >
        <Table<RecurringSummary>
          {...(isNarrow ? {} : { scroll: { x: 800 }, tableLayout: 'auto' as const })}
          components={{ body: { row: SortableRow } }}
          size={isNarrow ? 'small' : undefined}
          rowKey="id"
          dataSource={list}
          loading={recurring.isPending}
          pagination={false}
          onChange={onChange}
          showSorterTooltip={false}
          onRow={rowTestId((series) => `recurring-${series.name}`)}
          locale={{ emptyText: recurring.data ? 'No scheduled transactions yet.' : ' ' }}
          columns={[
            {
              key: 'order',
              width: 40,
              render: (_item, series) => <DragHandle name={series.name} disabled={isUnsaved(series.id) || !isInOrderView} />,
            },
            {
              title: 'Scheduled transaction',
              key: 'name',
              ...sortable('name'),
              render: (_item, series) => (
                <>
                  <Flex gap={6} align="center" wrap>
                    <Typography.Text strong>{series.name}</Typography.Text>
                    <Tag>{frequencyLabel(series.frequency)}</Tag>
                    {series.isSalary && <Tag color="green">Salary</Tag>}
                    {series.amount !== null && <Amount value={series.amount} />}
                    {series.categoryId && (
                      <Tag color="blue">
                        {categoryName({ categoryId: series.categoryId, categories: categories.data?.categories ?? [] })}
                      </Tag>
                    )}
                  </Flex>
                  <div>
                    <QueryText query={series.query} />
                  </div>
                  {isNarrow && (
                    <Flex gap={16} wrap align="end" style={{ marginTop: 6 }}>
                      <LastSeen series={series} />
                      {series.nextDue && (
                        <div>
                          <Muted small>Next due</Muted>
                          <NextDue series={series} today={today} />
                        </div>
                      )}
                      <div style={{ marginLeft: 'auto' }}>{actions(series)}</div>
                    </Flex>
                  )}
                </>
              ),
            },
            ...(isNarrow
              ? []
              : [
                  {
                    title: 'Last seen',
                    key: 'last',
                    width: 130,
                    ...sortable('last'),
                    render: (_item: unknown, series: RecurringSummary) => <LastSeen series={series} />,
                  },
                  {
                    title: 'Next due',
                    key: 'next',
                    width: 215,
                    ...sortable('next'),
                    render: (_item: unknown, series: RecurringSummary) => <NextDue series={series} today={today} />,
                  },
                ]),
            ...(isNarrow
              ? []
              : [
                  {
                    key: 'actions',
                    width: 136,
                    align: 'right' as const,
                    fixed: 'right' as const,
                    render: (_item: unknown, series: RecurringSummary) => actions(series),
                  },
                ]),
          ]}
        />
      </SortableList>

      <SlideIn
        open={editing !== null}
        onClose={closeEditor}
        title={editing === 'new' ? 'Add scheduled transaction' : 'Edit scheduled transaction'}
        width={560}
      >
        {editing !== null && <RecurringForm series={editing === 'new' ? null : editing} onDone={closeEditor} />}
      </SlideIn>
      {finding && (
        <FindSchedules
          onClosed={() => {
            setFinding(false);
          }}
        />
      )}
    </Flex>
  );
}
