import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { ChangeForm } from './ChangeForm/ChangeForm.tsx';
import type { useChangePayment } from './useChangePayment.ts';
import type { ChangePaymentProperties } from './ChangePayment.tsx';

type ChangePanelProperties = Readonly<
  Pick<ReturnType<typeof useChangePayment>, 'open' | 'setOpen'> &
    Pick<ChangePaymentProperties, 'payment'>
>;

export function ChangePanel({ open, setOpen, payment }: ChangePanelProperties) {
  return (
    <SlideIn
      isWide
      open={open}
      onClose={() => {
        setOpen(false);
      }}
      title={`Change ${payment.name}`}
    >
      <ChangeForm
        payment={payment}
        onDone={() => {
          setOpen(false);
        }}
      />
    </SlideIn>
  );
}
