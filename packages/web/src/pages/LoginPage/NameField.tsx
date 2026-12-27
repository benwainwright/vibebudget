import { Field } from '#src/components/core/Field.tsx';
import { Input } from 'antd';
import type { useLoginPage } from './useLoginPage.ts';

type NameFieldProperties = Readonly<Pick<ReturnType<typeof useLoginPage>, 'name' | 'setName'>>;

export function NameField({ name, setName }: NameFieldProperties) {
  return (
    <Field label="Name">
      {(control) => (
        <Input
          {...control}
          value={name}
          onChange={(event) => {
            setName(event.currentTarget.value);
          }}
          autoComplete="username"
          autoCapitalize="none"
          required
          autoFocus
        />
      )}
    </Field>
  );
}
