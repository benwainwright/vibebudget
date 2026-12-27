import {
  type Frequency,
  type Repeat,
  MAX_REPEAT,
  type RepeatUnit,
  REPEAT_UNITS,
} from '@budget/core';
import { Flex } from 'antd';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import { SelectField } from '#src/components/core/SelectField.tsx';
import { every } from './every.ts';

interface CustomRepeatProperties {
  readonly onChange: (frequency: Frequency) => void;
  readonly isCustomRepeat: boolean;
  readonly repeat: Repeat;
}

export function CustomRepeat({ onChange, isCustomRepeat, repeat }: CustomRepeatProperties) {
  return (
    isCustomRepeat && (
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
          options={REPEAT_UNITS.map((unit) => ({
            value: unit,
            label: `${unit.charAt(0).toUpperCase()}${unit.slice(1)}`,
          }))}
          value={repeat.unit}
          onChange={(unit) => {
            onChange(every(repeat.count, unit));
          }}
          style={{ flex: 1 }}
        />
      </Flex>
    )
  );
}
