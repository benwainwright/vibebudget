import { TextField } from '../../../TextField/TextField.tsx';
import { SwitchField } from '../../../SwitchField/SwitchField.tsx';
import { RepeatFields } from '../RepeatFields/RepeatFields.tsx';
import type { useTargetForm } from '../useTargetForm.ts';

type CustomDatesProperties = Readonly<
  Pick<ReturnType<typeof useTargetForm>, 'kind' | 'date' | 'setDate' | 'repeat' | 'setRepeat' | 'every' | 'setEvery' | 'unit' | 'setUnit'>
>;

export function CustomDates({ kind, date, setDate, repeat, setRepeat, every, setEvery, unit, setUnit }: CustomDatesProperties) {
  return (
    kind === 'custom' && (
      <>
        <TextField label="Due on" type="date" value={date} onChange={setDate} />
        <SwitchField label="Repeat" checked={repeat} onChange={setRepeat} />
        {repeat && <RepeatFields every={every} setEvery={setEvery} unit={unit} setUnit={setUnit} />}
      </>
    )
  );
}
