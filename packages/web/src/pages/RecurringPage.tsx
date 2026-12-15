import { FREQUENCIES, recurringSchema, toIsoDate, type Condition, type Frequency, type RecurringSummary } from '@budget/core';
import { ActionIcon, Alert, Anchor, Badge, Button, Group, Modal, Select, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId, updateList, updateTransactions } from '../cache.ts';
import { CategorySelect } from '../components/CategorySelect.tsx';
import { ConditionsEditor } from '../components/ConditionsEditor.tsx';
import { MatchPreview } from '../components/MatchPreview.tsx';
import { blankCondition, categoryName, describeCondition, firstProblem, FREQUENCY_LABELS, moved } from '../conditions.ts';
import { amountColor, formatDate, money } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useAccounts, useCategories, useOptimistic, useRecurring } from '../queries.ts';

interface RecurringInput {
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  conditions: Condition[];
}

function RecurringForm({ series, onDone }: { series: RecurringSummary | null; onDone: () => void }) {
  const accounts = useAccounts();
  const categories = useCategories();
  const [name, setName] = useState(series?.name ?? '');
  const [frequency, setFrequency] = useState<Frequency>(series?.frequency ?? 'monthly');
  const [categoryId, setCategoryId] = useState<string | null>(series?.categoryId ?? null);
  const [conditions, setConditions] = useState<Condition[]>(series?.conditions ?? [blankCondition('text')]);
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
              { id: tempId(), sortOrder: Number.MAX_SAFE_INTEGER, matched: 0, lastDate: null, lastAmount: null, nextDue: null, ...input },
            ],
      ),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = { name, frequency, categoryId, conditions };
    const problem = firstProblem(recurringSchema.safeParse(input));
    if (problem) {
      notifyError(new Error(problem));
      return;
    }
    save.mutate(input);
    onDone();
  };

  return (
    <form onSubmit={submit} aria-label="Recurring transaction">
      <Stack>
        <Group grow>
          <TextInput label="Name" placeholder="e.g. Rent" value={name} onChange={(event) => setName(event.currentTarget.value)} />
          <Select
            label="How often"
            data={FREQUENCIES.map((value) => ({ value, label: FREQUENCY_LABELS[value] }))}
            value={frequency}
            onChange={(value) => setFrequency(value as Frequency)}
            allowDeselect={false}
          />
        </Group>
        <ConditionsEditor value={conditions} accounts={accounts.data ?? []} onChange={setConditions} />
        <MatchPreview conditions={conditions} />
        <CategorySelect
          label="Category for matches (optional)"
          hideLabel={false}
          value={categoryId}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          onChange={setCategoryId}
        />
        <Button type="submit">
          Save recurring transaction
        </Button>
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
    affects: [['recurring'], ['transactions']],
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
        <Title order={2}>Recurring</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          Add recurring transaction
        </Button>
      </Group>
      <Text c="dimmed" size="sm">
        Bills, subscriptions and wages you expect to see again. Transactions that meet the conditions are linked to them,
        past ones included, and given their category if they have none. If two could match, the higher one wins.
      </Text>
      {recurring.error && <Alert color="red">{recurring.error.message}</Alert>}

      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={80}>Order</Table.Th>
            <Table.Th>Recurring transaction</Table.Th>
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
                  <ActionIcon variant="subtle" color="gray" aria-label={`Edit ${series.name}`}
                    disabled={isUnsaved(series.id)} onClick={() => setEditing(series)}>
                    <IconPencil size={16} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={`Delete ${series.name}`}
                    disabled={isUnsaved(series.id)}
                    onClick={() => remove.mutate(series.id)}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {recurring.data?.length === 0 && <Text c="dimmed">No recurring transactions yet.</Text>}

      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add recurring transaction' : 'Edit recurring transaction'}
        size="xl"
        closeButtonProps={{ 'aria-label': 'Close' }}
      >
        {editing !== null && <RecurringForm series={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </Stack>
  );
}
