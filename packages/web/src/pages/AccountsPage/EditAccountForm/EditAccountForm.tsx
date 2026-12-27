import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { AccountSwitches } from './AccountSwitches.tsx';
import { type AccountType, type Account, ACCOUNT_TYPES, valueFor } from '@budget/core';

import { Button } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { SelectField } from '#src/components/core/SelectField.tsx';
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
  const { name, setName, type, setType, switches, problems, show, submit } = useEditAccountForm({ account, onDone });
  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Edit account"
      buttons={
        <FormButtons
          needsConnection
          save="Save"
          entered={[name, type, switches]}
          onCancel={onDone}
          extra={<DeleteAccount onDelete={onDelete} />}
        />
      }
    >
      <TextField label="Name" value={name} onChange={setName} error={show(problems.name)} />
      <SelectField
        label="Type"
        options={ACCOUNT_TYPES.map((value) => ({ value, label: valueFor(TYPE_LABELS, value) }))}
        value={type}
        onChange={setType}
      />
      <AccountSwitches {...switches} />
    </PanelForm>
  );
}
