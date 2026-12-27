import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { AccountSwitches } from './AccountSwitches.tsx';
import { type AccountType, type Account, ACCOUNT_TYPES, valueFor } from '@budget/core';

import { Button, Flex } from 'antd';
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

export function EditAccountForm({ account, onDone, onDelete }: DeletableAccountProperties) {
  const {
    name,
    setName,
    type,
    setType,
    onBudget,
    setOnBudget,
    closed,
    setClosed,
    problems,
    show,
    submit,
  } = useEditAccountForm({
    account,
    onDone,
  });
  return (
    <form onSubmit={submit} aria-label="Edit account">
      <Flex vertical gap={16}>
        <TextField label="Name" value={name} onChange={setName} error={show(problems.name)} />
        <SelectField
          label="Type"
          options={ACCOUNT_TYPES.map((value) => ({ value, label: valueFor(TYPE_LABELS, value) }))}
          value={type}
          onChange={setType}
        />
        <AccountSwitches
          onBudget={onBudget}
          setOnBudget={setOnBudget}
          closed={closed}
          setClosed={setClosed}
        />
        <FormButtons
          save="Save"
          onCancel={onDone}
          extra={
            <Button danger onClick={onDelete}>
              Delete
            </Button>
          }
        />
      </Flex>
    </form>
  );
}
