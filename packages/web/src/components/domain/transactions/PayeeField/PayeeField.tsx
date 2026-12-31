import { hasContent } from '#src/lib/has-content.ts';
import { type FieldProperties, Field } from '#src/components/core/Field.tsx';

import { AutoComplete } from 'antd';
import { pickDefined, requirePresent } from '@budget/core';
import { moveOnWithTab } from '#src/lib/tab-moves-on.ts';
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
          {...pickDefined({ status: hasContent(field.error) ? ('error' as const) : undefined })}
          options={(payees.data ?? []).map((payee) => ({ value: payee.name }))}
          showSearch={{
            filterOption: (typed, option) => requirePresent(option?.value).toLowerCase().includes(typed.trim().toLowerCase()),
          }}
          onInputKeyDown={moveOnWithTab}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
