import { addMonths, currentMonth, formatMonth, type BudgetGroupLine } from '@budget/core';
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
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { MoneyInput } from '../components/MoneyInput.tsx';
import { money } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useAction, useBudget } from '../queries.ts';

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

function NameForm({ label, onSubmit }: { label: string; onSubmit: (name: string) => Promise<unknown> }) {
  const [opened, setOpened] = useState(false);
  const [name, setName] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await onSubmit(name);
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
  const assign = useAction((input: { categoryId: string; amount: number }) =>
    unwrap(
      client.budget[':month'].categories[':id'].$put({
        param: { month, id: input.categoryId },
        json: { amount: input.amount },
      }),
    ),
  );
  const addCategory = useAction((name: string) =>
    unwrap(client.categories.$post({ json: { groupId: group.id, name } })),
  );

  return (
    <>
      <Table.Tr bg="gray.0" data-testid={`group-${group.name}`}>
        <Table.Td>
          <Group gap="xs">
            <Text fw={600}>{group.name}</Text>
            <NameForm label="Category" onSubmit={(name) => addCategory.mutateAsync(name).catch(notifyError)} />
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
                onCommit={(amount) => assign.mutate({ categoryId: category.id, amount }, { onError: notifyError })}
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
  const addGroup = useAction((name: string) => unwrap(client.groups.$post({ json: { name } })));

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
            <NameForm label="Category group" onSubmit={(name) => addGroup.mutateAsync(name).catch(notifyError)} />
          </Group>
        </>
      )}
    </Stack>
  );
}
