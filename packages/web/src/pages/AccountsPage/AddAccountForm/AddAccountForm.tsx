import type { ReactNode } from 'react';
import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { WithdrawalsFrom } from '#src/pages/AccountsPage/WithdrawalsFrom.tsx';
import { StartingBalance } from './StartingBalance.tsx';
import type { AccountType } from '@budget/core';

import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { AccountTypeField } from '#src/pages/AccountsPage/AccountTypeField.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { useAddAccountForm } from './useAddAccountForm.ts';

export interface NewAccount {
  name: string;
  type: AccountType;
  startingBalance: number;
  onBudget: boolean;
  withdrawalsFrom: string | null;
}

export interface AddAccountFormProperties {
  readonly intro?: ReactNode;
  readonly onDone: () => void;
  readonly preset?: { readonly name: string; readonly type: 'current' | 'savings' | 'credit' | 'cash' } | undefined;
}

export function AddAccountForm({ intro, onDone, preset }: AddAccountFormProperties) {
  const { name, setName, type, setType, balance, setBalance, onBudget, setOnBudget, withdrawals, problems, show, submit } =
    useAddAccountForm({
      onDone,
      preset,
    });

  return (
    <PanelForm
      intro={intro}
      onSubmit={submit}
      buttons={
        <FormButtons needsConnection save="Add" entered={[name, type, balance, onBudget, withdrawals.withdrawalsFrom]} onCancel={onDone} />
      }
    >
      <FocusOnceOpen>
        <TextField label="Name" value={name} onChange={setName} error={show(problems.name)} />
      </FocusOnceOpen>
      <AccountTypeField type={type} onChange={setType} />
      <StartingBalance type={type} balance={balance} setBalance={setBalance} error={show(problems.balance)} />
      <WithdrawalsFrom {...withdrawals} />
      <SwitchField
        label="Include in budget"
        description="Turn off for tracking accounts such as pensions or investments."
        checked={onBudget}
        onChange={setOnBudget}
      />
    </PanelForm>
  );
}
