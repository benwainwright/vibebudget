import { Field } from './Field.tsx';
import { definedOnly, hasText, MIN_PASSWORD_LENGTH } from '@budget/core';
import { Input } from 'antd';

interface PasswordFieldProperties {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly isNew?: boolean;
  readonly error?: string | undefined;
}

export function PasswordField({
  label,
  value,
  onChange,
  isNew = false,
  error,
}: PasswordFieldProperties) {
  return (
    <Field
      label={label}
      error={error}
      description={isNew && `At least ${String(MIN_PASSWORD_LENGTH)} characters`}
    >
      {(control) => (
        <Input.Password
          {...control}
          value={value}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          {...definedOnly({ status: hasText(error) ? ('error' as const) : undefined })}
        />
      )}
    </Field>
  );
}
