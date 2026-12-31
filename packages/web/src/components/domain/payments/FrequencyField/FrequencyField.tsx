import { CustomRepeat } from './CustomRepeat.tsx';
import { describeRepeat } from './every.ts';
import { type Frequency, isCustom, findRepeat, FREQUENCIES, getValue } from '@budget/core';
import { SelectField } from '#src/components/core/SelectField.tsx';
import { FREQUENCY_LABELS } from '#src/lib/labels.ts';

interface FrequencyFieldProperties {
  readonly value: Frequency;
  readonly onChange: (frequency: Frequency) => void;
  readonly once?: boolean;
}

export function FrequencyField({ value, onChange, once = false }: FrequencyFieldProperties) {
  const isCustomRepeat = isCustom(value);
  const repeat = findRepeat(value === 'once' ? 'monthly' : value);
  return (
    <>
      <SelectField
        label="How often"
        options={[
          ...FREQUENCIES.filter((each) => once || each !== 'once').map((each) => ({
            value: each,
            label: getValue(FREQUENCY_LABELS, each),
          })),
          { value: 'custom', label: 'Custom' },
        ]}
        value={isCustomRepeat ? 'custom' : value}
        onChange={(next) => {
          onChange(next === 'custom' ? describeRepeat(repeat.count, repeat.unit) : next);
        }}
        style={{ flex: 1, minWidth: 160 }}
      />
      <CustomRepeat onChange={onChange} isCustomRepeat={isCustomRepeat} repeat={repeat} />
    </>
  );
}
