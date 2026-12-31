import { DateField } from '#src/components/core/DateField/DateField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditDateProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'date' | 'setDate' | 'isKeptByBank' | 'problems' | 'show'>
>;

export function EditDate({ date, setDate, isKeptByBank, problems, show }: EditDateProperties) {
  return <DateField label="Date" value={date} onChange={setDate} disabled={isKeptByBank} error={show(problems.date)} />;
}
