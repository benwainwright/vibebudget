import type { PotTarget, PotSettings } from '@budget/core';
import { NumberField } from '../../NumberField/NumberField.tsx';
import type { usePotsPanel } from '../usePotsPanel.ts';

interface MinimumFieldProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly pot: PotTarget;
  readonly settings: PotSettings;
}

export function MinimumField({ save, pot, settings }: Readonly<MinimumFieldProperties>) {
  return (
    <NumberField
      label={`Minimum in ${pot.name}`}
      width={180}
      min={0}
      precision={2}
      prefix="£"
      value={pot.minimum / 100}
      onChange={(pounds) => {
        save.mutate({ potMinimums: { ...settings.potMinimums, [pot.potId]: Math.round(pounds * 100) } });
      }}
    />
  );
}
