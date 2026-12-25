import { Flex } from 'antd';
import { FrequencyField } from '../../../components/FrequencyField/FrequencyField.tsx';
import { TextField } from '../../../components/TextField.tsx';
import type { useScenarioPaymentForm } from './useScenarioPaymentForm.ts';

type PaymentAmountProperties = Readonly<
  Pick<ReturnType<typeof useScenarioPaymentForm>, 'kind' | 'text' | 'setText' | 'frequency' | 'setFrequency'>
>;

export function PaymentAmount({ kind, text, setText, frequency, setFrequency }: PaymentAmountProperties) {
  return (
    <>
      <TextField label="Amount" inputMode="decimal" placeholder="£0.00" value={text} onChange={setText} />
      {kind !== 'one-off' && (
        <Flex gap={12} wrap>
          <FrequencyField value={frequency} onChange={setFrequency} once={kind === 'income'} />
        </Flex>
      )}
    </>
  );
}
