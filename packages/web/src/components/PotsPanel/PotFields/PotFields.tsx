import { type PotStatus, PotSelect } from '../../PotSelect/PotSelect.tsx';
import type { PotSettings } from '@budget/core';
import { Flex } from 'antd';
import { SelectField } from '../../SelectField/SelectField.tsx';
import { NumberField } from '../../NumberField/NumberField.tsx';
import type { usePotsPanel } from '../usePotsPanel.ts';

interface PotFieldsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly data: PotStatus;
  readonly settings: PotSettings;
}

export function PotFields({ save, data, settings }: Readonly<PotFieldsProperties>) {
  return (
    <Flex align="flex-end" gap={12} wrap>
      {data.accounts.length > 1 && (
        <SelectField
          label="Account"
          width={200}
          options={data.accounts.map((account) => ({ value: account.id, label: account.name }))}
          value={settings.accountId}
          onChange={(accountId) => {
            save.mutate({ accountId });
          }}
        />
      )}
      <PotSelect
        label="Pot for later months"
        placeholder="No later pot"
        value={settings.laterPotId}
        pots={data.pots}
        onChange={(laterPotId) => {
          save.mutate({ laterPotId });
        }}
      />
      <NumberField
        label="Move next month’s money this many days early"
        width={300}
        min={0}
        max={27}
        precision={0}
        value={settings.rolloverDays}
        onChange={(days) => {
          save.mutate({ rolloverDays: days });
        }}
      />
    </Flex>
  );
}
