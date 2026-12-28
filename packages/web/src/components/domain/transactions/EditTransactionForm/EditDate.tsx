import { DateField } from '#src/components/core/DateField/DateField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditDateProperties = Readonly<Pick<ReturnType<typeof useEditTransactionForm>, 'date' | 'setDate' | 'isKeptByBank'>>;

export function EditDate({ date, setDate, isKeptByBank }: EditDateProperties) {
  return <DateField label="Date" value={date} onChange={setDate} disabled={isKeptByBank} />;
}
