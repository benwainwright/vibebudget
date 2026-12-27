import { hasContent } from '#src/lib/has-content.ts';
import { type FieldProperties, Field } from '#src/components/core/Field.tsx';

import { AutoComplete } from 'antd';
import { definedOnly, required, TRANSFER_PAYEE } from '@budget/core';
import { tabMovesOn } from '#src/lib/tab-moves-on.ts';
import { usePayeeField } from './usePayeeField.ts';

interface PayeeFieldProperties extends FieldProperties {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
}

export function PayeeField({ value, onChange, placeholder, ...field }: PayeeFieldProperties) {
  const { payees } = usePayeeField();
  return (
    <Field {...field}>
      {(control) => (
        <AutoComplete
          {...control}
          value={value}
          placeholder={placeholder}
          onChange={onChange}
          {...definedOnly({ status: hasContent(field.error) ? ('error' as const) : undefined })}
          options={(payees.data ?? [])
            .filter((payee) => payee.name !== TRANSFER_PAYEE)
            .map((payee) => ({ value: payee.name }))}
          showSearch={{
            filterOption: (typed, option) =>
              required(option?.value).toLowerCase().includes(typed.trim().toLowerCase()),
          }}
          onInputKeyDown={tabMovesOn}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
