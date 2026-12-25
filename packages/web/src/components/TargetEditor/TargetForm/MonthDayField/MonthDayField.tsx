import { SelectField } from '../../../SelectField/SelectField.tsx';
import { LAST_DAY } from '../../target-dates.ts';
import { ordinal } from '../../../../lib/describe-target.ts';
import type { useTargetForm } from '../useTargetForm.ts';

type MonthDayFieldProperties = Readonly<Pick<ReturnType<typeof useTargetForm>, 'kind' | 'dayOfMonth' | 'setDayOfMonth'>>;

export function MonthDayField({ kind, dayOfMonth, setDayOfMonth }: MonthDayFieldProperties) {
  return (
    kind === 'monthly' && (
      <SelectField
        label="By"
        value={String(dayOfMonth)}
        onChange={(next) => {
          setDayOfMonth(Number(next));
        }}
        options={[
          ...Array.from({ length: LAST_DAY - 1 }, (_item, index) => ({ value: String(index + 1), label: `The ${ordinal(index + 1)}` })),
          { value: String(LAST_DAY), label: 'Last day of the month' },
        ]}
      />
    )
  );
}
