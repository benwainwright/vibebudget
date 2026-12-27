import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { Flex } from 'antd';
import { PaymentTable } from './PaymentTable.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import type { ScheduledPaymentsProperties } from './ScheduledPayments.tsx';

interface PaymentListProperties extends Pick<ScheduledPaymentsProperties, 'name' | 'payments'> {
  readonly late: number;
}

export function PaymentList({ name, payments, late }: PaymentListProperties) {
  return (
    <Flex vertical gap={8}>
      <Subtitle isUnderPage>Scheduled for {name} this month</Subtitle>
      <PaymentTable payments={payments} />
      {late > 0 && (
        <div style={{ maxWidth: 320 }}>
          <Muted small>
            “Overdue” means no matching transaction arrived around its date. It may be late, or paid in a way the scheduled payment doesn’t
            recognise.
          </Muted>
        </div>
      )}
    </Flex>
  );
}
