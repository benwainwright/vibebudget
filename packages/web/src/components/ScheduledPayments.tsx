import type { ScheduledPayment } from '@budget/core';
import { CalendarOutlined, WarningOutlined } from '@ant-design/icons';
import { Flex, Popover, Tag, Typography } from 'antd';
import { money } from '../format.ts';
import { Amount, Muted, PlainButton } from '../ui.tsx';

const STATUS = {
  paid: { label: 'Paid', color: 'green' },
  due: { label: 'Due', color: 'default' },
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
    <Popover
      trigger="click"
      placement="bottomLeft"
      content={
        <Flex vertical gap={8}>
          <Typography.Text strong>Scheduled for {name} this month</Typography.Text>
          <table style={{ borderCollapse: 'collapse' }}>
            <tbody>
              {payments.map((payment) => (
                <tr key={`${payment.recurringId}-${payment.date}`} data-testid="scheduled-payment">
                  <td style={{ whiteSpace: 'nowrap', padding: '2px 8px 2px 0' }}>{dayOf(payment.date)}</td>
                  <td style={{ padding: '2px 8px' }}>{payment.name}</td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right', padding: '2px 8px' }}>
                    {payment.amount === null ? <Muted>Any amount</Muted> : <Amount value={payment.amount} />}
                  </td>
                  <td style={{ padding: '2px 0 2px 8px' }}>
                    <Tag color={STATUS[payment.status].color}>{STATUS[payment.status].label}</Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {late > 0 && (
            <div style={{ maxWidth: 320 }}>
              <Muted small>
                “Not seen” means no matching transaction arrived around its date. It may be late, or paid in a way the schedule doesn’t
                recognise.
              </Muted>
            </div>
          )}
        </Flex>
      }
    >
      <PlainButton aria-label={`Scheduled payments for ${name}`}>
        <Typography.Text type={late > 0 ? 'warning' : 'secondary'} style={{ fontSize: 12, textDecoration: 'underline dotted' }}>
          <CalendarOutlined aria-hidden /> {payments.length} scheduled
          {toCome > 0 && toCome < payments.length ? `, ${toCome} to come` : ''}
          {late > 0 ? `, ${late} not seen` : ''}
        </Typography.Text>
      </PlainButton>
    </Popover>
  );
}

/** Beside a category's available money, when it won't cover the payments still to come this month. */
export function BillsShort({ name, short }: { name: string; short: number }) {
  if (short <= 0) return null;
  return (
    <Tag
      color="red"
      icon={<WarningOutlined aria-hidden />}
      // In the current month, only payments before the next pay day count, as on the home page.
      title={`${name} needs ${money(short)} more to cover the scheduled payments still to come`}
      data-testid="bills-short"
    >
      {money(short)} short
    </Tag>
  );
}
