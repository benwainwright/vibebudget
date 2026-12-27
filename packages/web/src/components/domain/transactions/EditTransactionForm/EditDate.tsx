import { DateField } from '#src/components/core/DateField/DateField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type EditDateProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'date' | 'setDate'>
>;

export function EditDate({ date, setDate }: EditDateProperties) {
  return <DateField label="Date" value={date} onChange={setDate} />;
}
