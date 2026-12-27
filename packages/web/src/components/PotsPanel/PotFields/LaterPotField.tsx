import { savingOf } from '#src/components/SavedNote/saving.ts';
import { Field } from '#src/components/Field.tsx';
import { PotSelect } from '#src/components/PotSelect/PotSelect.tsx';
import type { PotFieldsProperties } from './PotFields.tsx';

export function LaterPotField({ save, data, settings }: Readonly<PotFieldsProperties>) {
  return (
    <Field label="Pot for later months" saving={savingOf(save, 'laterPotId')}>
      {(control) => (
        <PotSelect
          control={control}
          size="middle"
          label="Pot for later months"
          placeholder="No later pot"
          value={settings.laterPotId}
          pots={data.pots}
          onChange={(laterPotId) => {
            save.mutate({ laterPotId });
          }}
        />
      )}
    </Field>
  );
}
