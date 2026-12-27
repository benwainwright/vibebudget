import type { ExpectedPayment } from '@budget/core';
import { SlimList } from '#src/components/domain/transactions/SlimRow/SlimList.tsx';
import { UpcomingRow } from './UpcomingRow.tsx';
import { useUpcomingPayments } from './useUpcomingPayments.ts';

interface UpcomingPaymentsProperties {
  readonly payments: readonly ExpectedPayment[];
}

export function UpcomingPayments({ payments }: UpcomingPaymentsProperties) {
  const { categoryOf } = useUpcomingPayments();
  return (
    <SlimList testId="upcoming">
      {payments.map((payment) => (
        <UpcomingRow
          key={`${payment.recurringId}-${payment.due}`}
          payment={payment}
          category={categoryOf(payment)}
        />
      ))}
    </SlimList>
  );
}
