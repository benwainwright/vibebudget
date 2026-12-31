import { pickDefined, hasText } from '@budget/core';
import { Field } from '#src/components/core/Field.tsx';
import { AutoComplete } from 'antd';
import { moveOnWithTab } from '#src/lib/tab-moves-on.ts';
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
      {(control) => (
        <AutoComplete
          {...control}
          options={payees.map((payee) => ({ value: payee.name }))}
          value={name}
          onChange={setName}
          {...pickDefined({ status: hasText(error) ? ('error' as const) : undefined })}
          showSearch={{ filterOption: true }}
          onInputKeyDown={moveOnWithTab}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
