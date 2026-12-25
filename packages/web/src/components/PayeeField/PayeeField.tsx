import { type FieldProperties, Field } from '../Field/Field.tsx';
import { usePayees } from '../../queries/use-queries.ts';
import { AutoComplete } from 'antd';
import { TRANSFER_PAYEE } from '@budget/core';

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
