import { type FieldProperties, Field } from '../Field/Field.tsx';
import { Input } from 'antd';
import { definedOnly } from '@budget/core';

export function TextField({
  value,
  onChange,
  type,
  placeholder,
  disabled,
  inputMode,
  maxLength,
  ...field
}: FieldProperties & {
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  inputMode?: 'decimal' | 'text';
  maxLength?: number;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <Input
          id={id}
          {...definedOnly({
            type,
            placeholder,
            disabled,
            inputMode,
            maxLength,
            required: field.required,
            status: field.error ? 'error' : undefined,
          })}
          value={value}

          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}
