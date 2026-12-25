import { StartingBalance } from './StartingBalance/StartingBalance.tsx';
import { type AccountType, ACCOUNT_TYPES, valueFor } from '@budget/core';

import { Flex, Button } from 'antd';
import { TextField } from '../../../components/TextField/TextField.tsx';
import { SelectField } from '../../../components/SelectField/SelectField.tsx';
import { TYPE_LABELS } from '../account-types.ts';
import { SwitchField } from '../../../components/SwitchField/SwitchField.tsx';
import { useAddAccountForm } from './useAddAccountForm.ts';

export interface NewAccount {
  name: string;
  type: AccountType;
  startingBalance: number;
  onBudget: boolean;
}

export interface AddAccountFormProperties {
  readonly onDone: () => void;
  readonly preset?: { readonly name: string; readonly type: 'current' | 'savings' | 'credit' | 'cash' } | undefined;
}

export function AddAccountForm({ onDone, preset }: AddAccountFormProperties) {
  const { name, setName, type, setType, balance, setBalance, onBudget, setOnBudget, submit } = useAddAccountForm({ onDone, preset });

  return (
    <form onSubmit={submit}>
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
        <StartingBalance type={type} balance={balance} setBalance={setBalance} />
        <SwitchField
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments."
          checked={onBudget}
          onChange={setOnBudget}
        />
        <Button type="primary" htmlType="submit">
          Add account
        </Button>
      </Flex>
    </form>
  );
}
