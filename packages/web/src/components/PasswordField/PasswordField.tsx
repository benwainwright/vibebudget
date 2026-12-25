import { Field } from '../Field/Field.tsx';
import { MIN_PASSWORD_LENGTH } from '@budget/core';
import { Input } from 'antd';

interface PasswordFieldProperties {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly isNew?: boolean;
}

export function PasswordField({ label, value, onChange, isNew = false }: PasswordFieldProperties) {
  return (
    <Field label={label} required description={isNew && `At least ${String(MIN_PASSWORD_LENGTH)} characters`}>
      {(id) => (
        <Input.Password
          id={id}
          value={value}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          minLength={isNew ? MIN_PASSWORD_LENGTH : undefined}
          required
        />
      )}
    </Field>
  );
}
