import type { ReactNode } from 'react';
import { type FieldProperties, Field } from './Field.tsx';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { definedOnly } from '@budget/core';

export interface Option<T extends string = string> {
  value: T;
  label: ReactNode;
}

interface SelectFieldProperties<T extends string> extends FieldProperties {
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  readonly options: (Option<T> | { label: ReactNode; options: Option<T>[] })[];
  readonly placeholder?: string;
  readonly disabled?: boolean;
}

export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  ...field
}: SelectFieldProperties<T>) {
  return (
    <Field {...field}>
      {(control) => (
        <ChoiceList<T>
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
