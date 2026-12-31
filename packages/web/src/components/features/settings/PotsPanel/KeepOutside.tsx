import { PENCE_PER_POUND, type PotSettings } from '@budget/core';
import { buildSavingOf } from '#src/components/core/SavedNote/saving.ts';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface KeepOutsideProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly settings: PotSettings;
}

export function KeepOutside({ save, settings }: Readonly<KeepOutsideProperties>) {
  return (
    <NumberField
      label="Always keep this much outside the pots"
      saving={buildSavingOf(save, 'keepInAccount')}
      description="For card payments and direct debits. Pots are only topped up while the account keeps this much."
      style={{ maxWidth: 360 }}
      min={0}
      precision={2}
      prefix="£"
      value={settings.keepInAccount / PENCE_PER_POUND}
      onChange={(pounds) => {
        save.mutate({ keepInAccount: Math.round(pounds * PENCE_PER_POUND) });
      }}
    />
  );
}
