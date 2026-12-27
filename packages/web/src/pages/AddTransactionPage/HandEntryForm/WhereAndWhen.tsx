import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { AccountField } from './AccountField.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

export function WhereAndWhen(entry: Readonly<HandEntry>) {
  return (
    <>
      <DateField label="Date" value={entry.date} onChange={entry.setDate} />
      <AccountField {...entry} />
      <TextField label="Note" optional value={entry.note} onChange={entry.setNote} />
    </>
  );
}
