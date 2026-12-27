import { SpokenHead } from '#src/components/core/SpokenHead/SpokenHead.tsx';
import { formatDate } from '#src/lib/format.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { Amount } from '#src/components/domain/money/Amount.tsx';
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
    <table aria-label="Scheduled payments" style={{ borderCollapse: 'collapse' }}>
      <SpokenHead columns={['Date', 'Payment', 'Amount', 'Status']} />
      <tbody>
        {payments.map((payment) => (
          <tr key={`${payment.recurringId}-${payment.date}`} data-testid="scheduled-payment">
            <td style={{ whiteSpace: 'nowrap', padding: '2px 8px 2px 0' }}>
              {formatDate(payment.date)}
            </td>
            <th
              scope="row"
              style={{ padding: '2px 8px', fontWeight: 'inherit', textAlign: 'left' }}
            >
              {payment.name}
            </th>
            <td style={{ whiteSpace: 'nowrap', textAlign: 'right', padding: '2px 8px' }}>
              {payment.amount === null ? (
                <Muted>Any amount</Muted>
              ) : (
                <Amount value={payment.amount} />
              )}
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
