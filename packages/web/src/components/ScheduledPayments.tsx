import type { ScheduledPayment } from '@budget/core';
import { Badge, Group, Popover, Stack, Table, Text, UnstyledButton } from '@mantine/core';
import { IconAlertTriangle, IconCalendarEvent } from '@tabler/icons-react';
import { amountColor, money } from '../format.ts';

const STATUS = {
  paid: { label: 'Paid', color: 'teal' },
  due: { label: 'Due', color: 'gray' },
  late: { label: 'Not seen', color: 'orange' },
} as const;

const dayOf = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );

/**
 * Under a category on the budget: how many scheduled payments fall in the
 * month, opening to list each one with whether it has gone out yet.
 */
export function ScheduledPayments({ name, payments }: { name: string; payments: ScheduledPayment[] }) {
  if (payments.length === 0) return null;
  const late = payments.filter((payment) => payment.status === 'late').length;
  const toCome = payments.filter((payment) => payment.status !== 'paid').length;
  return (
    <Popover position="bottom-start" withArrow shadow="md">
      <Popover.Target>
        <UnstyledButton aria-label={`Scheduled payments for ${name}`}>
          <Group gap={4} wrap="nowrap">
            <IconCalendarEvent size={12} color="var(--mantine-color-dimmed)" />
            <Text size="xs" c={late > 0 ? 'orange' : 'dimmed'} td="underline dotted">
              {payments.length} scheduled
              {toCome > 0 && toCome < payments.length ? `, ${toCome} to come` : ''}
              {late > 0 ? `, ${late} not seen` : ''}
            </Text>
          </Group>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <Text size="sm" fw={500}>
            Scheduled for {name} this month
          </Text>
          <Table withRowBorders={false} verticalSpacing={2} horizontalSpacing="xs" fz="sm">
            <Table.Tbody>
              {payments.map((payment) => (
                <Table.Tr key={`${payment.recurringId}-${payment.date}`} data-testid="scheduled-payment">
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{dayOf(payment.date)}</Table.Td>
                  <Table.Td>{payment.name}</Table.Td>
                  <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                    {payment.amount === null ? (
                      <Text size="sm" c="dimmed">
                        Any amount
                      </Text>
                    ) : (
                      <Text size="sm" c={amountColor(payment.amount)}>
                        {money(payment.amount)}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Badge size="xs" variant="light" color={STATUS[payment.status].color}>
                      {STATUS[payment.status].label}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          {late > 0 && (
            <Text size="xs" c="dimmed" maw={320}>
              “Not seen” means no matching transaction arrived around its date. It may be late, or paid in a way the schedule doesn’t
              recognise.
            </Text>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

/** Beside a category's available money, when it won't cover the payments still to come this month. */
export function BillsShort({ name, short }: { name: string; short: number }) {
  if (short <= 0) return null;
  return (
    <Badge
      color="red"
      variant="filled"
      size="sm"
      leftSection={<IconAlertTriangle size={12} />}
      title={`${name} needs ${money(short)} more to cover the scheduled payments still to come this month`}
      data-testid="bills-short"
    >
      {money(short)} short
    </Badge>
  );
}
