import type { ReactNode } from 'react';
import { hasContent } from '#src/lib/has-content.ts';
import { type FieldProperties, Field } from './Field.tsx';
import { Input } from 'antd';
import { pickDefined } from '@budget/core';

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

const findProblemStatus = (error: ReactNode) => (hasContent(error) ? 'error' : undefined);

export function TextField({ value, onChange, type, placeholder, disabled, inputMode, maxLength, prefix, ...field }: TextFieldProperties) {
  return (
    <Field {...field}>
      {(control) => (
        <Input
          {...control}
          {...pickDefined({
            type,
            placeholder,
            disabled,
            inputMode,
            maxLength,
            prefix,
            status: findProblemStatus(field.error),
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
