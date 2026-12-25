import { type RepeatUnit, type Frequency, isCustom, repeatOf, FREQUENCIES, valueFor, MAX_REPEAT, REPEAT_UNITS } from '@budget/core';
import { SelectField } from '../SelectField/SelectField.tsx';
import { FREQUENCY_LABELS } from '../../lib/labels.ts';
import { Flex } from 'antd';
import { NumberField } from '../NumberField/NumberField.tsx';

const every = (count: number, unit: RepeatUnit) => `every ${String(count)} ${unit}` as Frequency;

export function FrequencyField({
  value,
  onChange,
  once = false,
}: {
  value: Frequency;
  onChange: (frequency: Frequency) => void;
  once?: boolean;
}) {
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
      {isCustomRepeat && (
        <Flex gap={12} style={{ flex: 1, minWidth: 220 }}>
          <NumberField
            label="Every"
            min={1}
            max={MAX_REPEAT}
            precision={0}
            value={repeat.count}
            onChange={(count) => {
              onChange(every(count, repeat.unit));
            }}
            style={{ flex: 1 }}
          />
          <SelectField<RepeatUnit>
            label="Unit"
            options={REPEAT_UNITS.map((unit) => ({ value: unit, label: `${unit[0]!.toUpperCase()}${unit.slice(1)}` }))}
            value={repeat.unit}
            onChange={(unit) => {
              onChange(every(repeat.count, unit as RepeatUnit));
            }}
            style={{ flex: 1 }}
          />
        </Flex>
      )}
    </>
  );
}
