import { Field } from '../../../../components/Field/Field.tsx';
import { AutoComplete } from 'antd';
import type { useMergeForm } from '../useMergeForm.ts';
import type { MergeFormProperties } from '../MergeForm.tsx';

type NameToKeepProperties = Readonly<Pick<ReturnType<typeof useMergeForm>, 'name' | 'setName'> & Pick<MergeFormProperties, 'payees'>>;

export function NameToKeep({ name, setName, payees }: NameToKeepProperties) {
  return (
    <Field label="Name to keep" required>
      {(id) => (
        <AutoComplete
          id={id}
          options={payees.map((payee) => ({ value: payee.name }))}
          value={name}
          onChange={setName}
          showSearch={{ filterOption: true }}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
