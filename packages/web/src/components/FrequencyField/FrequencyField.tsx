import { CustomRepeat } from './CustomRepeat/CustomRepeat.tsx';
import { type RepeatUnit, type Frequency, isCustom, repeatOf, FREQUENCIES, valueFor } from '@budget/core';
import { SelectField } from '../SelectField/SelectField.tsx';
import { FREQUENCY_LABELS } from '../../lib/labels.ts';

export const every = (count: number, unit: RepeatUnit) => `every ${String(count)} ${unit}` as Frequency;

export interface FrequencyFieldProperties {
  readonly value: Frequency;
  readonly onChange: (frequency: Frequency) => void;
  readonly once?: boolean;
}

export function FrequencyField({ value, onChange, once = false }: FrequencyFieldProperties) {
  const isCustomRepeat = isCustom(value);
  const repeat = repeatOf(value === 'once' ? 'monthly' : value);
  return (
    <>
      <SelectField
        label="How often"
        options={[
          ...FREQUENCIES.filter((each) => once || each !== 'once').map((each) => ({
            value: each,
            label: valueFor(FREQUENCY_LABELS, each),
          })),
          { value: 'custom', label: 'Custom' },
        ]}
        value={isCustomRepeat ? 'custom' : value}
        onChange={(next) => {
          onChange(next === 'custom' ? every(repeat.count, repeat.unit) : (next as Frequency));
        }}
        style={{ flex: 1, minWidth: 160 }}
      />
      <CustomRepeat onChange={onChange} isCustomRepeat={isCustomRepeat} repeat={repeat} />
    </>
  );
}
