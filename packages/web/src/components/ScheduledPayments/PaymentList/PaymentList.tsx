import { Flex, Typography } from 'antd';
import { PaymentTable } from '../PaymentTable/PaymentTable.tsx';
import { Muted } from '../../Muted/Muted.tsx';
import type { ScheduledPaymentsProperties } from '../ScheduledPayments.tsx';

interface PaymentListProperties extends Pick<ScheduledPaymentsProperties, 'name' | 'payments'> {
  readonly late: number;
}

export function PaymentList({ name, payments, late }: PaymentListProperties) {
  return (
    <Flex vertical gap={8}>
      <Typography.Text strong>Scheduled for {name} this month</Typography.Text>
      <PaymentTable payments={payments} />
      {late > 0 && (
        <div style={{ maxWidth: 320 }}>
          <Muted small>
            “Not seen” means no matching transaction arrived around its date. It may be late, or paid in a way the schedule doesn’t
            recognise.
          </Muted>
        </div>
      )}
    </Flex>
  );
}
