import { TRANSFER_PAYEE } from '@budget/core';
import { AutoComplete } from 'antd';
import { usePayees } from '../queries.ts';
import { Field, type FieldProperties } from '../ui.tsx';

export function PayeeField({
  value,
  onChange,
  placeholder,
  ...field
}: FieldProperties & { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const payees = usePayees();
  return (
    <Field {...field}>
      {(id) => (
        <AutoComplete
          id={id}
          value={value}
          placeholder={placeholder}
          onChange={onChange}
          options={(payees.data ?? []).filter((payee) => payee.name !== TRANSFER_PAYEE).map((payee) => ({ value: payee.name }))}
          showSearch={{
            filterOption: (typed, option) => (option?.value as string).toLowerCase().includes(typed.trim().toLowerCase()),
          }}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
