import { toDecimalString, type BudgetMonth, type Category, type CategoryGroup, type Minor } from '@budget/core';
import { ActionIcon, Alert, Button, Card, Group, Popover, Select, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import type { QueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId } from '../cache.ts';
import { moved } from '../conditions.ts';
import { parseMoneyInput } from '../format.ts';
import { PotSelect, PotsPanel, potProblem, type PotStatus } from '../components/PotsPanel.tsx';
import { useCategories, useOptimistic, usePots } from '../queries.ts';

export interface CategoriesData {
  groups: CategoryGroup[];
  categories: Category[];
}

/** Category changes show in the category list at once; the budget, which totals them, is refetched. */
const AFFECTS = [['categories'], ['budget']];

function changeCategories(queryClient: QueryClient, change: (data: CategoriesData) => CategoriesData) {
  queryClient.setQueryData<CategoriesData>(['categories'], (data) => change(data as CategoriesData));
}

/** Shows a new group or category in cached budget months before the server answers. */
export function changeBudgets(queryClient: QueryClient, change: (budget: BudgetMonth) => BudgetMonth) {
  for (const [queryKey, data] of queryClient.getQueriesData<BudgetMonth>({ queryKey: ['budget'] })) {
    if (data) queryClient.setQueryData(queryKey, change(data));
  }
}

const emptyLine = { assigned: 0, activity: 0, available: 0 };

/** A name that saves when you press Enter or leave the field. An empty name puts the old one back. */
function NameInput({ label, value, onSave }: { label: string; value: string; onSave: (name: string) => void }) {
  const [text, setText] = useState(value);
  const commit = () => {
    const name = text.trim();
    if (name === '' || name === value) {
      setText(value);
      return;
    }
    onSave(name);
  };
  return (
    <TextInput
      aria-label={label}
      value={text}
      size="xs"
      variant="unstyled"
      fw={500}
      onChange={(event) => setText(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

/** A target amount that saves when you leave the field. Empty means no target. */
function TargetInput({ label, value, onSave }: { label: string; value: Minor | null; onSave: (target: Minor | null) => void }) {
  const [text, setText] = useState(value === null ? '' : toDecimalString(value));
  const commit = () => {
    const empty = text.trim() === '';
    const parsed = parseMoneyInput(text);
    if (!empty && parsed === null) {
      setText(value === null ? '' : toDecimalString(value));
      return;
    }
    const target = empty ? null : Math.abs(parsed as Minor);
    setText(target === null ? '' : toDecimalString(target));
    if (target !== value) onSave(target);
  };
  return (
    <TextInput
      aria-label={label}
      placeholder="No target"
      value={text}
      size="xs"
      w={110}
      inputMode="decimal"
      onChange={(event) => setText(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

/** A delete button that asks first, in place, without a browser dialog. */
function DeleteButton({ label, warning, onConfirm, disabled }: { label: string; warning: string; onConfirm: () => void; disabled?: boolean }) {
  const [opened, setOpened] = useState(false);
  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" withArrow>
      <Popover.Target>
        <ActionIcon variant="subtle" color="gray" aria-label={label} disabled={disabled} onClick={() => setOpened(true)}>
          <IconTrash size={16} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs" maw={260}>
          <Text size="sm">{warning}</Text>
          <Group gap="xs" justify="end">
            <Button size="xs" variant="default" onClick={() => setOpened(false)}>
              Keep
            </Button>
            <Button
              size="xs"
              color="red"
              onClick={() => {
                setOpened(false);
                onConfirm();
              }}
            >
              Delete
            </Button>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

function AddForm({ label, onAdd }: { label: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') return;
    onAdd(name.trim());
    setName('');
  };
  return (
    <form onSubmit={submit} aria-label={label}>
      <Group gap="xs">
        <TextInput aria-label={`${label} name`} placeholder={`New ${label.toLowerCase()}`} size="xs" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <Button type="submit" size="xs" variant="light" leftSection={<IconPlus size={14} />}>
          Add
        </Button>
      </Group>
    </form>
  );
}

function MoveButtons({ name, index, count, disabled, onMove }: { name: string; index: number; count: number; disabled: boolean; onMove: (by: -1 | 1) => void }) {
  return (
    <Group gap={2} wrap="nowrap">
      <ActionIcon variant="subtle" aria-label={`Move ${name} up`} disabled={disabled || index === 0} onClick={() => onMove(-1)}>
        <IconArrowUp size={16} />
      </ActionIcon>
      <ActionIcon variant="subtle" aria-label={`Move ${name} down`} disabled={disabled || index === count - 1} onClick={() => onMove(1)}>
        <IconArrowDown size={16} />
      </ActionIcon>
    </Group>
  );
}

export function CategoriesPage() {
  const categories = useCategories();
  const groups = [...(categories.data?.groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const all = [...(categories.data?.categories ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const potStatus = usePots().data;
  // Pots can be chosen once there is an account that has them.
  const pots = potStatus?.settings.accountId ? potStatus.pots : null;
  const potName = (id: string | null) => pots?.find((pot) => pot.id === id)?.name;
  // Shown in every pot picker, so an empty list doesn't look like a bug. The pots box says why.
  const problem = pots ? potProblem(potStatus as PotStatus) : null;

  const addGroup = useOptimistic({
    mutationFn: (name: string) => unwrap(client.groups.$post({ json: { name } })),
    affects: AFFECTS,
    update: (queryClient, name) => {
      const group = { id: tempId(), name, sortOrder: Number.MAX_SAFE_INTEGER, potId: null };
      changeCategories(queryClient, (data) => ({ ...data, groups: [...data.groups, group] }));
      changeBudgets(queryClient, (budget) => ({ ...budget, groups: [...budget.groups, { ...group, ...emptyLine, categories: [] }] }));
    },
  });
  const updateGroup = useOptimistic({
    mutationFn: ({ id, ...changes }: { id: string; name?: string; potId?: string | null }) =>
      unwrap(client.groups[':id'].$patch({ param: { id }, json: changes })),
    affects: [...AFFECTS, ['pots']],
    update: (queryClient, { id, ...changes }) =>
      changeCategories(queryClient, (data) => ({
        ...data,
        groups: data.groups.map((group) => (group.id === id ? { ...group, ...changes } : group)),
      })),
  });
  const removeGroup = useOptimistic({
    mutationFn: (id: string) => unwrap(client.groups[':id'].$delete({ param: { id } })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, id) =>
      changeCategories(queryClient, (data) => ({
        groups: data.groups.filter((group) => group.id !== id),
        categories: data.categories.filter((category) => category.groupId !== id),
      })),
  });
  const reorderGroups = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.groups.order.$put({ json: { ids } })),
    affects: AFFECTS,
    update: (queryClient, ids) =>
      changeCategories(queryClient, (data) => ({
        ...data,
        groups: inOrder(data.groups, ids).map((group, index) => ({ ...group, sortOrder: index + 1 })),
      })),
  });
  const addCategory = useOptimistic({
    mutationFn: (input: { groupId: string; name: string }) => unwrap(client.categories.$post({ json: input })),
    affects: AFFECTS,
    update: (queryClient, { groupId, name }) => {
      const category = { id: tempId(), groupId, name, sortOrder: Number.MAX_SAFE_INTEGER, hidden: false, target: null, potId: null };
      changeCategories(queryClient, (data) => ({ ...data, categories: [...data.categories, category] }));
      changeBudgets(queryClient, (budget) => ({
        ...budget,
        groups: budget.groups.map((line) =>
          line.id === groupId ? { ...line, categories: [...line.categories, { ...category, ...emptyLine }] } : line,
        ),
      }));
    },
  });
  const updateCategory = useOptimistic({
    mutationFn: ({ id, ...changes }: { id: string } & Partial<Pick<Category, 'name' | 'groupId' | 'hidden' | 'target' | 'potId'>>) =>
      unwrap(client.categories[':id'].$patch({ param: { id }, json: changes })),
    affects: [...AFFECTS, ['pots']],
    update: (queryClient, { id, ...changes }) =>
      changeCategories(queryClient, (data) => ({
        ...data,
        categories: data.categories.map((category) =>
          category.id === id
            ? // Moved to another group: it goes to the end of that group.
              { ...category, ...changes, ...(changes.groupId ? { sortOrder: Number.MAX_SAFE_INTEGER } : {}) }
            : category,
        ),
      })),
  });
  const removeCategory = useOptimistic({
    mutationFn: (id: string) => unwrap(client.categories[':id'].$delete({ param: { id } })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, id) =>
      changeCategories(queryClient, (data) => ({ ...data, categories: data.categories.filter((category) => category.id !== id) })),
  });
  const reorderCategories = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.categories.order.$put({ json: { ids } })),
    affects: AFFECTS,
    update: (queryClient, ids) =>
      changeCategories(queryClient, (data) => {
        const order = new Map(ids.map((id, index) => [id, index + 1]));
        return { ...data, categories: data.categories.map((category) => ({ ...category, sortOrder: order.get(category.id) ?? category.sortOrder })) };
      }),
  });

  return (
    <Stack>
      <Title order={2}>Categories</Title>
      <Text c="dimmed" size="sm">
        The order here is the order of your budget, and the order auto budget fills targets in. A target is the amount you
        want available in a category each month.
      </Text>
      {categories.error && <Alert color="red">{categories.error.message}</Alert>}

      {groups.map((group, groupIndex) => {
        const own = all.filter((category) => category.groupId === group.id);
        const unsavedGroup = isUnsaved(group.id);
        return (
          <Card key={group.id} withBorder data-testid={`group-${group.name}`}>
            <Group justify="space-between" mb="xs" wrap="nowrap">
              <Group gap="xs" wrap="nowrap">
                <MoveButtons
                  name={group.name}
                  index={groupIndex}
                  count={groups.length}
                  disabled={unsavedGroup}
                  onMove={(by) => reorderGroups.mutate(moved(groups, groupIndex, by).map((item) => item.id))}
                />
                <NameInput key={group.name} label={`Name of ${group.name}`} value={group.name} onSave={(name) => updateGroup.mutate({ id: group.id, name })} />
              </Group>
              <Group gap="xs" wrap="nowrap">
                {pots && !unsavedGroup && (
                  <PotSelect
                    label={`Pot for ${group.name}`}
                    placeholder="No pot"
                    value={group.potId}
                    pots={pots}
                    problem={problem}
                    onChange={(potId) => updateGroup.mutate({ id: group.id, potId })}
                  />
                )}
                <DeleteButton
                  label={`Delete ${group.name}`}
                  warning={`Delete ${group.name} and its ${own.length} categor${own.length === 1 ? 'y' : 'ies'}? Their transactions become uncategorised.`}
                  disabled={unsavedGroup}
                  onConfirm={() => removeGroup.mutate(group.id)}
                />
              </Group>
            </Group>
            <Table verticalSpacing={4}>
              <Table.Tbody>
                {own.map((category, index) => {
                  const unsaved = isUnsaved(category.id);
                  return (
                    <Table.Tr key={category.id} data-testid={`category-${category.name}`}>
                      <Table.Td w={70}>
                        <MoveButtons
                          name={category.name}
                          index={index}
                          count={own.length}
                          disabled={unsaved}
                          onMove={(by) => {
                            const order = moved(own, index, by).map((item) => item.id);
                            reorderCategories.mutate(order);
                          }}
                        />
                      </Table.Td>
                      <Table.Td>
                        <NameInput
                          key={category.name}
                          label={`Name of ${category.name}`}
                          value={category.name}
                          onSave={(name) => updateCategory.mutate({ id: category.id, name })}
                        />
                      </Table.Td>
                      <Table.Td w={120}>
                        <TargetInput
                          key={String(category.target)}
                          label={`Target for ${category.name}`}
                          value={category.target}
                          onSave={(target) => updateCategory.mutate({ id: category.id, target })}
                        />
                      </Table.Td>
                      <Table.Td w={170}>
                        <Select
                          aria-label={`Group of ${category.name}`}
                          size="xs"
                          data={groups.filter((candidate) => !isUnsaved(candidate.id)).map((candidate) => ({ value: candidate.id, label: candidate.name }))}
                          value={category.groupId}
                          onChange={(groupId) => updateCategory.mutate({ id: category.id, groupId: groupId as string })}
                          allowDeselect={false}
                          disabled={unsaved}
                        />
                      </Table.Td>
                      {pots && (
                        <Table.Td w={170}>
                          <PotSelect
                            label={`Pot for ${category.name}`}
                            placeholder={potName(group.potId) ? `${potName(group.potId)} (group’s pot)` : 'No pot'}
                            value={category.potId}
                            pots={pots}
                            problem={problem}
                            onChange={(potId) => updateCategory.mutate({ id: category.id, potId })}
                          />
                        </Table.Td>
                      )}
                      <Table.Td w={90}>
                        <Switch
                          size="xs"
                          label="Hide"
                          aria-label={`Hide ${category.name}`}
                          checked={category.hidden}
                          disabled={unsaved}
                          onChange={(event) => updateCategory.mutate({ id: category.id, hidden: event.currentTarget.checked })}
                        />
                      </Table.Td>
                      <Table.Td w={40}>
                        <DeleteButton
                          label={`Delete ${category.name}`}
                          warning={`Delete ${category.name}? Its transactions become uncategorised and its rules are removed.`}
                          disabled={unsaved}
                          onConfirm={() => removeCategory.mutate(category.id)}
                        />
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
            {!unsavedGroup && <AddForm label={`Category in ${group.name}`} onAdd={(name) => addCategory.mutate({ groupId: group.id, name })} />}
          </Card>
        );
      })}
      {categories.data?.groups.length === 0 && (
        <Text c="dimmed">Start by adding a category group, such as “Bills” or “Everyday spending”.</Text>
      )}
      <Card withBorder>
        <AddForm label="Category group" onAdd={(name) => addGroup.mutate(name)} />
      </Card>
      <PotsPanel />
    </Stack>
  );
}

