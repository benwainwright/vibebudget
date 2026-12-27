import type { ReactNode } from 'react';
import { hasContent } from '#src/lib/has-content.ts';
import { type FieldProperties, Field } from './Field.tsx';
import { Input } from 'antd';
import { definedOnly } from '@budget/core';

export interface TextFieldProperties extends FieldProperties {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly type?: string;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly inputMode?: 'decimal' | 'text';
  readonly maxLength?: number;
  readonly prefix?: string;
}

const problemStatus = (error: ReactNode) => (hasContent(error) ? 'error' : undefined);

export function TextField({
  value,
  onChange,
  type,
  placeholder,
  disabled,
  inputMode,
  maxLength,
  prefix,
  ...field
}: TextFieldProperties) {
  return (
    <Field {...field}>
      {(control) => (
        <Input
          {...control}
          {...definedOnly({
            type,
            placeholder,
            disabled,
            inputMode,
            maxLength,
            prefix,
            status: problemStatus(field.error),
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
