import type { ReactNode } from 'react';
import { type FieldProperties, Field } from '../Field/Field.tsx';
import { Select } from 'antd';
import { definedOnly } from '@budget/core';

export interface Option<T extends string = string> {
  value: T;
  label: ReactNode;
}

export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  showSearch,
  ...field
}: FieldProperties & {
  value: T | null;
  onChange: (value: T | null) => void;
  options: (Option<T> | { label: ReactNode; options: Option<T>[] })[];
  placeholder?: string;
  disabled?: boolean;
  showSearch?: boolean;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <Select<T>
          id={id}
          {...definedOnly({
            value: value ?? undefined,
            placeholder,
            disabled,
            showSearch: showSearch ? { optionFilterProp: 'label' } : undefined,
          })}
          options={options}

          onChange={onChange}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
