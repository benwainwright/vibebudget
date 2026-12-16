import { type BudgetMonth, type Category, type CategoryGroup } from '@budget/core';
import { ActionIcon, Alert, Button, Card, Group, Select, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconPlus } from '@tabler/icons-react';
import type { QueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { inOrder, isUnsaved, tempId } from '../cache.ts';
import { moved } from '../conditions.ts';
import { DeleteButton } from '../components/DeleteButton.tsx';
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
const noTarget = { target: null, targetSetHere: false, scheduled: [], billsShort: 0 };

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

/** Where a deleted category's (or group's) transactions and money go: another category, or nowhere. */
function MoveToSelect({
  value,
  onChange,
  exclude,
  groups,
  categories,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
}) {
  const data = groups
    .map((group) => ({
      group: group.name,
      items: categories
        .filter((category) => category.groupId === group.id && !exclude(category) && !isUnsaved(category.id))
        .map((category) => ({ value: category.id, label: category.name })),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <Select
      label="Move its transactions and money to"
      placeholder="Nowhere: leave them uncategorised"
      size="xs"
      data={data}
      value={value}
      onChange={onChange}
      clearable
      searchable
      comboboxProps={{ withinPortal: false }}
    />
  );
}

/** Deletes a category or group, first asking where its transactions and money should go. */
function DeleteWithMove({
  label,
  warning,
  disabled,
  exclude,
  groups,
  categories,
  onConfirm,
}: {
  label: string;
  warning: string;
  disabled: boolean;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
  onConfirm: (moveTo: string | null) => void;
}) {
  const [moveTo, setMoveTo] = useState<string | null>(null);
  return (
    <DeleteButton label={label} warning={warning} disabled={disabled} onConfirm={() => onConfirm(moveTo)}>
      <MoveToSelect value={moveTo} onChange={setMoveTo} exclude={exclude} groups={groups} categories={categories} />
    </DeleteButton>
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
        <TextInput
          aria-label={`${label} name`}
          placeholder={`New ${label.toLowerCase()}`}
          size="xs"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <Button type="submit" size="xs" variant="light" leftSection={<IconPlus size={14} />}>
          Add
        </Button>
      </Group>
    </form>
  );
}

function MoveButtons({
  name,
  index,
  count,
  disabled,
  onMove,
}: {
  name: string;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (by: -1 | 1) => void;
}) {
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
    mutationFn: ({ id, moveTo }: { id: string; moveTo: string | null }) =>
      unwrap(client.groups[':id'].$delete({ param: { id }, query: moveTo ? { moveTo } : {} })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, { id }) =>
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
      const category = { id: tempId(), groupId, name, sortOrder: Number.MAX_SAFE_INTEGER, hidden: false, potId: null };
      changeCategories(queryClient, (data) => ({ ...data, categories: [...data.categories, category] }));
      changeBudgets(queryClient, (budget) => ({
        ...budget,
        groups: budget.groups.map((line) =>
          line.id === groupId ? { ...line, categories: [...line.categories, { ...category, ...emptyLine, ...noTarget }] } : line,
        ),
      }));
    },
  });
  const updateCategory = useOptimistic({
    mutationFn: ({ id, ...changes }: { id: string } & Partial<Pick<Category, 'name' | 'groupId' | 'hidden' | 'potId'>>) =>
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
    mutationFn: ({ id, moveTo }: { id: string; moveTo: string | null }) =>
      unwrap(client.categories[':id'].$delete({ param: { id }, query: moveTo ? { moveTo } : {} })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, { id }) =>
      changeCategories(queryClient, (data) => ({ ...data, categories: data.categories.filter((category) => category.id !== id) })),
  });
  const reorderCategories = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.categories.order.$put({ json: { ids } })),
    affects: AFFECTS,
    update: (queryClient, ids) =>
      changeCategories(queryClient, (data) => {
        const order = new Map(ids.map((id, index) => [id, index + 1]));
        return {
          ...data,
          categories: data.categories.map((category) => ({ ...category, sortOrder: order.get(category.id) ?? category.sortOrder })),
        };
      }),
  });

  return (
    <Stack>
      <Title order={2}>Categories</Title>
      <Text c="dimmed" size="sm">
        The order here is the order of your budget, and the order auto budget fills targets in. Set targets on the budget, month by month.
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
                <NameInput
                  key={group.name}
                  label={`Name of ${group.name}`}
                  value={group.name}
                  onSave={(name) => updateGroup.mutate({ id: group.id, name })}
                />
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
                <DeleteWithMove
                  label={`Delete ${group.name}`}
                  warning={`Delete ${group.name} and its ${own.length} categor${own.length === 1 ? 'y' : 'ies'}?`}
                  disabled={unsavedGroup}
                  exclude={(category) => category.groupId === group.id}
                  groups={groups}
                  categories={all}
                  onConfirm={(moveTo) => removeGroup.mutate({ id: group.id, moveTo })}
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
                      <Table.Td w={170}>
                        <Select
                          aria-label={`Group of ${category.name}`}
                          size="xs"
                          data={groups
                            .filter((candidate) => !isUnsaved(candidate.id))
                            .map((candidate) => ({ value: candidate.id, label: candidate.name }))}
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
                        <DeleteWithMove
                          label={`Delete ${category.name}`}
                          warning={`Delete ${category.name}? To keep its history but take it off the budget, hide it instead.`}
                          disabled={unsaved}
                          exclude={(candidate) => candidate.id === category.id}
                          groups={groups}
                          categories={all}
                          onConfirm={(moveTo) => removeCategory.mutate({ id: category.id, moveTo })}
                        />
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
            {!unsavedGroup && (
              <AddForm label={`Category in ${group.name}`} onAdd={(name) => addCategory.mutate({ groupId: group.id, name })} />
            )}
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
