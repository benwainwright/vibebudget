import { AccountSwitches } from './AccountSwitches.tsx';
import { type AccountType, type Account, ACCOUNT_TYPES, valueFor } from '@budget/core';

import { Flex, Button } from 'antd';
import { TextField } from '#src/components/TextField.tsx';
import { SelectField } from '#src/components/SelectField.tsx';
import { TYPE_LABELS } from '#src/pages/AccountsPage/account-types.ts';

import { useEditAccountForm } from './useEditAccountForm.ts';

export interface AccountChanges {
  name: string;
  type: AccountType;
  onBudget: boolean;
  closed: boolean;
}

export interface EditAccountFormProperties {
  readonly account: Account;
  readonly onDone: () => void;
}

export function EditAccountForm({ account, onDone }: EditAccountFormProperties) {
  const { name, setName, type, setType, onBudget, setOnBudget, closed, setClosed, submit } = useEditAccountForm({ account, onDone });
  return (
    <form onSubmit={submit} aria-label="Edit account">
      <Flex vertical gap={16}>
        <TextField label="Account name" value={name} onChange={setName} required />
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: valueFor(TYPE_LABELS, value) }))}
          value={type}
          onChange={(value) => {
            setType(value as AccountType);
          }}
        />
        <AccountSwitches onBudget={onBudget} setOnBudget={setOnBudget} closed={closed} setClosed={setClosed} />
        <Button type="primary" htmlType="submit">
          Save
        </Button>
      </Flex>
    </form>
  );
}
