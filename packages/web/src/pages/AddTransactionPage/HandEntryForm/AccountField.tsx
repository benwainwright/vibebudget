import { SelectField } from '#src/components/core/SelectField.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

type AccountFieldProperties = Readonly<
  Pick<HandEntry, 'accountId' | 'setAccountId' | 'show' | 'problems' | 'accounts'>
>;

export function AccountField({
  accountId,
  setAccountId,
  show,
  problems,
  accounts,
}: AccountFieldProperties) {
  return (
    <SelectField
      label="Account"
      value={accountId}
      onChange={setAccountId}
      options={accounts
        .filter((account) => !account.closed)
        .toSorted((first, second) => Number(second.onBudget) - Number(first.onBudget))
        .map((account) => ({ value: account.id, label: account.name }))}
      error={show(problems.account)}
    />
  );
}
