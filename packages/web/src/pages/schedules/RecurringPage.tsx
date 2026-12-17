import { toIsoDate, type RecurringSummary } from '@budget/core';
import { EditOutlined, PlusOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Modal, Popconfirm, Table, Tag, Typography, type TableProps } from 'antd';
import type { SorterResult } from 'antd/es/table/interface';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { client, unwrap } from '../../api.ts';
import { inOrder, isUnsaved, updateList, updateTransactions } from '../../cache.ts';
import { DeleteButton } from '../../components/DeleteButton.tsx';
import { QueryText } from '../../components/QueryInput.tsx';
import { categoryName, FREQUENCY_LABELS } from '../../labels.ts';
import { moved } from '../../forms.ts';
import { formatDate } from '../../format.ts';
import { useCategories, useOptimistic, useRecurring } from '../../queries.ts';
import { Amount, Muted, MoveButtons, PageHeader, rowTestId, SwitchField } from '../../ui.tsx';
import { clause, searchLink } from '../../searchLink.ts';
import { RecurringForm } from './RecurringForm.tsx';
import { FindSchedules } from './ScheduleSuggestions.tsx';

const inactive = (series: RecurringSummary, today: string) =>
  // Cancelled: its last payment is today or before, even if one before it never came.
  (series.endDate !== null && series.endDate <= today) ||
  (series.nextDue === null && (series.lastDate !== null || series.endDate !== null));

type SortKey = 'order' | 'name' | 'last' | 'next';

type Sorted = { key: SortKey; order: 'ascend' | 'descend' };

/** Missing dates sort last, whichever way. */
const byDate = (a: string | null, b: string | null, order: Sorted['order']) => {
  const missing = order === 'ascend' ? '9999-12-31' : '';
  const [first, second] = [a, b].map((date) => date ?? missing) as [string, string];
  return first.localeCompare(second);
};

const COMPARE: Record<Exclude<SortKey, 'order'>, (a: RecurringSummary, b: RecurringSummary, order: Sorted['order']) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  last: (a, b, order) => byDate(a.lastDate, b.lastDate, order),
  next: (a, b, order) => byDate(a.nextDue, b.nextDue, order),
};

