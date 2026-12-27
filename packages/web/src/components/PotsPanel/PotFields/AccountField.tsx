import { savingOf } from '#src/components/SavedNote/saving.ts';
import { SelectField } from '#src/components/SelectField.tsx';
import type { PotFieldsProperties } from './PotFields.tsx';

export function AccountField({ save, data, settings }: Readonly<PotFieldsProperties>) {
  return (
    <SelectField
      label="Account"
      saving={savingOf(save, 'accountId')}
      options={data.accounts.map((account) => ({ value: account.id, label: account.name }))}
      value={settings.accountId}
      onChange={(accountId) => {
        save.mutate({ accountId });
      }}
    />
  );
}
