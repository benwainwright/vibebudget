import { Flex, Button, Popconfirm, Alert, Table, Typography, Tag } from 'antd';

import { type RecurringSummary } from '@budget/core';
import { isInactive } from './sorting.ts';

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
import { useRecurringPage } from './useRecurringPage.ts';

export function RecurringPage() {
  const {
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
  } = useRecurringPage();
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
