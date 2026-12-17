import {
  addPeriod,
  FREQUENCIES,
  recurringSchema,
  toDecimalString,
  toIsoDate,
  type Condition,
  type Frequency,
  type IsoDate,
  type Minor,
  type RecurringSummary,
  type ScheduleSuggestion,
  INCOME_CATEGORY_ID,
} from '@budget/core';
import { EditOutlined, PlusOutlined, SearchOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Modal, Popconfirm, Segmented, Spin, Table, Tag, Typography, type TableProps } from 'antd';
import type { SorterResult } from 'antd/es/table/interface';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId, updateList, updateTransactions } from '../cache.ts';
import { CategorySelect } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { ConditionsEditor } from '../components/ConditionsEditor.tsx';
import { MatchPreview } from '../components/MatchPreview.tsx';
import { blankCondition, categoryName, describeConditions, firstProblem, FREQUENCY_LABELS, moved } from '../conditions.ts';
import { formatDate, parseMoneyInput } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useAccounts, useCategories, useOptimistic, useRecurring, useScheduleSuggestions } from '../queries.ts';
import { Amount, Muted, MoveButtons, PageHeader, rowTestId, SelectField, SwitchField, TextField } from '../ui.tsx';

export interface RecurringInput {
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  conditions: Condition[];
  amount: Minor | null;
  anchorDate: IsoDate | null;
  /** When the payment after the first is due, if not one period on. */
  nextDate: IsoDate | null;
  /** Transactions before this date aren't matched. */
  matchFrom: IsoDate | null;
  /** The last payment, for a series that stops. */
  endDate: IsoDate | null;
  isSalary: boolean;
}

export const blankSchedule = (): RecurringInput => ({
  name: '',
  frequency: 'monthly',
  categoryId: null,
  conditions: [blankCondition('text')],
  amount: null,
  anchorDate: null,
  nextDate: null,
  matchFrom: null,
  endDate: null,
  isSalary: false,
});

