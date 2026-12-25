import { Field } from '../../../components/Field/Field.tsx';
import { Input } from 'antd';
import type { useLoginPage } from '../useLoginPage.ts';

type SignInPasswordProperties = Readonly<Pick<ReturnType<typeof useLoginPage>, 'password' | 'setPassword'>>;

export function SignInPassword({ password, setPassword }: SignInPasswordProperties) {
  return (
    <Field label="Password" required>
      {(id) => (
        <Input.Password
          id={id}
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
