import type { PotSettings } from '@budget/core';
import { buildSavingOf } from '#src/components/core/SavedNote/saving.ts';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface MoveMoneySwitchProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly settings: PotSettings;
}

export function MoveMoneySwitch({ save, settings }: Readonly<MoveMoneySwitchProperties>) {
  return (
    <SwitchField
      label="Move money between pots"
      saving={buildSavingOf(save, 'enabled')}
      description="On, the app moves real money after the budget changes. Off, it only shows what it would move."
      checked={settings.enabled}
      onChange={(enabled) => {
        save.mutate({ enabled });
      }}
    />
  );
}
