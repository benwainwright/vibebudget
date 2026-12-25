import { type PotStatus, PotSelect } from '#src/components/PotSelect/PotSelect.tsx';
import type { PotSettings } from '@budget/core';
import { Flex } from 'antd';
import { AccountField } from './AccountField.tsx';
import { NumberField } from '#src/components/NumberField/NumberField.tsx';
import type { usePotsPanel } from '#src/components/PotsPanel/usePotsPanel.ts';

export interface PotFieldsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly data: PotStatus;
  readonly settings: PotSettings;
}

export function PotFields({ save, data, settings }: Readonly<PotFieldsProperties>) {
  return (
    <Flex align="flex-end" gap={12} wrap>
      {data.accounts.length > 1 && <AccountField save={save} data={data} settings={settings} />}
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
