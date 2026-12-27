import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { Settle } from './Settle/Settle.tsx';
import type { useOverduePayment } from './useOverduePayment.ts';
import type { OverduePaymentProperties } from './OverduePayment.tsx';

type SettlePanelProperties = Readonly<
  Pick<ReturnType<typeof useOverduePayment>, 'open' | 'setOpen'> & Pick<OverduePaymentProperties, 'payment'>
>;

export function SettlePanel({ open, setOpen, payment }: SettlePanelProperties) {
  return (
    <SlideIn
      isWide
      open={open}
      onClose={() => {
        setOpen(false);
      }}
      title={`${payment.name} is overdue`}
    >
      <Settle
        payment={payment}
        onDone={() => {
          setOpen(false);
        }}
      />
    </SlideIn>
  );
}
