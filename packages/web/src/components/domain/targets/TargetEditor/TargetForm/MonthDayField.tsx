import { SelectField } from '#src/components/core/SelectField.tsx';
import { LONGEST_MONTH_DAYS as LAST_DAY } from '@budget/core';
import { formatOrdinal } from '#src/lib/describe-target.ts';
import type { useTargetForm } from './useTargetForm.ts';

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
          ...Array.from({ length: LAST_DAY - 1 }, (_item, index) => ({
            value: String(index + 1),
            label: `The ${formatOrdinal(index + 1)}`,
          })),
          { value: String(LAST_DAY), label: 'Last day of the month' },
        ]}
      />
    )
  );
}
