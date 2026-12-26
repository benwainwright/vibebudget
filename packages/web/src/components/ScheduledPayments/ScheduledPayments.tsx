import { PaymentCount } from './PaymentCount.tsx';
import { PaymentList } from './PaymentList.tsx';

import type { ScheduledPayment } from '@budget/core';
import { ButtonWithPopover } from '#src/components/ButtonWithPopover/ButtonWithPopover.tsx';

export interface ScheduledPaymentsProperties {
  readonly name: string;
  readonly payments: ScheduledPayment[];
}

export function ScheduledPayments({ name, payments }: ScheduledPaymentsProperties) {
  if (payments.length === 0) {
    return null;
  }
  const late = payments.filter((payment) => payment.status === 'late').length;
  const toCome = payments.filter((payment) => payment.status === 'due' || payment.status === 'late').length;
  return (
    <ButtonWithPopover
      aria-label={`Scheduled payments for ${name}`}
      opens={{ placement: 'bottomLeft', content: <PaymentList name={name} payments={payments} late={late} /> }}
    >
      <PaymentCount payments={payments} late={late} toCome={toCome} />
    </ButtonWithPopover>
  );
}
