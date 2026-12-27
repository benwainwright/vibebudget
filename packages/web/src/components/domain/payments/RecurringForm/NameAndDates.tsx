import { Flex } from 'antd';
import { FrequencyField } from '#src/components/domain/payments/FrequencyField/FrequencyField.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { PaymentDates } from './PaymentDates.tsx';
import type { useRecurringForm } from './useRecurringForm.ts';

type NameAndDatesProperties = Readonly<
  Pick<
    ReturnType<typeof useRecurringForm>,
    | 'name'
    | 'setName'
    | 'frequency'
    | 'setFrequency'
    | 'problems'
    | 'show'
    | 'anchorDate'
    | 'setAnchorDate'
    | 'nextShown'
    | 'setNextText'
  >
>;

export function NameAndDates({
  name,
  setName,
  frequency,
  setFrequency,
  problems,
  show,
  ...dates
}: NameAndDatesProperties) {
  return (
    <Flex gap={12} align="flex-start" wrap>
      <TextField
        label="Name"
        placeholder="e.g. Rent"
        value={name}
        onChange={setName}
        error={show(problems.name)}
        style={{ flex: 1, minWidth: 160 }}
      />
      <FrequencyField value={frequency} onChange={setFrequency} once />
      <PaymentDates frequency={frequency} problems={problems} show={show} {...dates} />
    </Flex>
  );
}
