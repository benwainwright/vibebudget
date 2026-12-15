import { addMonths, billsShort, currentMonth, formatMonth, type BudgetGroupLine, type BudgetMonth } from '@budget/core';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { IconChevronLeft, IconChevronRight, IconWand } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { MoneyInput } from '../components/MoneyInput.tsx';
import { BillsShort, ScheduledPayments } from '../components/ScheduledPayments.tsx';
import { TargetEditor } from '../components/TargetEditor.tsx';
import { money } from '../format.ts';
import { isUnsaved } from '../cache.ts';
import { queries, useAutoBudget, useBudget, useOptimistic } from '../queries.ts';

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
                ? {
                    ...category,
                    assigned: amount,
                    available: category.available + delta,
                    billsShort: billsShort(category.scheduled, category.available + delta),
                  }
                : category,
            ),
          }
        : group,
    ),
  };
}

/** Shows a category's new target for the month straight away. */
export function targetInBudget(budget: BudgetMonth, categoryId: string, target: number | null): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) =>
        category.id === categoryId ? { ...category, target, targetSetHere: true } : category,
      ),
    })),
  };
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
  const setTarget = useOptimistic({
    mutationFn: (input: { categoryId: string; amount: number | null }) =>
      unwrap(
        client.budget[':month'].categories[':id'].target.$put({
          param: { month, id: input.categoryId },
          json: { amount: input.amount },
        }),
      ),
    // A target carries on into later months, so every month is refreshed.
    affects: [['budget']],
    update: (queryClient, { categoryId, amount }) =>
      queryClient.setQueryData<BudgetMonth>(['budget', month], (budget) => budget && targetInBudget(budget, categoryId, amount)),
  });
  return (
    <>
      <Table.Tr bg="gray.0" data-testid={`group-${group.name}`}>
        <Table.Td>
          <Text fw={600}>{group.name}</Text>
        </Table.Td>
        <Table.Td ta="right" fw={600}>
          {money(group.assigned)}
        </Table.Td>
        <Table.Td ta="right" fw={600} visibleFrom="sm">
          {money(group.activity)}
        </Table.Td>
        <Table.Td ta="right" fw={600} style={{ whiteSpace: 'nowrap' }}>
          {money(group.available)}
        </Table.Td>
      </Table.Tr>
      {group.categories
        .filter((category) => !category.hidden)
        .map((category) => (
          <Table.Tr key={category.id} data-testid={`category-${category.name}`}>
            <Table.Td pl="xl">
              <Text size="sm">{category.name}</Text>
              <TargetEditor
                key={`${category.target}`}
                name={category.name}
                month={month}
                target={category.target}
                setHere={category.targetSetHere}
                met={category.target !== null && category.available >= category.target}
                disabled={isUnsaved(category.id)}
                onSave={(amount) => setTarget.mutate({ categoryId: category.id, amount })}
              />
              <ScheduledPayments name={category.name} payments={category.scheduled} />
            </Table.Td>
            <Table.Td w={140}>
              <MoneyInput
                label={`Assigned to ${category.name}`}
                value={category.assigned}
                disabled={isUnsaved(category.id)}
                onCommit={(amount) => assign.mutate({ categoryId: category.id, amount })}
              />
            </Table.Td>
            <Table.Td ta="right" visibleFrom="sm">{money(category.activity)}</Table.Td>
            <Table.Td ta="right">
              <Stack gap={4} align="end">
                <Badge
                  variant="light"
                  size="lg"
                  color={category.available < 0 ? 'red' : category.available > 0 ? 'teal' : 'gray'}
                  data-testid="available"
                >
                  {money(category.available)}
                </Badge>
                <BillsShort name={category.name} short={category.billsShort} />
              </Stack>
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
  // Have the months either side ready, so stepping between months is instant.
  useEffect(() => {
    for (const delta of [-1, 1]) void queryClient.prefetchQuery(queries.budget(addMonths(month, delta)));
  }, [month, queryClient]);

  const go = (delta: number) => navigate(`/budget/${addMonths(month, delta)}`);
  const auto = useAutoBudget();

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
        <Group align="center">
          <Button
            variant="light"
            leftSection={<IconWand size={16} />}
            loading={auto.isPending}
            onClick={() => auto.mutate()}
            title="Funds scheduled payments, then targets, one pay period at a time until the money runs out"
          >
            Auto budget
          </Button>
          {budget.data && <ReadyToAssign amount={budget.data.readyToAssign} />}
        </Group>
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
                <Table.Th ta="right" visibleFrom="sm">Activity</Table.Th>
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
            <Text c="dimmed">
              Start by <Link to="/categories">adding some categories</Link>, such as “Rent” and “Groceries”.
            </Text>
          )}
          <Group>
            <Button component={Link} to="/categories" variant="subtle" size="compact-sm">
              Edit categories
            </Button>
          </Group>
        </>
      )}
    </Stack>
  );
}
