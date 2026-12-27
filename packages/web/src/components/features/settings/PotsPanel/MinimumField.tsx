import { PENCE_PER_POUND, type PotTarget, type PotSettings } from '@budget/core';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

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
      value={pot.minimum / PENCE_PER_POUND}
      onChange={(pounds) => {
        save.mutate({
          potMinimums: {
            ...settings.potMinimums,
            [pot.potId]: Math.round(pounds * PENCE_PER_POUND),
          },
        });
      }}
    />
  );
}
