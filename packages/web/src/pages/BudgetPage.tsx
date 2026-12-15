import { addMonths, currentMonth, formatMonth, type BudgetGroupLine, type BudgetMonth, type Category, type CategoryGroup } from '@budget/core';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Popover,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconChevronLeft, IconChevronRight, IconPlus } from '@tabler/icons-react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { MoneyInput } from '../components/MoneyInput.tsx';
import { money } from '../format.ts';
import { isUnsaved, tempId } from '../cache.ts';
import { queries, useBudget, useOptimistic } from '../queries.ts';

function ReadyToAssign({ amount }: { amount: number }) {
  const color = amount > 0 ? 'teal' : amount < 0 ? 'red' : 'gray';
  const caption =
    amount > 0 ? 'Give these pounds a job' : amount < 0 ? 'You have assigned more than you have' : 'All money assigned';
  return (
    <Card withBorder bg={`${color}.0`} padding="md" data-testid="ready-to-assign">
      <Text size="xl" fw={700} c={`${color}.8`}>
        {money(amount)}
      </Text>
      <Text size="sm" fw={500}>
        Ready to Assign
      </Text>
      <Text size="xs" c="dimmed">
        {caption}
      </Text>
    </Card>
  );
}

type CategoriesData = { groups: CategoryGroup[]; categories: Category[] };

/**
 * Shows a new amount assigned to a category straight away: the category, its
 * group, the month's totals and Ready to Assign all move by the difference.
 */
export function assignInBudget(budget: BudgetMonth, categoryId: string, amount: number): BudgetMonth {
  const old = budget.groups.flatMap((group) => group.categories).find((category) => category.id === categoryId);
  if (!old) return budget;
  const delta = amount - old.assigned;
  return {
    ...budget,
    readyToAssign: budget.readyToAssign - delta,
    assigned: budget.assigned + delta,
    available: budget.available + delta,
    groups: budget.groups.map((group) =>
      group.categories.some((category) => category.id === categoryId)
        ? {
            ...group,
            assigned: group.assigned + delta,
            available: group.available + delta,
            categories: group.categories.map((category) =>
              category.id === categoryId
                ? { ...category, assigned: amount, available: category.available + delta }
                : category,
            ),
          }
        : group,
    ),
  };
}

const emptyLine = { assigned: 0, activity: 0, available: 0 };

/** Adds a new group or category to every cached budget month, and to the category list. */
function addToBudgets(queryClient: QueryClient, change: (budget: BudgetMonth) => BudgetMonth, list: (data: CategoriesData) => CategoriesData) {
  for (const [queryKey, data] of queryClient.getQueriesData<BudgetMonth>({ queryKey: ['budget'] })) {
    if (data) queryClient.setQueryData(queryKey, change(data));
  }
  queryClient.setQueryData<CategoriesData>(['categories'], (data) => (data ? list(data) : data));
}

function NameForm({ label, onSubmit }: { label: string; onSubmit: (name: string) => void }) {
  const [opened, setOpened] = useState(false);
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(name);
    setName('');
    setOpened(false);
  };
  return (
    <Popover opened={opened} onChange={setOpened} trapFocus position="bottom-start" withArrow>
      <Popover.Target>
        <Button size="compact-xs" variant="subtle" leftSection={<IconPlus size={14} />} onClick={() => setOpened(!opened)}>
          {label}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <form onSubmit={submit}>
          <Group gap="xs" align="end">
            <TextInput label="Name" size="xs" value={name} onChange={(event) => setName(event.currentTarget.value)} required />
            <Button type="submit" size="xs">
              Add
            </Button>
          </Group>
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}