/** Adds or edits a scheduled transaction. `initial` fills in a new one, e.g. from a transaction. */
export function RecurringForm({
  series,
  initial,
  onDone,
}: {
  series: RecurringSummary | null;
  initial?: RecurringInput;
  onDone: () => void;
}) {
  const accounts = useAccounts();
  const categories = useCategories();
  const start = series ?? initial ?? blankSchedule();
  const [name, setName] = useState(start.name);
  const [frequency, setFrequency] = useState<Frequency>(start.frequency);
  const [categoryId, setCategoryId] = useState<string | null>(start.categoryId);
  const [conditions, setConditions] = useState<Condition[]>(start.conditions);
  const [anchorDate, setAnchorDate] = useState(start.anchorDate ?? '');
  // Until you change it, the next payment is one period after the first.
  const [nextText, setNextText] = useState<string | null>(start.nextDate);
  const [matchFrom, setMatchFrom] = useState(start.matchFrom ?? '');
  const [endDate, setEndDate] = useState(start.endDate ?? '');
  const followsOn = frequency !== 'once' && anchorDate ? addPeriod(anchorDate, frequency) : '';
  const nextShown = frequency === 'once' ? '' : (nextText ?? followsOn);
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(start.amount !== null && start.amount > 0 ? 'inflow' : 'outflow');
  const [amountText, setAmountText] = useState(start.amount === null ? '' : toDecimalString(Math.abs(start.amount)));
  const [isSalary, setIsSalary] = useState(start.isSalary);
  const save = useOptimistic({
    mutationFn: (input: RecurringInput) =>
      series
        ? unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: input }))
        : unwrap(client.recurring.$post({ json: input })),
    // Saving relinks transactions, which can change their categories.
    affects: [['recurring'], ['transactions'], ['budget']],
    update: (queryClient, input) =>
      updateList<RecurringSummary>(queryClient, ['recurring'], (list) =>
        series
          ? list.map((existing) => (existing.id === series.id ? { ...existing, ...input } : existing))
          : [
              ...list,
              {
                id: tempId(),
                sortOrder: Number.MAX_SAFE_INTEGER,
                matched: 0,
                lastDate: null,
                lastAmount: null,
                nextDue: input.nextDate ?? input.anchorDate,
                ...input,
              },
            ],
      ),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = amountText.trim() === '' ? null : parseMoneyInput(amountText);
    if (parsed === null && amountText.trim() !== '') {
      notifyError(new Error('Enter the amount as a number, like 12.50'));
      return;
    }
    const size = parsed === null ? null : Math.abs(parsed);
    const amount = size === null ? null : direction === 'outflow' ? -size : size;
    const input = {
      name,
      frequency,
      categoryId,
      conditions,
      amount,
      anchorDate: anchorDate || null,
      nextDate: nextShown && nextShown !== followsOn ? nextShown : null,
      matchFrom: matchFrom || null,
      endDate: frequency === 'once' ? null : endDate || null,
      isSalary: direction === 'inflow' && isSalary,
    };
    const problem = firstProblem(recurringSchema.safeParse(input));
    if (problem) {
      notifyError(new Error(problem));
      return;
    }
    save.mutate(input);
    onDone();
  };

  return (
    <form onSubmit={submit} aria-label="Scheduled transaction">
      <Flex vertical gap={16}>
        <Flex gap={12} align="flex-start" wrap>
          <TextField label="Name" placeholder="e.g. Rent" value={name} onChange={setName} style={{ flex: 1, minWidth: 160 }} />
          <SelectField
            label="How often"
            options={FREQUENCIES.map((value) => ({ value, label: FREQUENCY_LABELS[value] }))}
            value={frequency}
            onChange={(value) => setFrequency(value as Frequency)}
            style={{ flex: 1, minWidth: 160 }}
          />
          <TextField
            label={frequency === 'once' ? 'Date' : 'Date of one payment'}
            description={frequency === 'once' ? undefined : 'Such as the last one'}
            type="date"
            value={anchorDate}
            onChange={setAnchorDate}
            style={{ flex: 1, minWidth: 160 }}
          />
          {frequency !== 'once' && (
            <TextField
              label="Next payment"
              description="The rest follow on from it. Change it if that payment was late"
              type="date"
              value={nextShown}
              onChange={setNextText}
              style={{ flex: 1, minWidth: 160 }}
            />
          )}
        </Flex>
        <Flex gap={12} align="flex-start" wrap>
          <TextField
            label="Match transactions from"
            description="Leave blank to match past transactions too"
            type="date"
            value={matchFrom}
            onChange={setMatchFrom}
            width={220}
          />
          {frequency !== 'once' && (
            <TextField
              label="Last payment"
              description="Leave blank if it carries on"
              type="date"
              value={endDate}
              onChange={setEndDate}
              width={220}
            />
          )}
        </Flex>
        <Flex gap={12} align="flex-end" wrap>
          <Segmented
            aria-label="Direction"
            value={direction}
            onChange={(value) => setDirection(value as 'outflow' | 'inflow')}
            options={[
              { value: 'outflow', label: 'Payment' },
              { value: 'inflow', label: 'Income' },
            ]}
          />
          <TextField label="Amount" placeholder="Not set" value={amountText} onChange={setAmountText} width={130} />
          {direction === 'inflow' && (
            <SwitchField
              label="This is my salary"
              description="Pay days divide your budget into periods for auto budget"
              checked={isSalary}
              onChange={setIsSalary}
            />
          )}
        </Flex>
        <ConditionsEditor value={conditions} accounts={accounts.data ?? []} onChange={setConditions} />
        <MatchPreview conditions={conditions} />
        <CategorySelect
          label="Category (optional)"
          hideLabel={false}
          value={categoryId}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          onChange={setCategoryId}
        />
        <Button type="primary" htmlType="submit">
          Save scheduled transaction
        </Button>
      </Flex>
    </form>
  );
}

/** A schedule to start from a suggestion; its next date follows on from the last payment. */
export const scheduleFromSuggestion = (suggestion: ScheduleSuggestion): RecurringInput => ({
  name: suggestion.name,
  frequency: suggestion.frequency,
  categoryId: suggestion.categoryId,
  conditions: suggestion.conditions,
  amount: suggestion.amount,
  anchorDate: suggestion.lastDate,
  nextDate: null,
  matchFrom: null,
  endDate: null,
  isSalary: suggestion.amount > 0 && suggestion.categoryId === INCOME_CATEGORY_ID,
});

