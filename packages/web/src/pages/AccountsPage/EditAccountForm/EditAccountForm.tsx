import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { WithdrawalsFrom } from '#src/pages/AccountsPage/WithdrawalsFrom.tsx';
import { AccountSwitches } from './AccountSwitches.tsx';
import type { AccountType, Account } from '@budget/core';

import { Button } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { AccountTypeField } from '#src/pages/AccountsPage/AccountTypeField.tsx';

import { useEditAccountForm } from './useEditAccountForm.ts';

export interface AccountChanges {
  name: string;
  type: AccountType;
  onBudget: boolean;
  closed: boolean;
  withdrawalsFrom: string | null;
}

export interface EditAccountFormProperties {
  readonly account: Account;
  readonly onDone: () => void;
}

interface DeletableAccountProperties extends EditAccountFormProperties {
  readonly onDelete: () => void;
}

function DeleteAccount({ onDelete }: Pick<DeletableAccountProperties, 'onDelete'>) {
  return (
    <Button danger onClick={onDelete}>
      Delete
    </Button>
  );
}

export function EditAccountForm({ account, onDone, onDelete }: DeletableAccountProperties) {
  const { name, setName, type, setType, switches, withdrawals, problems, show, submit } = useEditAccountForm({ account, onDone });
  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Edit account"
      buttons={
        <FormButtons
          needsConnection
          save="Save"
          entered={[name, type, switches, withdrawals.withdrawalsFrom]}
          onCancel={onDone}
          extra={<DeleteAccount onDelete={onDelete} />}
        />
      }
    >
      <TextField label="Name" value={name} onChange={setName} error={show(problems.name)} />
      <AccountTypeField type={type} onChange={setType} />
      <WithdrawalsFrom {...withdrawals} />
      <AccountSwitches {...switches} />
    </PanelForm>
  );
}
