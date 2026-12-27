import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { StartingBalance } from './StartingBalance.tsx';
import { type AccountType, ACCOUNT_TYPES, valueFor } from '@budget/core';

import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { Flex } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { SelectField } from '#src/components/core/SelectField.tsx';
import { TYPE_LABELS } from '#src/pages/AccountsPage/account-types.ts';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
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
  const { name, setName, type, setType, balance, setBalance, onBudget, setOnBudget, problems, show, submit } = useAddAccountForm({
    onDone,
    preset,
  });

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <TextField label="Name" value={name} onChange={setName} error={show(problems.name)} />
        </FocusOnceOpen>
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: valueFor(TYPE_LABELS, value) }))}
          value={type}
          onChange={setType}
        />
        <StartingBalance type={type} balance={balance} setBalance={setBalance} error={show(problems.balance)} />
        <SwitchField
          label="Include in budget"
          description="Turn off for tracking accounts such as pensions or investments."
          checked={onBudget}
          onChange={setOnBudget}
        />
        <FormButtons needsConnection save="Add" entered={[name, type, balance, onBudget]} onCancel={onDone} />
      </Flex>
    </form>
  );
}
