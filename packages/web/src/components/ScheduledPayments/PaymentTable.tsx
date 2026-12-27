import { formatDate } from '#src/lib/format.ts';
import { Muted } from '#src/components/Muted.tsx';
import { Amount } from '#src/components/Amount.tsx';
import { Tag } from 'antd';
import type { ScheduledPaymentsProperties } from './ScheduledPayments.tsx';

const STATUS = {
  paid: { label: 'Paid', color: 'green' },
  due: { label: 'Due', color: 'default' },
  late: { label: 'Overdue', color: 'red' },
  dismissed: { label: 'Dismissed', color: 'default' },
} as const;

type PaymentTableProperties = Readonly<Pick<ScheduledPaymentsProperties, 'payments'>>;

export function PaymentTable({ payments }: PaymentTableProperties) {
  return (
    <table style={{ borderCollapse: 'collapse' }}>
      <tbody>
        {payments.map((payment) => (
          <tr key={`${payment.recurringId}-${payment.date}`} data-testid="scheduled-payment">
            <td style={{ whiteSpace: 'nowrap', padding: '2px 8px 2px 0' }}>{formatDate(payment.date)}</td>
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
  );
}
