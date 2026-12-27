import { definedOnly, hasText } from '@budget/core';
import { Field } from '#src/components/Field.tsx';
import { AutoComplete } from 'antd';
import type { useMergeForm } from './useMergeForm.ts';
import type { MergeFormProperties } from './MergeForm.tsx';

interface NameToKeepProperties extends Readonly<
  Pick<ReturnType<typeof useMergeForm>, 'name' | 'setName'> & Pick<MergeFormProperties, 'payees'>
> {
  readonly error: string | undefined;
}

export function NameToKeep({ name, setName, payees, error }: NameToKeepProperties) {
  return (
    <Field label="Name to keep" error={error}>
      {(id) => (
        <AutoComplete
          id={id}
          options={payees.map((payee) => ({ value: payee.name }))}
          value={name}
          onChange={setName}
          {...definedOnly({ status: hasText(error) ? ('error' as const) : undefined })}
          showSearch={{ filterOption: true }}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
