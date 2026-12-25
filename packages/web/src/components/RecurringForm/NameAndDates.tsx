import { Flex } from 'antd';
import { FrequencyField } from '#src/components/FrequencyField/FrequencyField.tsx';
import { TextField } from '#src/components/TextField.tsx';
import { PaymentDates } from './PaymentDates.tsx';
import type { useRecurringForm } from './useRecurringForm.ts';

type NameAndDatesProperties = Readonly<
  Pick<
    ReturnType<typeof useRecurringForm>,
    'name' | 'setName' | 'frequency' | 'setFrequency' | 'tried' | 'anchorDate' | 'setAnchorDate' | 'nextShown' | 'setNextText'
  >
>;

export function NameAndDates({ name, setName, frequency, setFrequency, ...dates }: NameAndDatesProperties) {
  return (
    <Flex gap={12} align="flex-start" wrap>
      <TextField label="Name" placeholder="e.g. Rent" value={name} onChange={setName} style={{ flex: 1, minWidth: 160 }} />
      <FrequencyField value={frequency} onChange={setFrequency} once />
      <PaymentDates frequency={frequency} {...dates} />
    </Flex>
  );
}
