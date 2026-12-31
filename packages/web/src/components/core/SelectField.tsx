import type { ReactNode } from 'react';
import { type FieldProperties, Field } from './Field.tsx';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { definedOnly } from '@budget/core';

export interface Option<Value extends string = string> {
  value: Value;
  label: ReactNode;
}

interface SelectFieldProperties<Value extends string> extends FieldProperties {
  readonly value: Value | null;
  readonly onChange: (value: Value) => void;
  readonly options: (Option<Value> | { label: ReactNode; options: Option<Value>[] })[];
  readonly placeholder?: string;
  readonly disabled?: boolean;
}

export function SelectField<Value extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  ...field
}: SelectFieldProperties<Value>) {
  return (
    <Field {...field}>
      {(control) => (
        <ChoiceList<Value>
          {...control}
          {...definedOnly({
            value: value ?? undefined,
            placeholder,
            disabled,
          })}
          options={options}

          onChange={onChange}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
