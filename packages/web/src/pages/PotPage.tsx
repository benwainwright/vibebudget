import { Alert, Group, Loader, Stack, Table, Text, Title } from '@mantine/core';
import { useParams } from 'react-router';
import { amountColor, formatDate, money } from '../format.ts';
import { useCategories, usePotActivity } from '../queries.ts';

/** A pot: what's in it, what in the budget it holds money for, and what moved in and out of it lately. */
export function PotPage() {
  const { accountId, potId } = useParams() as { accountId: string; potId: string };
  const activity = usePotActivity(accountId, potId);
  const categories = useCategories();

  if (activity.error) return <Alert color="red">{activity.error.message}</Alert>;
  if (!activity.data) {
    return (
      <Group justify="center">
        <Loader size="sm" />
      </Group>
    );
  }
  const { pot, movements } = activity.data;
  const holds = [
    ...(categories.data?.groups ?? []).filter((group) => group.potId === potId).map((group) => group.name),
    ...(categories.data?.categories ?? []).filter((category) => category.potId === potId).map((category) => category.name),
  ];

  return (
    <Stack>
      <Group justify="space-between" align="baseline">
        <Title order={2}>{pot.name}</Title>
        <Text size="xl" fw={600} c={amountColor(pot.balance)} data-testid="pot-balance">
          {money(pot.balance)}
        </Text>
      </Group>
      <Text c="dimmed" size="sm">
        {holds.length > 0 ? `Holds the money budgeted for ${holds.join(', ')}.` : 'No part of the budget is kept in this pot.'} Money moved
        in and out of a pot doesn’t change the account’s balance here, so these moves aren’t in its transactions. Monzo shares the last 90
        days of them.
      </Text>
      {movements.length === 0 ? (
        <Text c="dimmed">No money moved in or out in the last 90 days.</Text>
      ) : (
        <Table striped aria-label="Money moved in and out">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Date</Table.Th>
              <Table.Th>Moved</Table.Th>
              <Table.Th ta="right">Amount</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {movements.map((movement) => (
              <Table.Tr key={movement.id}>
                <Table.Td>{formatDate(movement.date)}</Table.Td>
                <Table.Td>{movement.amount > 0 ? 'Into the pot' : 'Out of the pot'}</Table.Td>
                <Table.Td ta="right">
                  <Text fw={500} c={amountColor(movement.amount)}>
                    {money(movement.amount)}
                  </Text>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}
