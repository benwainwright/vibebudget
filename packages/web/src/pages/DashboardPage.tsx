import { type Account } from '@budget/core';
import { Alert, Anchor, Badge, Card, Group, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core';
import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react';
import { Link } from 'react-router';
import { amountColor, formatDate, money } from '../format.ts';
import { useAccounts, useDashboard } from '../queries.ts';

/** Adds up balances, as long as they're in one currency. */
function total(accounts: readonly Account[]): string | null {
  const currencies = new Set(accounts.map((account) => account.currency));
  if (currencies.size !== 1) return null;
  return money(
    accounts.reduce((sum, account) => sum + account.balance, 0),
    [...currencies][0],
  );
}

function Balances() {
  const accounts = useAccounts();
  if (accounts.error) return <Alert color="red">{accounts.error.message}</Alert>;
  if (!accounts.data) return <Skeleton h={120} />;
  const open = accounts.data.filter((account) => !account.closed);
  const sections = [
    { title: 'On budget', list: open.filter((account) => account.onBudget) },
    { title: 'Tracking', list: open.filter((account) => !account.onBudget) },
  ].filter((section) => section.list.length > 0);
  if (sections.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        No accounts yet.{' '}
        <Anchor component={Link} to="/accounts">
          Add one
        </Anchor>
      </Text>
    );
  }
  return (
    <Stack gap="md">
      {sections.map(({ title, list }) => (
        <Table key={title} aria-label={`${title} accounts`}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{title}</Table.Th>
              <Table.Th ta="right">{total(list)}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {list.map((account) => (
              <Table.Tr key={account.id}>
                <Table.Td>
                  <Anchor component={Link} to={`/transactions?accountId=${account.id}`} size="sm">
                    {account.name}
                  </Anchor>
                </Table.Td>
                <Table.Td ta="right">
                  <Text size="sm" c={amountColor(account.balance)}>
                    {money(account.balance, account.currency)}
                  </Text>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      ))}
    </Stack>
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function DashboardPage() {
  const dashboard = useDashboard();
  const data = dashboard.data;

  return (
    <Stack>
      <Title order={2}>Home</Title>
      {dashboard.error && <Alert color="red">{dashboard.error.message}</Alert>}
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <Card withBorder>
          <Title order={4} mb="sm">
            Accounts
          </Title>
          <Balances />
        </Card>

        <Stack>
          <Card withBorder>
            <Title order={4} mb="sm">
              To categorise
            </Title>
            {!data ? (
              <Skeleton h={40} />
            ) : data.uncategorised === 0 && data.uncategorisedPending === 0 ? (
              <Group gap="xs">
                <IconCircleCheck size={18} color="var(--mantine-color-green-6)" />
                <Text size="sm">Every transaction has a category.</Text>
              </Group>
            ) : (
              <Stack gap={4}>
                {data.uncategorised > 0 && (
                  <Text size="sm">
                    {plural(data.uncategorised, 'transaction needs', 'transactions need')} a category.{' '}
                    <Anchor component={Link} to="/transactions?uncategorised=true">
                      Categorise them
                    </Anchor>
                  </Text>
                )}
                {data.uncategorisedPending > 0 && (
                  <Text size="sm">
                    {plural(data.uncategorisedPending, 'pending payment has', 'pending payments have')} no category yet.{' '}
                    <Anchor component={Link} to="/transactions">
                      See them
                    </Anchor>
                  </Text>
                )}
              </Stack>
            )}
          </Card>

          <Card withBorder>
            <Title order={4}>Bills at risk</Title>
            {data && (
              <Text size="xs" c="dimmed" mb="sm">
                {data.period.fromPay ? 'This pay period' : 'This month'}: {formatDate(data.period.from)} to {formatDate(data.period.to)}
              </Text>
            )}
            {!data ? (
              <Skeleton h={60} />
            ) : data.billsAtRisk.length === 0 ? (
              <Group gap="xs">
                <IconCircleCheck size={18} color="var(--mantine-color-green-6)" />
                <Text size="sm">Every bill still to pay this period has the money for it.</Text>
              </Group>
            ) : (
              <Stack gap="sm">
                {data.billsAtRisk.map((risk) => (
                  <Stack key={risk.categoryId} gap={2} data-testid={`risk-${risk.name}`}>
                    <Group justify="space-between" wrap="nowrap">
                      <Group gap={6} wrap="nowrap">
                        <IconAlertTriangle size={16} color="var(--mantine-color-orange-6)" />
                        <Text size="sm" fw={500}>
                          {risk.name}
                        </Text>
                      </Group>
                      <Text size="sm" c="red">
                        {money(risk.short)} short
                      </Text>
                    </Group>
                    <Text size="xs" c="dimmed">
                      {risk.available < 0
                        ? `Overspent by ${money(-risk.available)}, with ${money(risk.needed)} of bills to pay`
                        : `Has ${money(risk.available)} for ${money(risk.needed)} of bills`}
                    </Text>
                    {risk.payments.map((payment) => (
                      <Group key={`${payment.recurringId}-${payment.date}`} gap={6} pl="lg">
                        <Text size="xs">
                          {payment.name}, {money(-(payment.amount as number))} on {formatDate(payment.date)}
                        </Text>
                        {payment.status === 'late' && (
                          <Badge size="xs" color="red" variant="light">
                            Late
                          </Badge>
                        )}
                      </Group>
                    ))}
                  </Stack>
                ))}
                <Anchor component={Link} to="/budget" size="sm">
                  Assign money in the budget
                </Anchor>
              </Stack>
            )}
          </Card>
        </Stack>
      </SimpleGrid>
    </Stack>
  );
}
