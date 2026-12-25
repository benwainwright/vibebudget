import type { PotSettings } from '@budget/core';
import { SwitchField } from '../../SwitchField/SwitchField.tsx';
import type { usePotsPanel } from '../usePotsPanel.ts';

interface PotSwitchesProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly settings: PotSettings;
}

export function PotSwitches({ save, settings }: Readonly<PotSwitchesProperties>) {
  return (
    <>
      <SwitchField
        label="Move money between pots"
        description="Off, the app only shows the transfers it would make. On, it makes them after the budget changes, showing them first so you can stop them. When you pay from the wrong place, it pays the money back from the category’s pot straight away."
        checked={settings.enabled}
        onChange={(enabled) => {
          save.mutate({ enabled });
        }}
      />
      <SwitchField
        label="Auto budget by itself"
        description="When income arrives, or a synced transaction leaves a category overfunded. Changes you make don’t set it off."
        checked={settings.autoBudgetOnIncome}
        onChange={(autoBudgetOnIncome) => {
          save.mutate({ autoBudgetOnIncome });
        }}
      />
    </>
  );
}
