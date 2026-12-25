import type { ReactNode } from 'react';
import { type FieldProperties, Field } from './Field.tsx';
import { Select } from 'antd';
import { definedOnly } from '@budget/core';

export interface Option<T extends string = string> {
  value: T;
  label: ReactNode;
}

interface SelectFieldProperties<T extends string> extends FieldProperties {
  readonly value: T | null;
  readonly onChange: (value: T | null) => void;
  readonly options: (Option<T> | { label: ReactNode; options: Option<T>[] })[];
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly showSearch?: boolean;
}

export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  showSearch,
  ...field
}: SelectFieldProperties<T>) {
  return (
    <Field {...field}>
      {(id) => (
        <Select<T>
          id={id}
          {...definedOnly({
            value: value ?? undefined,
            placeholder,
            disabled,
            showSearch: showSearch === true ? { optionFilterProp: 'label' } : undefined,
          })}
          options={options}

          onChange={onChange}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
