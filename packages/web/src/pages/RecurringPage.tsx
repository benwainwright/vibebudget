import {
  FREQUENCIES,
  recurringSchema,
  toDecimalString,
  toIsoDate,
  type Condition,
  type Frequency,
  type IsoDate,
  type Minor,
  type RecurringSummary,
} from '@budget/core';
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPencil, IconPlus } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId, updateList, updateTransactions } from '../cache.ts';
import { CategorySelect } from '../components/CategorySelect.tsx';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { ConditionsEditor } from '../components/ConditionsEditor.tsx';
import { MatchPreview } from '../components/MatchPreview.tsx';
import { blankCondition, categoryName, describeCondition, firstProblem, FREQUENCY_LABELS, moved } from '../conditions.ts';
import { amountColor, formatDate, money, parseMoneyInput } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useAccounts, useCategories, useOptimistic, useRecurring } from '../queries.ts';

export interface RecurringInput {
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  conditions: Condition[];
  amount: Minor | null;
  anchorDate: IsoDate | null;
  isSalary: boolean;
}

export const blankSchedule = (): RecurringInput => ({
  name: '',
  frequency: 'monthly',
  categoryId: null,
  conditions: [blankCondition('text')],
  amount: null,
  anchorDate: null,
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
                nextDue: input.anchorDate,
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
      <Stack>
        <Group grow align="start">
          <TextInput label="Name" placeholder="e.g. Rent" value={name} onChange={(event) => setName(event.currentTarget.value)} />
          <Select
            label="How often"
            data={FREQUENCIES.map((value) => ({ value, label: FREQUENCY_LABELS[value] }))}
            value={frequency}
            onChange={(value) => setFrequency(value as Frequency)}
            allowDeselect={false}
          />
          <TextInput
            label={frequency === 'once' ? 'Date' : 'Date of one payment'}
            description={frequency === 'once' ? undefined : 'The rest follow on from it'}
            type="date"
            value={anchorDate}
            onChange={(event) => setAnchorDate(event.currentTarget.value)}
          />
        </Group>
        <Group align="end">
          <SegmentedControl
            aria-label="Direction"
            value={direction}
            onChange={(value) => setDirection(value as 'outflow' | 'inflow')}
            data={[
              { value: 'outflow', label: 'Payment' },
              { value: 'inflow', label: 'Income' },
            ]}
          />
          <TextInput
            label="Amount"
            placeholder="Not set"
            value={amountText}
            onChange={(event) => setAmountText(event.currentTarget.value)}
            w={130}
          />
          {direction === 'inflow' && (
            <Switch
              label="This is my salary"
              description="Pay days divide your budget into periods for auto budget"
              checked={isSalary}
              onChange={(event) => setIsSalary(event.currentTarget.checked)}
            />
          )}
        </Group>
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
        <Button type="submit">Save scheduled transaction</Button>
      </Stack>
    </form>
  );
}

export function RecurringPage() {
  const recurring = useRecurring();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<RecurringSummary | 'new' | null>(null);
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
  const list = recurring.data ?? [];
  const today = toIsoDate(new Date());

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Scheduled</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          Add scheduled transaction
        </Button>
      </Group>
      <Text c="dimmed" size="sm">
        Bills, subscriptions, wages and one-off payments you expect. Transactions that meet the conditions are linked to them, past ones
        included, and given their category if they have none. If two could match, the higher one wins. Auto budget funds the payments due
        before your next pay day.
      </Text>
      {recurring.error && <Alert color="red">{recurring.error.message}</Alert>}

      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={80}>Order</Table.Th>
            <Table.Th>Scheduled transaction</Table.Th>
            <Table.Th>Last seen</Table.Th>
            <Table.Th>Next due</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {list.map((series, index) => (
            <Table.Tr key={series.id} data-testid={`recurring-${series.name}`}>
              <Table.Td>
                <Group gap={2}>
                  <ActionIcon
                    variant="subtle"
                    aria-label={`Move ${series.name} up`}
                    disabled={index === 0 || isUnsaved(series.id)}
                    onClick={() => reorder.mutate(moved(list, index, -1).map((item) => item.id))}
                  >
                    <IconArrowUp size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    aria-label={`Move ${series.name} down`}
                    disabled={index === list.length - 1 || isUnsaved(series.id)}
                    onClick={() => reorder.mutate(moved(list, index, 1).map((item) => item.id))}
                  >
                    <IconArrowDown size={16} />
                  </ActionIcon>
                </Group>
              </Table.Td>
              <Table.Td>
                <Group gap="xs">
                  <Text size="sm" fw={500}>
                    {series.name}
                  </Text>
                  <Badge size="xs" variant="outline">
                    {FREQUENCY_LABELS[series.frequency]}
                  </Badge>
                  {series.isSalary && (
                    <Badge size="xs" color="teal">
                      Salary
                    </Badge>
                  )}
                  {series.amount !== null && (
                    <Text size="xs" c={amountColor(series.amount)}>
                      {money(series.amount)}
                    </Text>
                  )}
                  {series.categoryId && (
                    <Badge size="xs" variant="light">
                      {categoryName(series.categoryId, categories.data?.categories ?? [])}
                    </Badge>
                  )}
                </Group>
                {series.conditions.map((condition, position) => (
                  <Text key={position} size="xs" c="dimmed">
                    {describeCondition(condition, accounts.data ?? [])}
                  </Text>
                ))}
              </Table.Td>
              <Table.Td>
                {series.lastDate !== null && series.lastAmount !== null ? (
                  <Stack gap={0}>
                    <Text size="sm">{formatDate(series.lastDate)}</Text>
                    <Text size="xs" c={amountColor(series.lastAmount)}>
                      {money(series.lastAmount)}
                    </Text>
                    <Anchor component={Link} to={`/transactions?recurringId=${series.id}`} size="xs">
                      {series.matched} match{series.matched === 1 ? '' : 'es'}
                    </Anchor>
                  </Stack>
                ) : (
                  <Text size="sm" c="dimmed">
                    Not seen yet
                  </Text>
                )}
              </Table.Td>
              <Table.Td>
                {series.nextDue && (
                  <Group gap="xs">
                    <Text size="sm">{formatDate(series.nextDue)}</Text>
                    {series.nextDue < today && (
                      <Badge size="xs" color="orange">
                        Late
                      </Badge>
                    )}
                  </Group>
                )}
              </Table.Td>
              <Table.Td>
                <Group gap={4} justify="end" wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={`Edit ${series.name}`}
                    disabled={isUnsaved(series.id)}
                    onClick={() => setEditing(series)}
                  >
                    <IconPencil size={16} />
                  </ActionIcon>
                  <DeleteButton
                    label={`Delete ${series.name}`}
                    warning={`Delete ${series.name}? Its transactions stay, no longer linked to it.`}
                    disabled={isUnsaved(series.id)}
                    onConfirm={() => remove.mutate(series.id)}
                  />
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {recurring.data?.length === 0 && <Text c="dimmed">No scheduled transactions yet.</Text>}

      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add scheduled transaction' : 'Edit scheduled transaction'}
        size="xl"
        closeButtonProps={{ 'aria-label': 'Close' }}
      >
        {editing !== null && <RecurringForm series={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </Stack>
  );
}
