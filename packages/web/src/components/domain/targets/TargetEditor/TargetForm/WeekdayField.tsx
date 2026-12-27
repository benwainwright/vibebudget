import { SelectField } from '#src/components/core/SelectField.tsx';
import { WEEKDAYS } from '#src/components/domain/targets/TargetEditor/target-dates.ts';
import type { useTargetForm } from './useTargetForm.ts';

type WeekdayFieldProperties = Readonly<
  Pick<ReturnType<typeof useTargetForm>, 'kind' | 'day' | 'setDay'>
>;

export function WeekdayField({ kind, day, setDay }: WeekdayFieldProperties) {
  return (
    kind === 'weekly' && (
      <SelectField
        label="Every"
        value={String(day)}
        onChange={(next) => {
          setDay(Number(next));
        }}
        options={WEEKDAYS.map((label, index) => ({ value: String(index), label }))}
      />
    )
  );
}
