import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { RepeatFields } from './RepeatFields.tsx';
import type { useTargetForm } from './useTargetForm.ts';

type CustomDatesProperties = Readonly<
  Pick<
    ReturnType<typeof useTargetForm>,
    | 'kind'
    | 'date'
    | 'setDate'
    | 'repeat'
    | 'setRepeat'
    | 'every'
    | 'setEvery'
    | 'unit'
    | 'setUnit'
    | 'problems'
    | 'show'
  >
>;

export function CustomDates({
  kind,
  date,
  setDate,
  repeat,
  setRepeat,
  every,
  setEvery,
  unit,
  setUnit,
  problems,
  show,
}: CustomDatesProperties) {
  return (
    kind === 'custom' && (
      <>
        <DateField label="Due on" value={date} onChange={setDate} error={show(problems.date)} />
        <SwitchField label="Repeat" checked={repeat} onChange={setRepeat} />
        {repeat && <RepeatFields every={every} setEvery={setEvery} unit={unit} setUnit={setUnit} />}
      </>
    )
  );
}
