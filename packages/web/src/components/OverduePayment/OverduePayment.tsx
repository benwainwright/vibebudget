import { SettlePanel } from './SettlePanel.tsx';
import type { ScheduledPayment } from '@budget/core';

import { PlainButton } from '#src/components/PlainButton.tsx';
import { SlimPill } from '#src/components/SlimRow/SlimPill.tsx';
import { formatDate } from '#src/lib/format.ts';

import { useOverduePayment } from './useOverduePayment.ts';

export interface OverduePaymentProperties {
  readonly payment: ScheduledPayment;
}

export function OverduePayment({ payment }: OverduePaymentProperties) {
  const { open, setOpen } = useOverduePayment();
  return (
    <>
      <PlainButton
        title="Its date has passed and no transaction has matched it yet. Match or dismiss it"
        aria-label={`Match or dismiss ${payment.name}, due ${formatDate(payment.date)}`}
        onClick={() => {
          setOpen(true);
        }}
      >
        <SlimPill color="red">Overdue</SlimPill>
      </PlainButton>
      <SettlePanel open={open} setOpen={setOpen} payment={payment} />
    </>
  );
}