export function RecurringPage() {
  const recurring = useRecurring();
  const categories = useCategories();
  const [params, setParams] = useSearchParams();
  const [chosen, setEditing] = useState<RecurringSummary | 'new' | null>(null);
  // A transaction's schedule tag opens its schedule here.
  const editId = params.get('edit');
  const editing = chosen ?? recurring.data?.find((series) => series.id === editId) ?? null;
  const closeEditor = () => {
    setEditing(null);
    if (editId) setParams({}, { replace: true });
  };
  const [finding, setFinding] = useState(false);
  const [sorted, setSorted] = useState<Sorted>({ key: 'order', order: 'ascend' });
  const [showInactive, setShowInactive] = useState(false);
  const cancel = useOptimistic({
    mutationFn: (id: string) => unwrap(client.recurring[':id'].$patch({ param: { id }, json: { endDate: toIsoDate(new Date()) } })),
    affects: [['recurring'], ['budget'], ['dashboard']],
    update: (queryClient, id) =>
      updateList<RecurringSummary>(queryClient, ['recurring'], (list) =>
        list.map((series) => (series.id === id ? { ...series, endDate: toIsoDate(new Date()), nextDue: null } : series)),
      ),
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.recurring[':id'].$delete({ param: { id } })),
    // The budget lists each category's scheduled payments.
    affects: [['recurring'], ['transactions'], ['budget']],
    update: (queryClient, id) => {
      updateList<RecurringSummary>(queryClient, ['recurring'], (list) => list.filter((series) => series.id !== id));
      updateTransactions(queryClient, (transaction) =>
        transaction.recurringId === id ? { ...transaction, recurringId: null } : transaction,
      );
    },
  });
  const reorder = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.recurring.order.$put({ json: { ids } })),
    affects: [['recurring']],
    update: (queryClient, ids) => updateList<RecurringSummary>(queryClient, ['recurring'], (list) => inOrder(list, ids)),
  });
  const all = recurring.data ?? [];
  const today = toIsoDate(new Date());
  const shown = showInactive ? all : all.filter((series) => !inactive(series, today));
  const list =
    sorted.key === 'order'
      ? sorted.order === 'ascend'
        ? shown
        : [...shown].reverse()
      : [...shown].sort(
          (a, b) => COMPARE[sorted.key as Exclude<SortKey, 'order'>](a, b, sorted.order) * (sorted.order === 'ascend' ? 1 : -1),
        );
  const sortable = (key: SortKey) => ({
    sorter: true,
    sortOrder: sorted.key === key ? sorted.order : null,
    sortDirections: ['ascend', 'descend', 'ascend'] as ('ascend' | 'descend')[],
  });
  // One column at a time, and always one way or the other.
  const onChange: TableProps<RecurringSummary>['onChange'] = (_, __, sorter) => {
    const { columnKey, order } = sorter as SorterResult<RecurringSummary>;
    setSorted({ key: columnKey as SortKey, order: order as Sorted['order'] });
  };
  // Moving a schedule up or down only makes sense in the order they're tried.
  const inOrderView =
    sorted.key === 'order' && sorted.order === 'ascend' && (showInactive || !all.some((series) => inactive(series, today)));

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Scheduled"
        extra={
          <>
            <Button icon={<SearchOutlined aria-hidden />} onClick={() => setFinding(true)}>
              Find possible schedules
            </Button>
            <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => setEditing('new')}>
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

      <Table<RecurringSummary>
        scroll={{ x: 'max-content' }}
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
            title: 'Order',
            key: 'order',
            width: 90,
            ...sortable('order'),
            render: (_, series, index) => (
              <MoveButtons
                name={series.name}
                first={index === 0}
                last={index === list.length - 1}
                disabled={isUnsaved(series.id) || !inOrderView}
                onMove={(by) => reorder.mutate(moved(list, index, by).map((item) => item.id))}
              />
            ),
          },
          {
            title: 'Scheduled transaction',
            key: 'name',
            ...sortable('name'),
            render: (_, series) => (
              <>
                <Flex gap={6} align="center" wrap>
                  <Typography.Text strong>{series.name}</Typography.Text>
                  <Tag>{FREQUENCY_LABELS[series.frequency]}</Tag>
                  {series.isSalary && <Tag color="green">Salary</Tag>}
                  {series.amount !== null && <Amount value={series.amount} />}
                  {series.categoryId && <Tag color="blue">{categoryName(series.categoryId, categories.data?.categories ?? [])}</Tag>}
                </Flex>
                <div>
                  <QueryText query={series.query} />
                </div>
              </>
            ),
          },
          {
            title: 'Last seen',
            key: 'last',
            ...sortable('last'),
            render: (_, series) =>
              series.lastDate !== null && series.lastAmount !== null ? (
                <Flex vertical>
                  <Typography.Text>{formatDate(series.lastDate)}</Typography.Text>
                  <Amount value={series.lastAmount} />
                  <Link to={searchLink(clause('schedule', series.name))} style={{ fontSize: 12 }}>
                    {series.matched} match{series.matched === 1 ? '' : 'es'}
                  </Link>
                </Flex>
              ) : (
                <Muted>Not seen yet</Muted>
              ),
          },
          {
            title: 'Next due',
            key: 'next',
            ...sortable('next'),
            render: (_, series) =>
              series.nextDue && (
                <Flex gap={6} align="center">
                  <Typography.Text>{formatDate(series.nextDue)}</Typography.Text>
                  {series.nextDue < today && <Tag color="orange">Late</Tag>}
                </Flex>
              ),
          },
          {
            key: 'actions',
            align: 'right',
            render: (_, series) => (
              <Flex gap={4} justify="flex-end">
                <Button
                  type="text"
                  icon={<EditOutlined aria-hidden />}
                  aria-label={`Edit ${series.name}`}
                  disabled={isUnsaved(series.id)}
                  onClick={() => setEditing(series)}
                />
                {!inactive(series, today) && (
                  <Popconfirm
                    title={`Cancel ${series.name}?`}
                    description="Its last payment becomes today, so nothing more is due."
                    okText="Cancel it"
                    cancelText="Keep it"
                    onConfirm={() => cancel.mutate(series.id)}
                  >
                    <Button
                      type="text"
                      icon={<StopOutlined aria-hidden />}
                      aria-label={`Cancel ${series.name}`}
                      disabled={isUnsaved(series.id)}
                    />
                  </Popconfirm>
                )}
                <DeleteButton
                  label={`Delete ${series.name}`}
                  warning={`Delete ${series.name}? Its transactions stay, no longer linked to it.`}
                  disabled={isUnsaved(series.id)}
                  onConfirm={() => remove.mutate(series.id)}
                />
              </Flex>
            ),
          },
        ]}
      />

      <Modal
        open={editing !== null}
        onCancel={closeEditor}
        title={editing === 'new' ? 'Add scheduled transaction' : 'Edit scheduled transaction'}
        width={900}
        footer={null}
        destroyOnHidden
      >
        {editing !== null && <RecurringForm series={editing === 'new' ? null : editing} onDone={closeEditor} />}
      </Modal>
      {finding && <FindSchedules onClose={() => setFinding(false)} />}
    </Flex>
  );
}
