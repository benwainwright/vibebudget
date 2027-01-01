import type { ExpectedPayment } from '@budget/core';
import { SlimList } from '#src/components/domain/transactions/SlimRow/SlimList.tsx';
import { findDividerBetween } from '#src/lib/date-dividers.ts';
import { UpcomingRow } from './UpcomingRow.tsx';
import { useUpcomingPayments } from './useUpcomingPayments.ts';

interface UpcomingPaymentsProperties {
  readonly payments: readonly ExpectedPayment[];
  readonly isDivided?: boolean;
}

export function UpcomingPayments({ payments, isDivided = false }: UpcomingPaymentsProperties) {
  const { categoryOf } = useUpcomingPayments();
  return (
    <SlimList testId="upcoming">
      {payments.map((payment, index) => (
        <UpcomingRow
          key={`${payment.recurringId}-${payment.due}`}
          payment={payment}
          category={categoryOf(payment)}
          isDivided={isDivided}
          starts={isDivided ? findDividerBetween(payments[index - 1]?.date, payment.date) : undefined}
        />
      ))}
    </SlimList>
  );
}
