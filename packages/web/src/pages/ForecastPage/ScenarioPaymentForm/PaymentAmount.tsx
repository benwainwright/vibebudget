import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { Flex } from 'antd';
import { FrequencyField } from '#src/components/domain/payments/FrequencyField/FrequencyField.tsx';
import type { useScenarioPaymentForm } from './useScenarioPaymentForm.ts';

type PaymentAmountProperties = Readonly<
  Pick<
    ReturnType<typeof useScenarioPaymentForm>,
    'kind' | 'text' | 'setText' | 'frequency' | 'setFrequency' | 'problems' | 'show'
  >
>;

export function PaymentAmount({
  kind,
  text,
  setText,
  frequency,
  setFrequency,
  problems,
  show,
}: PaymentAmountProperties) {
  return (
    <>
      <MoneyField label="Amount" value={text} onChange={setText} error={show(problems.amount)} />
      {kind !== 'one-off' && (
        <Flex gap={12} wrap>
          <FrequencyField value={frequency} onChange={setFrequency} once={kind === 'income'} />
        </Flex>
      )}
    </>
  );
}
