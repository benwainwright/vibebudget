import { DateField } from '#src/components/core/DateField/DateField.tsx';
import { NoteField } from '#src/components/domain/transactions/EditTransactionForm/NoteField.tsx';
import { TagsField } from '#src/components/domain/transactions/TagsField/TagsField.tsx';
import { AccountField } from './AccountField.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

export function WhereAndWhen(entry: Readonly<HandEntry>) {
  return (
    <>
      <DateField label="Date" value={entry.date} onChange={entry.setDate} error={entry.show(entry.problems.date)} />
      <AccountField {...entry} />
      <NoteField value={entry.note} onChange={entry.setNote} />
      <TagsField value={entry.tags} onChange={entry.setTags} />
    </>
  );
}
