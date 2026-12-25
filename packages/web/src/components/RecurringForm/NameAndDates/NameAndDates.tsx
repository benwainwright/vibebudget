import { Flex } from 'antd';
import { TextField } from '../../TextField/TextField.tsx';
import { FrequencyField } from '../../FrequencyField/FrequencyField.tsx';
import type { useRecurringForm } from '../useRecurringForm.ts';

type NameAndDatesProperties = Readonly<
  Pick<
    ReturnType<typeof useRecurringForm>,
    'name' | 'setName' | 'frequency' | 'setFrequency' | 'tried' | 'anchorDate' | 'setAnchorDate' | 'nextShown' | 'setNextText'
  >
>;

export function NameAndDates({
  name,
  setName,
  frequency,
  setFrequency,
  tried,
  anchorDate,
  setAnchorDate,
  nextShown,
  setNextText,
}: NameAndDatesProperties) {
  return (
    <Flex gap={12} align="flex-start" wrap>
      <TextField label="Name" placeholder="e.g. Rent" value={name} onChange={setName} style={{ flex: 1, minWidth: 160 }} />
      <FrequencyField value={frequency} onChange={setFrequency} once />
      <TextField
        label={frequency === 'once' ? 'Date' : 'Date of one payment'}
        description={frequency === 'once' ? undefined : 'Such as the last one'}
        error={tried && !anchorDate ? 'Needed for the budget and forecast to include it' : undefined}
        type="date"
        value={anchorDate}
        onChange={setAnchorDate}
        style={{ flex: 1, minWidth: 160 }}
      />
      {frequency !== 'once' && (
        <TextField
          label="Next payment"
          description="The rest follow on from it. Change it if that payment was late"
          type="date"
          value={nextShown}
          onChange={setNextText}
          style={{ flex: 1, minWidth: 160 }}
        />
      )}
    </Flex>
  );
}
