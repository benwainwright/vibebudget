import { SelectField } from '../../../../components/SelectField/SelectField.tsx';
import type { useHandEntryForm } from '../useHandEntryForm.ts';
import type { Properties } from '../HandEntryForm.tsx';

type AccountFieldProperties = Readonly<
  Pick<ReturnType<typeof useHandEntryForm>, 'accountId' | 'setAccountId' | 'show' | 'problems'> & Pick<Properties, 'accounts'>
>;

export function AccountField({ accountId, setAccountId, show, problems, accounts }: AccountFieldProperties) {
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
