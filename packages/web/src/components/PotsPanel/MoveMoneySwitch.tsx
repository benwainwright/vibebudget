import type { PotSettings } from '@budget/core';
import { SwitchField } from '#src/components/SwitchField.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface MoveMoneySwitchProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly settings: PotSettings;
}

export function MoveMoneySwitch({ save, settings }: Readonly<MoveMoneySwitchProperties>) {
  return (
    <SwitchField
      label="Move money between pots"
      description="Off, the app only shows the transfers it would make. On, it makes them after the budget changes, showing them first so you can stop them. When you pay from the wrong place, it pays the money back from the category’s pot straight away. Nothing moves while any category is overspent."
      checked={settings.enabled}
      onChange={(enabled) => {
        save.mutate({ enabled });
      }}
    />
  );
}
