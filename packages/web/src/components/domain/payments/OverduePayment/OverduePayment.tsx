import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { addTip } from '#src/lib/tip.ts';
import { SettlePanel } from './SettlePanel.tsx';
import type { ScheduledPayment } from '@budget/core';

import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { SlimPill } from '#src/components/domain/transactions/SlimRow/SlimPill.tsx';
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
        {...addTip('Its date has passed and no transaction has matched it yet. Match or dismiss it')}
        onClick={() => {
          setOpen(true);
        }}
      >
        <SlimPill color="red">Overdue</SlimPill>
        <SpokenOnly>
          , match or dismiss {payment.name}, due {formatDate(payment.date)}
        </SpokenOnly>
      </PlainButton>
      <SettlePanel open={open} setOpen={setOpen} payment={payment} />
    </>
  );
}
