import { type FieldProperties, Field } from '#src/components/core/Field.tsx';

import { InputNumber } from 'antd';
import { definedOnly } from '@budget/core';
import { useNumberField } from './useNumberField.ts';

interface NumberFieldProperties extends FieldProperties {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly precision?: number;
  readonly prefix?: string;
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  precision,
  prefix,
  ...field
}: NumberFieldProperties) {
  const { typed, setTyped } = useNumberField();
  return (
    <Field {...field}>
      {(control) => (
        <InputNumber
          {...control}
          value={typed ?? value}
          {...definedOnly({ min, max, precision, prefix })}

          inputMode={precision === 0 ? 'numeric' : 'decimal'}

          style={{ width: '100%' }}
          onChange={(next) => {
            if (typeof next !== 'number') {
              return;
            }
            setTyped(next);
            onChange(next);
          }}
          onBlur={() => {
            setTyped(null);
          }}
        />
      )}
    </Field>
  );
}