function GroupRows({ month, group }: { month: string; group: BudgetGroupLine }) {
  const assign = useOptimistic({
    mutationFn: (input: { categoryId: string; amount: number }) =>
      unwrap(
        client.budget[':month'].categories[':id'].$put({
          param: { month, id: input.categoryId },
          json: { amount: input.amount },
        }),
      ),
    // Later months carry the change forward, so every month is refreshed.
    affects: [['budget']],
    update: (queryClient, { categoryId, amount }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && assignInBudget(budget, categoryId, amount)),
  });
  const addCategory = useOptimistic({
    mutationFn: (name: string) => unwrap(client.categories.$post({ json: { groupId: group.id, name } })),
    affects: [['budget'], ['categories']],
    update: (queryClient, name) => {
      const category = { id: tempId(), groupId: group.id, name, sortOrder: Number.MAX_SAFE_INTEGER, hidden: false };
      addToBudgets(
        queryClient,
        (budget) => ({
          ...budget,
          groups: budget.groups.map((line) =>
            line.id === group.id ? { ...line, categories: [...line.categories, { ...category, ...emptyLine }] } : line,
          ),
        }),
        (data) => ({ ...data, categories: [...data.categories, category] }),
      );
    },
  });

  return (
    <>
      <Table.Tr bg="gray.0" data-testid={`group-${group.name}`}>
        <Table.Td>
          <Group gap="xs">
            <Text fw={600}>{group.name}</Text>
            {!isUnsaved(group.id) && <NameForm label="Category" onSubmit={(name) => addCategory.mutate(name)} />}
          </Group>
        </Table.Td>
        <Table.Td ta="right" fw={600}>
          {money(group.assigned)}
        </Table.Td>
        <Table.Td ta="right" fw={600}>
          {money(group.activity)}
        </Table.Td>
        <Table.Td ta="right" fw={600}>
          {money(group.available)}
        </Table.Td>
      </Table.Tr>
      {group.categories
        .filter((category) => !category.hidden)
        .map((category) => (
          <Table.Tr key={category.id} data-testid={`category-${category.name}`}>
            <Table.Td pl="xl">{category.name}</Table.Td>
            <Table.Td w={140}>
              <MoneyInput
                label={`Assigned to ${category.name}`}
                value={category.assigned}
                disabled={isUnsaved(category.id)}
                onCommit={(amount) => assign.mutate({ categoryId: category.id, amount })}
              />
            </Table.Td>
            <Table.Td ta="right">{money(category.activity)}</Table.Td>
            <Table.Td ta="right">
              <Badge
                variant="light"
                size="lg"
                color={category.available < 0 ? 'red' : category.available > 0 ? 'teal' : 'gray'}
                data-testid="available"
              >
                {money(category.available)}
              </Badge>
            </Table.Td>
          </Table.Tr>
        ))}
    </>
  );
}

export function BudgetPage() {
  const params = useParams();
  const navigate = useNavigate();
  const month = params.month ?? currentMonth();
  const budget = useBudget(month);
  const queryClient = useQueryClient();
  const addGroup = useOptimistic({
    mutationFn: (name: string) => unwrap(client.groups.$post({ json: { name } })),
    affects: [['budget'], ['categories']],
    update: (queryClient, name) => {
      const group = { id: tempId(), name, sortOrder: Number.MAX_SAFE_INTEGER };
      addToBudgets(
        queryClient,
        (data) => ({ ...data, groups: [...data.groups, { ...group, ...emptyLine, categories: [] }] }),
        (data) => ({ ...data, groups: [...data.groups, group] }),
      );
    },
  });

  // Have the months either side ready, so stepping between months is instant.
  useEffect(() => {
    for (const delta of [-1, 1]) void queryClient.prefetchQuery(queries.budget(addMonths(month, delta)));
  }, [month, queryClient]);

  const go = (delta: number) => navigate(`/budget/${addMonths(month, delta)}`);

  return (
    <Stack>
      <Group justify="space-between" align="start">
        <Group gap="xs">
          <ActionIcon variant="default" aria-label="Previous month" onClick={() => go(-1)}>
            <IconChevronLeft size={18} />
          </ActionIcon>
          <Title order={2} miw={220} ta="center">
            {formatMonth(month)}
          </Title>
          <ActionIcon variant="default" aria-label="Next month" onClick={() => go(1)}>
            <IconChevronRight size={18} />
          </ActionIcon>
        </Group>
        {budget.data && <ReadyToAssign amount={budget.data.readyToAssign} />}
      </Group>

      {budget.isPending && <Loader />}
      {budget.error && <Alert color="red">{budget.error.message}</Alert>}

      {budget.data && (
        <>
          {budget.data.overspentLastMonth > 0 && (
            <Alert color="orange">
              You overspent by {money(budget.data.overspentLastMonth)} last month. It has been taken out of Ready to Assign.
            </Alert>
          )}
          {budget.data.uncategorised > 0 && (
            <Alert color="blue">
              {budget.data.uncategorised} transaction{budget.data.uncategorised === 1 ? '' : 's'} this month{' '}
              {budget.data.uncategorised === 1 ? 'needs' : 'need'} a category.{' '}
              <Link to="/transactions?uncategorised=true">Categorise them</Link>
            </Alert>
          )}
          <Table highlightOnHover verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Category</Table.Th>
                <Table.Th ta="right">Assigned</Table.Th>
                <Table.Th ta="right">Activity</Table.Th>
                <Table.Th ta="right">Available</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {budget.data.groups.map((group) => (
                <GroupRows key={group.id} month={month} group={group} />
              ))}
            </Table.Tbody>
          </Table>
          {budget.data.groups.length === 0 && (
            <Text c="dimmed">Start by adding a category group, such as “Bills” or “Everyday spending”.</Text>
          )}
          <Group>
            <NameForm label="Category group" onSubmit={(name) => addGroup.mutate(name)} />
          </Group>
        </>
      )}
    </Stack>
  );
}
