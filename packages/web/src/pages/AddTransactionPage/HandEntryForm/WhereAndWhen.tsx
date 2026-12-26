import { DateField } from '#src/components/DateField/DateField.tsx';
import { TextField } from '#src/components/TextField.tsx';
import { AccountField } from './AccountField.tsx';
import { AddPartButton } from './AddPartButton.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

export function WhereAndWhen(entry: Readonly<HandEntry>) {
  return (
    <>
      <AddPartButton {...entry} />
      <DateField label="Date" value={entry.date} onChange={entry.setDate} />
      <AccountField {...entry} />
      <TextField label="Note" value={entry.note} onChange={entry.setNote} placeholder="Optional" />
    </>
  );
}