/** Payments that look like they repeat, each with a way to schedule it or stop suggesting it. */
export function ScheduleSuggestions({ suggestions }: { suggestions: ScheduleSuggestion[] }) {
  const [creating, setCreating] = useState<ScheduleSuggestion | null>(null);
  const dismiss = useOptimistic({
    mutationFn: (key: string) => unwrap(client.recurring.suggestions.dismiss.$post({ json: { key } })),
    affects: [['recurring', 'suggestions']],
    update: (queryClient, key) =>
      updateList<ScheduleSuggestion>(queryClient, ['recurring', 'suggestions'], (list) => list.filter((item) => item.key !== key)),
  });
  return (
    <>
      <Flex vertical gap={12}>
        {suggestions.map((suggestion) => (
          <Flex key={suggestion.key} justify="space-between" align="center" gap={8} wrap data-testid={`suggestion-${suggestion.name}`}>
            <Flex vertical gap={2}>
              <Flex gap={6} align="center" wrap>
                <Typography.Text strong>{suggestion.name}</Typography.Text>
                <Tag>{FREQUENCY_LABELS[suggestion.frequency]}</Tag>
                <Amount value={suggestion.amount} />
                {!suggestion.fixedAmount && <Muted small>(varies)</Muted>}
              </Flex>
              <Muted small>
                {suggestion.count} payments since {formatDate(suggestion.firstDate)}, last on {formatDate(suggestion.lastDate)}. Next
                expected {formatDate(suggestion.nextDate)}.
              </Muted>
            </Flex>
            <Flex gap={4}>
              <Button size="small" type="primary" onClick={() => setCreating(suggestion)}>
                Schedule it
              </Button>
              <Button size="small" aria-label={`Dismiss ${suggestion.name}`} onClick={() => dismiss.mutate(suggestion.key)}>
                Not a schedule
              </Button>
            </Flex>
          </Flex>
        ))}
      </Flex>
      <Modal
        open={creating !== null}
        onCancel={() => setCreating(null)}
        title="Add scheduled transaction"
        width={900}
        footer={null}
        destroyOnHidden
      >
        {creating && <RecurringForm series={null} initial={scheduleFromSuggestion(creating)} onDone={() => setCreating(null)} />}
      </Modal>
    </>
  );
}

/** Looks through every transaction for payments that repeat without a schedule. */
function FindSchedules({ onClose }: { onClose: () => void }) {
  const suggestions = useScheduleSuggestions();
  return (
    <Modal open onCancel={onClose} title="Possible scheduled transactions" width={800} footer={null}>
      <Flex vertical gap={12}>
        <Muted>
          Payments to the same payee, for about the same amount, at a regular gap of a week to a year, at least three times, that haven’t
          stopped and have no schedule yet.
        </Muted>
        {suggestions.error && <Alert type="error" title={suggestions.error.message} />}
        {suggestions.isPending ? (
          <Spin />
        ) : suggestions.data?.length === 0 ? (
          <Muted>Nothing new found. Every repeating payment has a schedule.</Muted>
        ) : (
          suggestions.data && <ScheduleSuggestions suggestions={suggestions.data} />
        )}
      </Flex>
    </Modal>
  );
}

/**
 * Nothing more is due: it has ended, or a one-off has been paid. One with no
 * date that hasn't been seen yet is still waiting for its first payment.
 */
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
  const accounts = useAccounts();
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
        Bills, subscriptions, wages and one-off payments you expect. Transactions that meet the conditions are linked to them, past ones
        included, and given their category if they have none. If two could match, the higher one wins. Auto budget funds the payments due
        before your next pay day.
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
                {describeConditions(series.conditions, accounts.data ?? []).map((line, position) => (
                  <div key={position}>
                    <Muted small>{line}</Muted>
                  </div>
                ))}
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
                  <Link to={`/transactions?recurringId=${series.id}`} style={{ fontSize: 12 }}>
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
