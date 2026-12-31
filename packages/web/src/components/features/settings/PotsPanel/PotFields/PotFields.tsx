import type { PotStatus } from '#src/components/domain/monzo/PotSelect/pot-problem.ts';
import type { PotSettings } from '@budget/core';
import { Flex } from 'antd';
import { buildSavingOf } from '#src/components/core/SavedNote/saving.ts';
import { AccountField } from './AccountField.tsx';
import { LaterPotField } from './LaterPotField.tsx';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import type { usePotsPanel } from '#src/components/features/settings/PotsPanel/usePotsPanel.ts';

export interface PotFieldsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly data: PotStatus;
  readonly settings: PotSettings;
}

export function PotFields({ save, data, settings }: Readonly<PotFieldsProperties>) {
  return (
    <Flex vertical gap={16} style={{ maxWidth: 360 }}>
      {data.accounts.length > 1 && <AccountField save={save} data={data} settings={settings} />}
      <LaterPotField save={save} data={data} settings={settings} />
      <NumberField
        label="Move next month’s money this many days early"
        saving={buildSavingOf(save, 'rolloverDays')}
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
