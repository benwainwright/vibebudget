import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import type { ChangeFormProperties } from './change-form-types.ts';
import { DateAndAmount } from './DateAndAmount.tsx';
import { OnTopButton } from './OnTopButton.tsx';
import { PaymentSplit } from './PaymentSplit.tsx';
import { SaveChange } from './SaveChange.tsx';
import { useChangeForm } from './useChangeForm.ts';

export function ChangeForm({ payment, onDone }: ChangeFormProperties) {
  const { submit, ...form } = useChangeForm({ payment, onDone });
  return (
    <PanelForm onSubmit={submit} aria-label="Change this payment" buttons={<SaveChange {...form} payment={payment} onDone={onDone} />}>
      <Muted>Only this payment changes. Later ones stay as scheduled.</Muted>
      <DateAndAmount {...form} />
      <OnTopButton {...form} />
      <PaymentSplit {...form} />
    </PanelForm>
  );
}
