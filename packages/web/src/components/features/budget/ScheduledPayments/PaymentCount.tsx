import { Typography } from 'antd';
import { CalendarOutlined } from '@ant-design/icons';
import type { ScheduledPaymentsProperties } from './ScheduledPayments.tsx';

interface PaymentCountProperties extends Pick<ScheduledPaymentsProperties, 'payments'> {
  readonly late: number;
  readonly toCome: number;
}

export function PaymentCount({ payments, late, toCome }: PaymentCountProperties) {
  return (
    <Typography.Text
      type={late > 0 ? 'danger' : 'secondary'}
      style={{ fontSize: '0.75rem', textDecoration: 'underline dotted' }}
    >
      <CalendarOutlined aria-hidden /> {payments.length} scheduled
      {toCome > 0 && toCome < payments.length ? `, ${String(toCome)} to come` : ''}
      {late > 0 ? `, ${String(late)} overdue` : ''}
    </Typography.Text>
  );
}
