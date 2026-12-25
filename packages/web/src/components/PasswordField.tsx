import { MIN_PASSWORD_LENGTH } from '@budget/core';
import { Input } from 'antd';
import { Field } from '../ui.tsx';

/** A password being typed: one that exists, or a new one, which has to be long enough. */
export function PasswordField({
  label,
  value,
  onChange,
  isNew = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  isNew?: boolean;
}) {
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
