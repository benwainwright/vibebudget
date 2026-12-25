import { boundedQuery, dateBounds, toIsoDate, type RecurringSummary } from '@budget/core';
import { CalendarOutlined, EditOutlined, PlusOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Grid, Popconfirm, Table, Tag, Typography, type TableProps } from 'antd';
import type { SorterResult } from 'antd/es/table/interface';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { client, unwrap } from '../../api.ts';
import { inOrder, isUnsaved, updateList, updateTransactions } from '../../cache.ts';
import { ChangedNote, ChangePayment } from '../../components/ChangePayment.tsx';
import { DeleteButton } from '../../components/DeleteButton.tsx';
import { SETTLING_AFFECTS } from '../../components/OverduePayment.tsx';
import { QueryText } from '../../components/QueryInput.tsx';
import { SlideIn } from '../../components/SlideIn.tsx';
import { categoryName, frequencyLabel } from '../../labels.ts';
import { formatDate } from '../../format.ts';
import { useCategories, useOptimistic, useRecurring } from '../../queries.ts';
import { DragHandle, SortableList, SortableRow } from '../../components/Sortable.tsx';
import { Amount, Muted, PageHeader, PlainButton, rowTestId, SwitchField } from '../../ui.tsx';
import { clause, searchLink } from '../../searchLink.ts';
import { RecurringForm } from './RecurringForm.tsx';
import { FindSchedules } from './ScheduleSuggestions.tsx';

const isInactive = (series: RecurringSummary, today: string) => {
  const end = dateBounds(series.query).to;
  return (
    (end !== null && end <= today) ||
    (series.nextDue === null && (series.lastDate !== null || end !== null || series.settledByHand?.dismissed === true))
  );
};

const endedToday = (query: string) => boundedQuery({ query, from: null, to: toIsoDate(new Date()) });

type SortKey = 'order' | 'name' | 'last' | 'next';

type Sorted = { key: SortKey; order: 'ascend' | 'descend' };

const byDate = ({ a: left, b: right, order }: { a: string | null; b: string | null; order: Sorted['order'] }) => {
  const missing = order === 'ascend' ? '9999-12-31' : '';
  const [first, second] = [left, right].map((date) => date ?? missing) as [string, string];
  return first.localeCompare(second);
};

const COMPARE: Record<Exclude<SortKey, 'order'>, (a: RecurringSummary, b: RecurringSummary, order: Sorted['order']) => number> = {
  name: (first, second) => first.name.localeCompare(second.name),
  last: (first, second, order) => byDate({ a: first.lastDate, b: second.lastDate, order }),
  next: (first, second, order) => byDate({ a: first.nextDue, b: second.nextDue, order }),
};

function SettledByHand({ series }: { series: RecurringSummary }) {
  const undo = useOptimistic({
    mutationFn: (date: string) => unwrap(client.recurring[':id'].payments[':date'].$delete({ param: { id: series.id, date } })),
    affects: SETTLING_AFFECTS,
    update: (queryClient) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) => list.map((other) => (other.id === series.id ? { ...other, settledByHand: null } : other)),
      });
    },
  });
  const settled = series.settledByHand;
  if (!settled) return null;
  return (
    <Flex gap={6} align="center">
      <Muted small>
        {formatDate(settled.date)} {settled.dismissed ? 'dismissed' : 'matched by you'}
      </Muted>
      <PlainButton
        aria-label={`Undo for ${series.name}`}
        onClick={() => {
          undo.mutate(settled.date);
        }}
      >
        <Typography.Link style={{ fontSize: 12 }}>Undo</Typography.Link>
      </PlainButton>
    </Flex>
  );
}

function LastSeen({ series }: { series: RecurringSummary }) {
  if (series.lastDate === null || series.lastAmount === null) {
    return (
      <Flex vertical>
        <Muted>Not seen yet</Muted>
        <SettledByHand series={series} />
      </Flex>
    );
  }
  return (
    <Flex vertical>
      <Typography.Text>{formatDate(series.lastDate)}</Typography.Text>
      <Amount value={series.lastAmount} />
      <Link to={searchLink(clause('schedule', series.name))} style={{ fontSize: 12 }}>
        {series.matched} match{series.matched === 1 ? '' : 'es'}
      </Link>
      <SettledByHand series={series} />
    </Flex>
  );
}

function NextDue({ series, today }: { series: RecurringSummary; today: string }) {
  if (!series.nextDue) return null;
  return (
    <Flex vertical style={{ maxWidth: 260 }}>
      <Flex gap={6} align="center">
        <Typography.Text>{formatDate(series.nextDue)}</Typography.Text>
        {series.nextDue < today && <Tag color="orange">Late</Tag>}
        {series.next && <ChangePayment payment={series.next} icon={<CalendarOutlined aria-hidden />} />}
      </Flex>
      {series.next && <ChangedNote payment={series.next} />}
    </Flex>
  );
}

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
