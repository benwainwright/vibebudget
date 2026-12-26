import { Flex } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import type { ChangeFormProperties } from './change-form-types.ts';
import { DateAndAmount } from './DateAndAmount.tsx';
import { OnTopButton } from './OnTopButton.tsx';
import { PaymentPart } from './PaymentPart.tsx';
import { RestOfPayment } from './RestOfPayment.tsx';
import { SaveChange } from './SaveChange.tsx';
import { useChangeForm } from './useChangeForm.ts';

export function ChangeForm({ payment, onDone }: ChangeFormProperties) {
  const { submit, ...form } = useChangeForm({ payment, onDone });
  return (
    <form onSubmit={submit} aria-label="Change this payment">
      <Flex vertical gap={16}>
        <Muted>Only this payment changes. Later ones stay as scheduled.</Muted>
        <DateAndAmount {...form} />
        {form.lines.map((line, index) => (
          <PaymentPart key={index} {...form} index={index} line={line} />
        ))}
        <OnTopButton {...form} />
        <RestOfPayment {...form} />
        <SaveChange {...form} payment={payment} onDone={onDone} />
      </Flex>
    </form>
  );
}
