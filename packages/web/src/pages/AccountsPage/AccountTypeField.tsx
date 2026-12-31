import { ACCOUNT_TYPES, getValue, type AccountType } from '@budget/core';
import { SelectField } from '#src/components/core/SelectField.tsx';
import { TYPE_LABELS } from './account-types.ts';

interface AccountTypeFieldProperties {
  readonly type: AccountType;
  readonly onChange: (type: AccountType) => void;
}

export function AccountTypeField({ type, onChange }: AccountTypeFieldProperties) {
  return (
    <SelectField
      label="Type"
      options={ACCOUNT_TYPES.map((value) => ({ value, label: getValue(TYPE_LABELS, value) }))}
      value={type}
      onChange={onChange}
    />
  );
}
