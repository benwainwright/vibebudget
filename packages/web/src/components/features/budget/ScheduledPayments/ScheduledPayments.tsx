import { PaymentCount } from './PaymentCount.tsx';
import { PaymentList } from './PaymentList.tsx';

import type { ScheduledPayment } from '@budget/core';
import { ButtonWithPopover } from '#src/components/core/ButtonWithPopover/ButtonWithPopover.tsx';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';

export interface ScheduledPaymentsProperties {
  readonly name: string;
  readonly payments: ScheduledPayment[];
}

export function ScheduledPayments({ name, payments }: ScheduledPaymentsProperties) {
  if (payments.length === 0) {
    return null;
  }
  const late = payments.filter((payment) => payment.status === 'late').length;
  const toCome = payments.filter(
    (payment) => payment.status === 'due' || payment.status === 'late',
  ).length;
  return (
    <ButtonWithPopover
      opens={{
        label: `Scheduled for ${name} this month`,
        content: <PaymentList name={name} payments={payments} late={late} />,
      }}
    >
      <PaymentCount payments={payments} late={late} toCome={toCome} />
      <SpokenOnly>, scheduled payments for {name}</SpokenOnly>
    </ButtonWithPopover>
  );
}
