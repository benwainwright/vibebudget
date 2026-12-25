import { type FieldProperties, Field } from '../Field/Field.tsx';
import { Input } from 'antd';
import { definedOnly } from '@budget/core';

interface TextFieldProperties extends FieldProperties {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly type?: string;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly inputMode?: 'decimal' | 'text';
  readonly maxLength?: number;
}

export function TextField({ value, onChange, type, placeholder, disabled, inputMode, maxLength, ...field }: TextFieldProperties) {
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
