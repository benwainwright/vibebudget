import { PaymentCount } from './PaymentCount/PaymentCount.tsx';
import { PaymentList } from './PaymentList/PaymentList.tsx';

import type { ScheduledPayment } from '@budget/core';
import { Popover } from 'antd';

import { PlainButton } from '../PlainButton/PlainButton.tsx';

export interface ScheduledPaymentsProperties {
  readonly name: string;
  readonly payments: ScheduledPayment[];
}

export function ScheduledPayments({ name, payments }: ScheduledPaymentsProperties) {
  if (payments.length === 0) return null;
  const late = payments.filter((payment) => payment.status === 'late').length;
  const toCome = payments.filter((payment) => payment.status === 'due' || payment.status === 'late').length;
  return (
    <Popover trigger="click" placement="bottomLeft" content={<PaymentList name={name} payments={payments} late={late} />}>
      <PlainButton aria-label={`Scheduled payments for ${name}`}>
        <PaymentCount payments={payments} late={late} toCome={toCome} />
      </PlainButton>
    </Popover>
  );
}
