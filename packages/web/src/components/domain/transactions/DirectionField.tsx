import { pickDefined } from '@budget/core';
import { Segmented } from 'antd';

export type Direction = 'outflow' | 'inflow';

interface DirectionFieldProperties {
  readonly value: Direction;
  readonly onChange: (direction: Direction) => void;
  readonly disabled?: boolean;
}

export function DirectionField({ value, onChange, disabled }: DirectionFieldProperties) {
  return (
    <Segmented<Direction>
      block
      aria-label="Paid out or in"
      value={value}
      onChange={onChange}
      {...pickDefined({ disabled })}
      options={[
        { value: 'outflow', label: 'Paid out' },
        { value: 'inflow', label: 'Paid in' },
      ]}
    />
  );
}
