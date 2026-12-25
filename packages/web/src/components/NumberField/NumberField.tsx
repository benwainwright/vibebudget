import { type FieldProperties, Field } from '../Field/Field.tsx';
import { useState } from 'react';
import { InputNumber } from 'antd';
import { definedOnly } from '@budget/core';

export function NumberField({
  value,
  onChange,
  min,
  max,
  precision,
  prefix,
  ...field
}: FieldProperties & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  precision?: number;
  prefix?: string;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  return (
    <Field {...field}>
      {(id) => (
        <InputNumber
          id={id}
          value={typed ?? value}
          {...definedOnly({ min, max, precision, prefix })}

          inputMode={precision === 0 ? 'numeric' : 'decimal'}

          style={{ width: '100%' }}
          onChange={(next) => {
            if (typeof next !== 'number') return;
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
