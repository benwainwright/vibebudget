import { FREQUENCIES, isCustom, MAX_REPEAT, REPEAT_UNITS, repeatOf, type Frequency, type RepeatUnit } from '@budget/core';
import { Flex } from 'antd';
import { FREQUENCY_LABELS } from '../labels.ts';
import { NumberField, SelectField } from '../ui.tsx';

const every = (count: number, unit: RepeatUnit) => `every ${String(count)} ${unit}` as Frequency;

/** How often a schedule comes round, or with `once`, that it only does the once. */
export function FrequencyField({
  value,
  onChange,
  once = false,
}: {
  value: Frequency;
  onChange: (frequency: Frequency) => void;
  once?: boolean;
}) {
  const custom = isCustom(value);
  const repeat = repeatOf(value === 'once' ? 'monthly' : value);
  return (
    <>
      <SelectField
        label="How often"
        options={[
          ...FREQUENCIES.filter((each) => once || each !== 'once').map((each) => ({ value: each, label: FREQUENCY_LABELS[each] })),
          { value: 'custom', label: 'Custom' },
        ]}
        value={custom ? 'custom' : value}
        // A custom one starts from how often it was.
        onChange={(next) => {
          onChange(next === 'custom' ? every(repeat.count, repeat.unit) : (next as Frequency));
        }}
        style={{ flex: 1, minWidth: 160 }}
      />
      {custom && (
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
