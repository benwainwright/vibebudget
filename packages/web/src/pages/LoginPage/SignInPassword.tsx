import { Field } from '#src/components/core/Field.tsx';
import { Input } from 'antd';
import type { useLoginPage } from './useLoginPage.ts';

type SignInPasswordProperties = Readonly<
  Pick<ReturnType<typeof useLoginPage>, 'password' | 'setPassword'>
>;

export function SignInPassword({ password, setPassword }: SignInPasswordProperties) {
  return (
    <Field label="Password">
      {(control) => (
        <Input.Password
          {...control}
          value={password}
          onChange={(event) => {
            setPassword(event.currentTarget.value);
          }}
          autoComplete="current-password"
          required
        />
      )}
    </Field>
  );
}
